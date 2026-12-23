#!/usr/bin/env python3
"""Build a local VN Template Store ZIP or run its Docker Compose updater."""

import argparse
from contextlib import closing
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tarfile
import tempfile
from threading import Event, Thread
import time
from urllib.request import urlopen
from uuid import UUID
from zipfile import BadZipFile, ZIP_DEFLATED, ZipFile

REPO = Path(__file__).resolve().parents[1]
PUBLIC_IMAGE = "ghcr.io/cawcut/vn-template-store:latest"
MAX_BYTES = 1024 ** 3
VERSION = r"(?:0|[1-9][0-9]{0,8})\.(?:0|[1-9][0-9]{0,8})\.(?:0|[1-9][0-9]{0,8})"
PLATFORMS = {"linux/amd64", "linux/arm64"}


def command(*args, **options):
    return subprocess.run(args, check=True, **options)


def output(*args):
    return subprocess.check_output(args, text=True).strip()


def checksum(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def write_json(target, data):
    with tempfile.NamedTemporaryFile(mode="w", dir=target.parent, delete=False) as out:
        temporary = Path(out.name)
        json.dump(data, out)
    try:
        temporary.replace(target)
    finally:
        temporary.unlink(missing_ok=True)


def pack(target, output_path):
    support = output("git", "-C", REPO, "ls-tree", "HEAD", "--", "src/local-updates.ts", "src/qa-updates.ts")
    if not support:
        raise ValueError("Commit the local update feature before packaging this checkout.")
    commit = output("git", "-C", REPO, "rev-parse", "--short=7", "HEAD")
    meta = json.loads(output("git", "-C", REPO, "show", "HEAD:package.json"))
    version = meta["version"]
    if not re.fullmatch(VERSION, version):
        raise ValueError("Expected a numeric package version.")
    # Keep the image tag protocol compatible with existing package runners.
    image = f"vn-template-store-qa:{commit}-{target.split('/')[1]}"
    destination = (output_path or Path(f"vn-template-store-local-{version}-{commit}-{target.split('/')[1]}.zip")).resolve()
    if destination.exists():
        raise FileExistsError(destination)
    with tempfile.TemporaryDirectory(prefix="vn-local-build-") as directory:
        folder = Path(directory)
        context = folder / "source"
        context.mkdir()
        with tempfile.TemporaryFile() as source:
            command("git", "-C", REPO, "archive", "HEAD", stdout=source)
            source.seek(0)
            with tarfile.open(fileobj=source) as archive:
                archive.extractall(context, filter="data")
        command("docker", "buildx", "build", "--platform", target, "--load", "--provenance=false",
                "--tag", image, "--build-arg", f"APP_VERSION={version}", "--build-arg", f"APP_COMMIT={commit}", context)
        archive = folder / "image.tar"
        command("docker", "save", "-o", archive, image)
        if archive.stat().st_size > MAX_BYTES:
            raise ValueError("The image archive exceeds 1 GiB.")
        image_id = output("docker", "image", "inspect", "--format", "{{.Id}}", image)
        with tempfile.NamedTemporaryFile(dir=destination.parent, delete=False) as out:
            temporary = Path(out.name)
        try:
            with ZipFile(temporary, "w", compression=ZIP_DEFLATED, compresslevel=3) as bundle:
                bundle.writestr("manifest.json", json.dumps({
                    "format": 1, "version": version, "commit": commit, "platform": target,
                    "image": image, "image_id": image_id, "sha256": checksum(archive),
                }))
                bundle.write(archive, "image.tar")
            if temporary.stat().st_size > MAX_BYTES:
                raise ValueError("The ZIP exceeds 1 GiB.")
            os.link(temporary, destination)
        finally:
            temporary.unlink(missing_ok=True)
    print(destination)


def unpack(bundle, destination, expected_platform):
    with ZipFile(bundle) as package:
        if sorted(package.namelist()) != ["image.tar", "manifest.json"]:
            raise ValueError("Expected exactly manifest.json and image.tar.")
        if package.getinfo("manifest.json").file_size > 4096 or package.getinfo("image.tar").file_size > MAX_BYTES:
            raise ValueError("Update package exceeds the size limit.")
        manifest = json.loads(package.read("manifest.json"))
        if not isinstance(manifest, dict) or manifest.get("format") != 1:
            raise ValueError("Unsupported update manifest.")
        for field, pattern in (("version", VERSION), ("commit", r"[0-9a-f]{7,40}"),
                               ("image_id", r"sha256:[0-9a-f]{64}"), ("sha256", r"[0-9a-f]{64}")):
            if not isinstance(manifest.get(field), str) or not re.fullmatch(pattern, manifest[field]):
                raise ValueError(f"Invalid manifest {field}.")
        if manifest.get("platform") != expected_platform:
            raise ValueError(f"This host requires {expected_platform}.")
        expected_image = f"vn-template-store-qa:{manifest['commit']}-{expected_platform.split('/')[1]}"
        if manifest.get("image") != expected_image:
            raise ValueError("Invalid local update image name.")
        with package.open("image.tar") as source, destination.open("wb") as target:
            shutil.copyfileobj(source, target)
        if checksum(destination) != manifest["sha256"]:
            raise ValueError("The image archive checksum does not match.")
    with tarfile.open(destination, "r:") as image:
        member = image.getmember("manifest.json")
        if not member.isfile() or member.size > 64 * 1024:
            raise ValueError("Invalid Docker archive manifest.")
        with closing(image.extractfile(member)) as stream:
            entries = json.load(stream)
        if (not isinstance(entries, list) or len(entries) != 1 or
                not isinstance(entries[0], dict) or entries[0].get("RepoTags") != [expected_image]):
            raise ValueError("The archive must contain exactly the declared QA image tag.")
    return manifest


class Host:
    def __init__(self, root, port, initial_image):
        self.root = root
        self.port = port
        self.queue = root / "updates"
        self.data = root / "data"
        self.backups = root / "backups"
        self.settings = root / "compose.json"
        self.rollback = root / "rollback.json"
        self.job_file = self.queue / "job.json"
        self.compose = ("docker", "compose", "--project-name",
                        "vn-qa-" + hashlib.sha256(os.fsencode(root)).hexdigest()[:12],
                        "-f", str(self.settings))
        architecture = output("docker", "info", "--format", "{{.Architecture}}")
        self.target = {"x86_64": "linux/amd64", "amd64": "linux/amd64",
                       "aarch64": "linux/arm64", "arm64": "linux/arm64"}[architecture]
        for directory in (self.queue, self.data, self.backups):
            directory.mkdir(mode=0o700, exist_ok=True)
        if not self.settings.exists():
            self.configure(initial_image)
        configured = json.loads(self.settings.read_text())["services"]["store"]
        if configured["ports"] != [f"127.0.0.1:{self.port}:3000"]:
            raise ValueError("Use the same port as the existing store deployment.")
        if subprocess.run(("docker", "image", "inspect", configured["image"]),
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode:
            command(*self.compose, "pull", "store")

    def configure(self, image):
        write_json(self.settings, {"services": {"store": {
            "image": image, "restart": "unless-stopped", "env_file": [str(self.root / ".env")],
            "user": f"{os.getuid()}:{os.getgid()}",
            "ports": [f"127.0.0.1:{self.port}:3000"],
            "environment": {
                "DEPLOYMENT_TYPE": "docker_compose",
                "LOCAL_UPDATE_DIR": "/qa-updates",
                # Existing 0.7.13 images still read this setting.
                "QA_UPDATE_DIR": "/qa-updates",
            },
            "volumes": [f"{self.data}:/app/data", f"{self.queue}:/qa-updates"],
        }}})

    def up(self):
        command(*self.compose, "up", "-d", "--no-build", "--pull", "never", "store")

    def health(self, expected=None):
        for _ in range(45):
            try:
                with urlopen(f"http://127.0.0.1:{self.port}/healthz", timeout=3) as response:
                    body = json.load(response)
                if body["ok"] is True and (expected is None or
                        all(body[key] == value for key, value in expected.items())):
                    return body
            except (OSError, ValueError, KeyError):
                pass
            time.sleep(2)
        raise RuntimeError("The store did not pass its health check.")

    def restore(self):
        record = json.loads(self.rollback.read_text())
        backup = self.backups / record["backup"]
        command(*self.compose, "stop", "store")
        if (backup / "data").is_dir():
            if self.data.exists():
                self.data.rename(backup / "failed-data")
            (backup / "data").rename(self.data)
        self.configure(record["image"])
        self.up()
        self.health(record["health"])
        self.rollback.unlink()

    def install(self, job, image, manifest):
        command("docker", "load", "-i", image, timeout=180)
        inspected = json.loads(output("docker", "image", "inspect", manifest["image"]))[0]
        labels = inspected["Config"].get("Labels") or {}
        if (inspected["Id"] != manifest["image_id"] or
                f"{inspected['Os']}/{inspected['Architecture']}" != self.target or
                labels.get("org.opencontainers.image.version") != manifest["version"] or
                labels.get("org.opencontainers.image.revision") != manifest["commit"]):
            raise ValueError("Loaded image does not match the package.")
        health = self.health()
        container = output(*self.compose, "ps", "-q", "store")
        previous = output("docker", "inspect", "--format", "{{.Image}}", container)
        backup = self.backups / job["id"]
        backup.mkdir(mode=0o700)
        tag = f"vn-template-store-qa:rollback-{job['id']}"
        command("docker", "tag", previous, tag)
        write_json(self.rollback, {"image": tag, "backup": job["id"],
                                   "health": {key: health[key] for key in ("version", "commit", "storage")}})
        command(*self.compose, "stop", "store")
        shutil.copytree(self.data, backup / "copying", symlinks=True)
        (backup / "copying").rename(backup / "data")
        self.configure(manifest["image"])
        self.up()
        self.health({"version": manifest["version"], "commit": manifest["commit"], "storage": health["storage"]})

    def process(self, job):
        job_id = str(UUID(job["id"]))
        if job_id != job["id"]:
            raise ValueError("Invalid update identifier.")
        archive = self.queue / (job_id + ".zip")
        executing = job["status"] == "queued"
        if executing:
            write_json(self.job_file, {**job, "status": "running"})
        try:
            with tempfile.TemporaryDirectory(dir=self.root) as folder:
                image = Path(folder) / "image.tar"
                manifest = unpack(archive, image, self.target)
                details = {key: manifest[key] for key in ("version", "commit", "platform", "sha256")}
                if executing:
                    if any(job[key] != value for key, value in details.items()):
                        raise ValueError("The verified package changed before installation.")
                    self.install(job, image, manifest)
                write_json(self.job_file, {**job, **details, "status": "succeeded" if executing else "ready"})
                if executing:
                    self.rollback.unlink(missing_ok=True)
        except (ValueError, KeyError, TypeError, BadZipFile, tarfile.TarError, OSError, RuntimeError, subprocess.SubprocessError) as error:
            print(f"Local update {job_id}: {error}", flush=True)
            message = str(error) if isinstance(error, ValueError) else "Check the local update runner log."
            if self.rollback.exists():
                try:
                    self.restore()
                    message = "The previous store was restored."
                except (OSError, RuntimeError, subprocess.SubprocessError) as recovery_error:
                    print(f"Local update rollback {job_id}: {recovery_error}", flush=True)
                    message = "The previous store could not be restored. Check the local update runner log."
            write_json(self.job_file, {**job, "status": "failed", "message": message})
        finally:
            if executing or json.loads(self.job_file.read_text())["status"] == "failed":
                archive.unlink(missing_ok=True)

    def serve(self):
        job = json.loads(self.job_file.read_text()) if self.job_file.exists() else None
        if self.rollback.exists():
            if job and job["status"] == "succeeded":
                self.rollback.unlink()
            else:
                self.restore()
        self.up()
        self.health()
        if job and job["status"] == "running":
            write_json(self.job_file, {**job, "status": "failed", "message": "The local update runner restarted during the update."})
            (self.queue / (str(UUID(job["id"])) + ".zip")).unlink(missing_ok=True)
        stop = Event()
        heartbeat = self.queue / "runner"

        def keep_alive():
            while not stop.is_set():
                heartbeat.touch()
                stop.wait(3)

        thread = Thread(target=keep_alive, daemon=True)
        thread.start()
        try:
            while True:
                if self.job_file.exists():
                    job = json.loads(self.job_file.read_text())
                    if job["status"] in {"checking", "queued"}:
                        if self.rollback.exists():
                            raise RuntimeError("Resolve the failed rollback before installing another update.")
                        self.process(job)
                time.sleep(1)
        finally:
            stop.set()
            thread.join()
            heartbeat.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(dest="mode", required=True)
    package = modes.add_parser("package", help="Build a ZIP from the current commit")
    package.add_argument("--platform", choices=sorted(PLATFORMS), required=True)
    package.add_argument("--output", type=Path)
    host = modes.add_parser("serve", help="Run the Compose store and watch for local updates")
    host.add_argument("--directory", type=Path, required=True)
    host.add_argument("--port", type=int, default=3000)
    host.add_argument("--image", default=PUBLIC_IMAGE, help="Initial store image")
    args = parser.parse_args()
    os.umask(0o077)
    if args.mode == "package":
        pack(args.platform, args.output)
        return
    directory = args.directory.resolve()
    if not (directory / ".env").is_file():
        parser.error("The store directory must contain a .env file.")
    with (directory / "runner.lock").open("a+") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        Host(directory, args.port, args.image).serve()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
