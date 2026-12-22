#!/usr/bin/env python3
"""Publish a changed CloudFormation template and switch the public README to it."""

import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


BUCKET = "vn-template-store-deploy"
TEMPLATE_ORIGIN = f"https://{BUCKET}.s3.us-west-2.amazonaws.com"
MANAGED_PREFIX = "releases/managed/"
MANAGED_KEY = re.compile(rf"{MANAGED_PREFIX}[0-9a-f]{{64}}/template\.yaml")
INITIAL_KEY = "releases/0.1.0/template-admin-domain.yaml"
RELEASE_KEY = "releases/release.json"
MINIMUM_UPGRADE_VERSION = "0.2.0"
PUBLIC_REPO = "https://github.com/cawcut/vn-template-store.git"
QUICK_CREATE = "https://us-west-2.console.aws.amazon.com/cloudformation/home?region=us-west-2#/stacks/create/review"
VERSION_PATTERN = r"(?:0|[1-9][0-9]{0,8})\.(?:0|[1-9][0-9]{0,8})(?:\.(?:0|[1-9][0-9]{0,8}))?"
LEGACY_RUN_MARKER = r"(?m)^<!-- aws-template-release-run: [0-9]+ -->\n?"
STACK_UPDATE_MARKER = r"(?m)^<!-- apply-cloudformation-stack-update -->[ \t]*$"
DIGEST_PATTERN = r"sha256:[a-f0-9]{64}"
AWS_GUIDE = "docs/deploy-aws.md"


def aws(*args):
    output = subprocess.check_output(["aws", "--no-cli-pager", "--output", "json", *args], text=True)
    return json.loads(output) if output.strip() else {}


def s3(operation, *args):
    account = os.environ.get("AWS_ACCOUNT_ID", "")
    if not re.fullmatch(r"[0-9]{12}", account):
        raise SystemExit("Set AWS_ACCOUNT_ID to the deployment bucket owner's account ID.")
    return aws("s3api", operation, "--bucket", BUCKET, "--expected-bucket-owner", account, *args)


def git(directory, environment, *args):
    return subprocess.check_output(["git", *args], cwd=directory, env=environment, text=True).strip()


def template_url(key):
    return f"{TEMPLATE_ORIGIN}/{key}"


def download_public_object(key):
    request = Request(template_url(key), headers={"Cache-Control": "no-cache"})
    try:
        with urlopen(request, timeout=20) as response:
            return response.read()
    except HTTPError as error:
        if error.code not in (403, 404):
            raise
        return None


def deploy_url(key):
    query = urlencode({"templateURL": template_url(key), "stackName": "vn-template-store-trial"})
    return f"{QUICK_CREATE}?{query}"


def version_key(version):
    if not isinstance(version, str) or not re.fullmatch(VERSION_PATTERN, version):
        raise SystemExit(f"Invalid release version: {version!r}.")
    parts = tuple(int(part) for part in version.split("."))
    return (parts + (0,))[:3]


def read_release_manifest():
    payload = download_public_object(RELEASE_KEY)
    if not payload:
        raise SystemExit("The current release manifest is unavailable.")
    manifest = json.loads(payload)
    version = manifest["version"]
    digest = manifest["image_digest"]
    version_key(version)
    if not isinstance(digest, str) or not re.fullmatch(DIGEST_PATTERN, digest):
        raise SystemExit("The current release manifest has an invalid image digest.")
    return version, digest


def check_release_version(version, image_digest=None):
    target = version_key(version)
    if target < version_key(MINIMUM_UPGRADE_VERSION):
        raise SystemExit(f"Release must be at least {MINIMUM_UPGRADE_VERSION}.")
    published_version, published_digest = read_release_manifest()
    current = version_key(published_version)
    if target < current:
        raise SystemExit(f"Release {version} is older than the published release {published_version}.")
    if target == current and (version != published_version or image_digest != published_digest):
        raise SystemExit(f"Release {published_version} is already published. Only the same version and digest may be retried.")


def update_deployment_links(text, key, path):
    for reference, value in {
        "deploy": deploy_url(key),
        "template": template_url(key),
    }.items():
        text, count = re.subn(rf"(?m)^\[{reference}\]: \S+$", lambda _: f"[{reference}]: {value}", text)
        if count != 1:
            raise SystemExit(f"Expected one [{reference}] link definition in {path}.")
    return text


def render_readme(readme, key, version):
    readme = update_deployment_links(readme, key, "README.md")
    readme = re.sub(rf'(?<=alt="Release ){VERSION_PATTERN}(?=")', version, readme)
    readme = re.sub(rf"(?<=img.shields.io/badge/release-){VERSION_PATTERN}(?=-)", version, readme)
    return re.sub(LEGACY_RUN_MARKER, "", readme).rstrip() + "\n"


def render_template(version):
    source = Path(__file__).with_name("template.yaml").read_text()
    rendered, count = re.subn(
        rf"(?m)(^  ImageTag:\n    Type: String\n    Default: '){VERSION_PATTERN}(')",
        lambda match: f"{match[1]}{version}{match[2]}",
        source,
    )
    if count != 1:
        raise SystemExit("Could not set the CloudFormation ImageTag default.")
    return rendered.encode()


def render_release_manifest(version, image_digest, template_digest):
    changelog = (Path(__file__).resolve().parents[2] / "CHANGELOG.md").read_text()
    sections = re.split(r"(?m)^## ", changelog)[1:]
    normalized_version = version if version.count(".") == 2 else f"{version}.0"
    for section in sections:
        heading, _, notes = section.partition("\n")
        if heading.strip() in (f"[{version}]", f"[{normalized_version}]"):
            apply_stack_update = re.search(STACK_UPDATE_MARKER, notes) is not None
            notes = re.sub(STACK_UPDATE_MARKER, "", notes)
            notes = re.sub(r"(?m)^### ", "", notes.strip())
            notes = notes.replace("**", "").replace("`", "")
            if not 0 < len(notes) <= 32_000:
                raise SystemExit("The release notes must contain 1 to 32000 characters.")
            release = {
                "version": version,
                "minimum_version": MINIMUM_UPGRADE_VERSION,
                "image_digest": image_digest,
                "release_notes": notes,
            }
            if apply_stack_update:
                release["stack_template_sha256"] = template_digest
            manifest = json.dumps(release, ensure_ascii=False).encode()
            if len(manifest) > 64 * 1024:
                raise SystemExit("The release manifest exceeds 64 KiB.")
            return manifest
    raise SystemExit(f"No English changelog entry was found for {version}.")


def public_doc_path(checkout, path):
    target = checkout / path
    if target.is_symlink() or not target.is_file() or not target.resolve().is_relative_to(checkout.resolve()):
        raise SystemExit(f"Invalid public documentation path: {path}.")
    return target


def publish_docs(checkout, git_environment, key, version, message):
    readme = public_doc_path(checkout, "README.md")
    guide = public_doc_path(checkout, AWS_GUIDE)
    updated_readme = render_readme(readme.read_text(), key, version)
    updated_guide = update_deployment_links(guide.read_text(), key, AWS_GUIDE)
    readme.write_text(updated_readme)
    guide.write_text(updated_guide)
    git(checkout, git_environment, "add", "--", "README.md", AWS_GUIDE)
    ref = "refs/heads/main"
    if git(checkout, git_environment, "diff", "--cached", "--name-only"):
        git(checkout, git_environment, "-c", "user.name=github-actions[bot]",
            "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com",
            "commit", "-m", message)
        git(checkout, git_environment, "push", "origin", f"HEAD:{ref}")
        print("Updated the public README and AWS deployment guide.")
    return ref


def publish_current_docs(checkout, git_environment):
    readme = public_doc_path(checkout, "README.md").read_text()
    link = re.search(r"^\[template\]: (\S+)$", readme, re.MULTILINE)
    if not link or not link[1].startswith(f"{TEMPLATE_ORIGIN}/"):
        raise SystemExit("No existing AWS release template was found in the public README.")
    key = link[1].removeprefix(f"{TEMPLATE_ORIGIN}/")
    if not MANAGED_KEY.fullmatch(key):
        raise SystemExit("The public README does not reference a managed template.")
    version, _ = read_release_manifest()
    artifact = download_public_object(key)
    if (not artifact or key != f"{MANAGED_PREFIX}{hashlib.sha256(artifact).hexdigest()}/template.yaml"
            or not re.search(rf"(?m)^  ImageTag:\n    Type: String\n    Default: '{re.escape(version)}'$", artifact.decode())):
        raise SystemExit("The public template and version announcement do not match.")
    publish_docs(checkout, git_environment, key, version,
                 f"Update VN Template Store documentation for {version}")


def publish_release(checkout, git_environment, version, image_digest, artifact, manifest):
    check_release_version(version, image_digest)
    readme = public_doc_path(checkout, "README.md").read_text()
    link = re.search(r"^\[template\]: (\S+)$", readme, re.MULTILINE)
    previous_key = INITIAL_KEY
    if link and link[1].startswith(f"{TEMPLATE_ORIGIN}/"):
        previous_key = link[1].removeprefix(f"{TEMPLATE_ORIGIN}/")
    if previous_key != INITIAL_KEY and not MANAGED_KEY.fullmatch(previous_key):
        previous_key = INITIAL_KEY

    digest = hashlib.sha256(artifact).hexdigest()
    key = f"{MANAGED_PREFIX}{digest}/template.yaml"
    unchanged = previous_key == key and download_public_object(key) == artifact

    listed = s3("list-objects-v2", "--prefix", MANAGED_PREFIX)
    managed = {item["Key"] for item in listed.get("Contents", []) or [] if MANAGED_KEY.fullmatch(item["Key"])}
    if not unchanged and key not in managed:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "template.yaml"
            path.write_bytes(artifact)
            s3("put-object", "--key", key, "--body", str(path), "--if-none-match", "*",
               "--content-type", "text/yaml", "--cache-control", "public,max-age=3600",
               "--server-side-encryption", "AES256")
        print(f"Uploaded {key}.")
    else:
        print("The rendered template is already available, so no upload is needed.")

    if download_public_object(key) != artifact:
        raise SystemExit("Anonymous S3 download does not match the release template.")
    aws("cloudformation", "validate-template", "--template-url", template_url(key))

    target = publish_docs(checkout, git_environment, key, version, f"Update AWS deployment for {version}")
    expected_sha = git(checkout, git_environment, "rev-parse", "HEAD")
    remote_ref = git(checkout, git_environment, "ls-remote", "--exit-code", "origin", target)
    if remote_ref.split() != [expected_sha, target]:
        raise SystemExit("The README changed before cleanup. No templates were removed.")

    if download_public_object(RELEASE_KEY) != manifest:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "release.json"
            path.write_bytes(manifest)
            s3("put-object", "--key", RELEASE_KEY, "--body", str(path), "--content-type", "application/json",
               "--cache-control", "public,max-age=60", "--server-side-encryption", "AES256")
    if download_public_object(RELEASE_KEY) != manifest:
        raise SystemExit("Anonymous S3 download of the release manifest does not match.")
    print(f"Verified {RELEASE_KEY} for {version}.")

    # Keep the previous manifest's template reachable until the new one is public.
    for old_key in sorted((managed | {INITIAL_KEY}) - {key}):
        s3("delete-object", "--key", old_key)
        print(f"Removed previous template {old_key}.")


def release_files(version, image_digest):
    artifact = render_template(version)
    if len(artifact) > 51200:
        raise SystemExit("The template exceeds the CloudFormation inline update limit of 51200 bytes.")
    manifest = render_release_manifest(version, image_digest, hashlib.sha256(artifact).hexdigest())
    return artifact, manifest


def publish_tagged_release(checkout, git_environment):
    version = os.environ["RELEASE_VERSION"]
    image_digest = os.environ["RELEASE_IMAGE_DIGEST"]
    version_key(version)
    if not re.fullmatch(DIGEST_PATTERN, image_digest):
        raise SystemExit("Invalid release image digest.")
    artifact, manifest = release_files(version, image_digest)
    publish_release(checkout, git_environment, version, image_digest, artifact, manifest)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--docs-only", action="store_true", help="Refresh release links in the public documents")
    mode.add_argument("--check-version", metavar="VERSION", help="Check the release version and inputs before pushing an image")
    mode.add_argument("--verify-release", action="store_true", help="Verify the exact release before promoting latest")
    args = parser.parse_args()
    if args.check_version:
        check_release_version(args.check_version)
        release_files(args.check_version, "sha256:" + "0" * 64)
        return
    if args.verify_release:
        expected = os.environ["RELEASE_VERSION"], os.environ["RELEASE_IMAGE_DIGEST"]
        if read_release_manifest() != expected:
            raise SystemExit("The published release version or digest does not match this build.")
        return
    credentials = base64.b64encode(f"x-access-token:{os.environ['GH_TOKEN']}".encode()).decode()
    git_environment = {
        **os.environ,
        "GIT_CONFIG_GLOBAL": os.devnull,
        "GIT_CONFIG_NOSYSTEM": "1",
        "GIT_TERMINAL_PROMPT": "0",
        "GIT_CONFIG_COUNT": "1",
        "GIT_CONFIG_KEY_0": "http.https://github.com/.extraheader",
        "GIT_CONFIG_VALUE_0": f"Authorization: Basic {credentials}",
    }
    with tempfile.TemporaryDirectory() as directory:
        checkout = Path(directory) / "public-repo"
        git(directory, git_environment, "clone", "--branch", "main", "--single-branch", "--depth", "1",
            PUBLIC_REPO, str(checkout))
        if args.docs_only:
            publish_current_docs(checkout, git_environment)
        else:
            publish_tagged_release(checkout, git_environment)


if __name__ == "__main__":
    main()
