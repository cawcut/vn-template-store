import json
from pathlib import Path
import re
import sys
import types
import unittest
from unittest.mock import Mock, patch

from publish import render_release_manifest


def load_runbook():
    template = Path(__file__).with_name("template.yaml").read_text()
    body = re.search(r"^              Script: \|\n(.*?)^          - action: aws:runCommand", template, re.M | re.S)[1]
    script = "\n".join(line[16:] for line in body.splitlines())
    namespace = {}
    with patch.dict(sys.modules, {
        "boto3": types.SimpleNamespace(client=Mock()),
        "botocore.config": types.SimpleNamespace(Config=Mock()),
    }):
        exec(compile(script, "stack-release-runbook", "exec"), namespace)
    return namespace


class ReleaseManifestTest(unittest.TestCase):
    def test_stack_updates_require_an_explicit_opt_in_for_the_release(self):
        image = "sha256:" + "a" * 64
        template_digest = "b" * 64
        changelog = (
            "## [0.7.3]\n\n<!-- apply-cloudformation-stack-update -->\n\n"
            "### Changed\n\n- Update the store release permissions.\n\n"
            "## [0.7.2]\n\n### Changed\n\n- Configure the language for new stores.\n"
        )
        with patch.object(Path, "read_text", return_value=changelog):
            app_only = json.loads(render_release_manifest("0.7.2", image, template_digest))
            stack_update = json.loads(render_release_manifest("0.7.3", image, template_digest))
        self.assertNotIn("stack_template_sha256", app_only)
        self.assertEqual(app_only["image_digest"], image)
        self.assertEqual(stack_update["stack_template_sha256"], template_digest)
        self.assertNotIn("apply-cloudformation-stack-update", stack_update["release_notes"])


class StackReleaseTest(unittest.TestCase):
    def setUp(self):
        self.runbook = load_runbook()

    def test_only_in_place_release_policy_document_changes_are_allowed(self):
        allowed = {
            "LogicalResourceId": "StoreReleasePermissions",
            "ResourceType": "AWS::IAM::ManagedPolicy",
            "Action": "Modify",
            "Replacement": "False",
            "Scope": ["Properties"],
            "Details": [{"Target": {"Name": "PolicyDocument"}}],
        }
        validate = self.runbook["validate_changes"]
        validate([{"ResourceChange": allowed}])
        for overrides in (
            {"Replacement": "Conditional"},
            {"Action": "Remove"},
            {"LogicalResourceId": "StorePermissionsBoundary"},
            {"Details": [{"Target": {"Name": "Roles"}}]},
            {"Details": []},
        ):
            with self.subTest(overrides=overrides), self.assertRaises(ValueError):
                validate([{"ResourceChange": {**allowed, **overrides}}])

    def test_an_unverified_template_never_assumes_the_deployment_role(self):
        manifest = {
            "version": "0.6.5",
            "minimum_version": "0.6.4",
            "image_digest": "sha256:" + "a" * 64,
            "stack_template_sha256": "b" * 64,
        }
        self.runbook["download"] = Mock(side_effect=[json.dumps(manifest).encode(), b"unexpected template"])
        with self.assertRaisesRegex(ValueError, "does not match"):
            self.runbook["apply_release"]({"target": "0.6.5"}, None)
        self.runbook["boto3"].client.assert_not_called()

    def test_legacy_manifest_keeps_the_app_only_upgrade_path(self):
        image = "sha256:" + "a" * 64
        self.runbook["download"] = Mock(return_value=json.dumps({
            "version": "0.6.5",
            "minimum_version": "0.6.4",
            "image_digest": image,
        }).encode())
        result = self.runbook["apply_release"]({"target": "0.6.5"}, None)
        self.assertEqual(result, {"pinned_release": image + ",0.6.4"})
        self.runbook["boto3"].client.assert_not_called()


if __name__ == "__main__":
    unittest.main()
