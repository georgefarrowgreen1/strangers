import hashlib
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch
import publish


class Progress:
    def __init__(self):
        self.messages = []

    def update(self, title, summary, **_details):
        self.messages.append((title, summary))


class AuthenticationTests(unittest.TestCase):
    def test_repository_secret_is_the_only_authentication_source(self):
        source = {"PATH": "/bin", "GH_TOKEN": "untrusted-token", "GITHUB_TOKEN": "job-only-token",
                  "PUBLISH_CHECK_TOKEN": "progress-token", "STRANGERS_DEPLOY_TOKEN": " saved-token "}
        env = publish.runner_environment(Path("/temporary/auth"), source)
        self.assertEqual(env["GH_TOKEN"], "saved-token")
        for name in ["GITHUB_TOKEN", "PUBLISH_CHECK_TOKEN", "STRANGERS_DEPLOY_TOKEN"]:
            self.assertNotIn(name, env)
        self.assertEqual(env["PATH"], "/bin")
        self.assertEqual(source["GH_TOKEN"], "untrusted-token")
        self.assertEqual(env["GIT_TERMINAL_PROMPT"], "0")

    def test_missing_secret_stops_without_device_authentication(self):
        env = publish.runner_environment(Path("/temporary/auth"), {"GH_TOKEN": "other-token"})
        with patch.object(publish, "command") as command:
            with self.assertRaisesRegex(RuntimeError, "STRANGERS_DEPLOY_TOKEN is missing"):
                publish.authenticate(env, Progress())
            command.assert_not_called()

    def test_expected_collaborator_and_write_permission_are_verified(self):
        progress = Progress()
        responses = [json.dumps({"id": publish.EXPECTED_USER_ID}), json.dumps({"permissions": {"push": True}})]
        with patch.object(publish, "command", side_effect=responses) as command:
            publish.authenticate({"GH_TOKEN": "private-test-token"}, progress)
            self.assertEqual([call.args[0] for call in command.call_args_list],
                             [["gh", "api", "user"], ["gh", "api", "repos/" + publish.TARGET]])
        self.assertNotIn("private-test-token", str(progress.messages))
        self.assertIn("Saved deployment access verified", str(progress.messages))

    def test_wrong_account_stops_before_repository_access(self):
        with patch.object(publish, "command", return_value=json.dumps({"id": 1})) as command:
            with self.assertRaisesRegex(RuntimeError, "does not belong"):
                publish.authenticate({"GH_TOKEN": "private-test-token"}, Progress())
            self.assertEqual(command.call_count, 1)

    def test_read_only_token_cannot_publish(self):
        responses = [json.dumps({"id": publish.EXPECTED_USER_ID}), json.dumps({"permissions": {"push": False}})]
        with patch.object(publish, "command", side_effect=responses):
            with self.assertRaisesRegex(RuntimeError, "no write access"):
                publish.authenticate({"GH_TOKEN": "private-test-token"}, Progress())

    def test_failed_command_redacts_secret_before_reporting(self):
        token = "private-token-that-must-not-leak"
        result = subprocess.CompletedProcess([], 1, stdout="", stderr="Denied token=" + token)
        with patch.object(publish.subprocess, "run", return_value=result):
            with self.assertRaises(RuntimeError) as failure:
                publish.command(["gh", "api", "user"], env={"GH_TOKEN": token})
        self.assertNotIn(token, str(failure.exception))
        self.assertIn("[REDACTED]", str(failure.exception))

    def test_progress_redacts_repository_secret(self):
        with patch.dict(publish.os.environ, {"GITHUB_SHA": "source-sha", "GITHUB_REPOSITORY": "owner/publisher", "PUBLISH_CHECK_TOKEN": "progress-token", "STRANGERS_DEPLOY_TOKEN": "private-deploy-token"}):
            progress = publish.Progress()
            with patch.object(progress, "request", return_value={"id": 42}) as request:
                progress.update("Status", "Denied private-deploy-token")
                self.assertNotIn("private-deploy-token", json.dumps(request.call_args.args[2]))

    def test_destination_branch_cannot_be_overwritten(self):
        branch = f"refs/heads/{publish.BRANCH}"
        with self.assertRaisesRegex(RuntimeError, "was not found"):
            publish.verify_destination("")
        for head in {publish.PREVIOUS, publish.EXPECTED}:
            self.assertEqual(publish.verify_destination(f"{head} {branch}"), head)
        with self.assertRaisesRegex(RuntimeError, "other work"):
            publish.verify_destination(f"unrelated {branch}")


class PayloadTests(unittest.TestCase):
    def test_bundle_exposes_only_the_reviewed_source_ref(self):
        refs = subprocess.check_output(
            ["git", "bundle", "list-heads", str(publish.ROOT / "wholesale-staff-integration.bundle")],
            text=True,
        )
        self.assertEqual(refs.split(), [publish.EXPECTED, publish.BUNDLE_REF])

    def test_base_must_match_the_reviewed_main_ref(self):
        with patch.object(publish, "command", return_value=f"{publish.BASE}\trefs/heads/main"):
            publish.verify_base(env={}, cwd=None)
        for response in ("", f"{publish.EXPECTED}\trefs/heads/main", f"{publish.BASE}\trefs/heads/other"):
            with self.subTest(response=response):
                with patch.object(publish, "command", return_value=response):
                    with self.assertRaisesRegex(RuntimeError, "production base changed"):
                        publish.verify_base(env={}, cwd=None)

    def release_pr(self, **changes):
        return {"url": publish.RELEASE_URL, "state": "OPEN", "baseRefName": "main", "headRefName": publish.BRANCH,
                "headRefOid": publish.PREVIOUS, "isDraft": False, "isCrossRepository": False, "autoMergeRequest": None,
                **changes}

    def test_bundle_commit_must_have_only_the_reviewed_release_parent(self):
        responses = {
            ("git", "rev-parse", publish.BRANCH): publish.EXPECTED,
            ("git", "rev-parse", publish.EXPECTED + "^{tree}"): publish.EXPECTED_TREE,
            ("git", "rev-list", "--parents"): f"{publish.EXPECTED} {publish.BASE} {'d' * 40}",
        }
        def read(args, **kwargs):
            if args[:3] == ["gh", "pr", "list"]:
                return "[]" if "merged" in args else json.dumps([self.release_pr()])
            return responses.get(tuple(args[:3]), "")

        with patch.object(publish, "command", side_effect=read) as mock:
            with self.assertRaisesRegex(RuntimeError, "not the sole parent"):
                publish.publish({}, Progress(), Path("/temporary/release"))
        commands = [call.args[0] for call in mock.call_args_list]
        self.assertFalse(any(args[0] == "docker" or (args[0] == "git" and "push" in args) for args in commands))


    def test_existing_release_pr_must_match_the_reviewed_branch_and_head(self):
        pr = self.release_pr()
        with patch.object(publish, "command", return_value=json.dumps([pr])):
            self.assertEqual(publish.existing_release_pr(env={}, allowed_heads={publish.PREVIOUS}), publish.PREVIOUS)
        with patch.object(publish, "command", return_value="[]"):
            with self.assertRaisesRegex(RuntimeError, "was not found"):
                publish.existing_release_pr(env={}, allowed_heads={publish.PREVIOUS})
        with patch.object(publish, "command", return_value=json.dumps([pr, pr])):
            with self.assertRaisesRegex(RuntimeError, "Multiple pull requests"):
                publish.existing_release_pr(env={}, allowed_heads={publish.PREVIOUS})
        for change in ({"url": f"https://github.com/{publish.TARGET}/pull/399"}, {"state": "CLOSED"},
                       {"baseRefName": "other"}, {"headRefName": "other"},
                       {"headRefOid": publish.BASE}, {"isDraft": True}, {"isCrossRepository": True}):
            with self.subTest(change=change):
                with self.assertRaisesRegex(RuntimeError, "did not match the reviewed release"):
                    publish.verify_release_pr(pr | change, {publish.PREVIOUS})

    def test_tests_run_must_belong_to_the_reviewed_source_and_workflow(self):
        reviewed = {"id": 1, "name": "Tests", "event": "pull_request", "path": ".github/workflows/test.yml",
                    "head_sha": publish.EXPECTED, "head_branch": publish.BRANCH,
                    "head_repository": {"full_name": publish.TARGET}, "pull_requests": [{"number": publish.RELEASE_PR}]}
        latest = reviewed | {"id": 2}
        runs = [reviewed, latest, reviewed | {"id": 3, "head_sha": publish.BASE},
                reviewed | {"id": 4, "path": "other.yml"}, reviewed | {"id": 5, "event": "push"},
                reviewed | {"id": 6, "head_branch": "other"}, reviewed | {"id": 7, "head_repository": None},
                reviewed | {"id": 8, "head_repository": {"full_name": "other/StrangersRepo"}},
                reviewed | {"id": 9, "pull_requests": [{"number": publish.RELEASE_PR + 1}]},
                reviewed | {"id": 10, "pull_requests": []}]
        with patch.object(publish, "command", return_value=json.dumps({"workflow_runs": runs})):
            self.assertEqual(publish.release_tests({}), [latest, reviewed])

    def check_existing_publication(self, *, starting_head, failure, expected_pushes):
        branch = f"refs/heads/{publish.BRANCH}"
        head = starting_head

        def read(args, **kwargs):
            nonlocal head
            if args[:3] == ["gh", "pr", "list"]:
                return "[]" if "merged" in args else json.dumps([self.release_pr(headRefOid=head)])
            if args[:3] == ["gh", "pr", "view"]:
                return json.dumps(self.release_pr(headRefOid=head))
            if args[:3] == ["git", "ls-remote", "--heads"]:
                return f"{head} {branch}"
            if args[0] == "git" and "push" in args:
                head = publish.EXPECTED
            if args[:2] == ["git", "rev-parse"]:
                return publish.EXPECTED if args[2] == publish.BRANCH else publish.EXPECTED_TREE
            if args[:3] == ["git", "rev-list", "--parents"]:
                parent = publish.BASE if args[-1] == publish.PREVIOUS else publish.PREVIOUS
                return f"{args[-1]} {parent}"
            return ""

        with (patch.object(publish, "command", side_effect=read) as mock, patch.object(publish, "verify_base"),
              patch.object(publish, "update_release_metadata"),
              patch.object(publish, "release_tests", return_value=[{"status": "completed", "conclusion": "failure"}])):
            with self.assertRaisesRegex(RuntimeError, failure):
                publish.publish({}, Progress(), Path("/temporary/release"))
        commands = [call.args[0] for call in mock.call_args_list]
        prohibited = [["gh", "pr", "create"], ["gh", "pr", "merge"], ["gh", "run", "rerun"], ["gh", "workflow", "run"]]
        self.assertFalse(any(args[:3] in prohibited for args in commands))
        self.assertEqual([args[-1] for args in commands if args[0] == "git" and "push" in args], expected_pushes)

    @patch.object(publish, "EXPECTED", "d" * 40)
    def test_existing_publication_pushes_only_the_reviewed_branch_and_stops_on_test_failure(self):
        branch = f"refs/heads/{publish.BRANCH}"
        self.check_existing_publication(starting_head=publish.PREVIOUS, failure="Tests concluded failure",
                                        expected_pushes=[f"{branch}:{branch}"])

    @patch.object(publish, "EXPECTED", "d" * 40)
    def test_already_updated_head_is_resumed_without_another_push(self):
        self.check_existing_publication(starting_head=publish.EXPECTED, failure="Tests concluded failure", expected_pushes=[])

    @patch.object(publish, "EXPECTED", "d" * 40)
    def test_unreviewed_head_stops_without_pushing(self):
        self.check_existing_publication(starting_head=publish.BASE, failure="did not match the reviewed release", expected_pushes=[])

    def test_only_untouched_metadata_is_updated_on_the_reviewed_pr(self):
        original_body = "Original\n"
        updated_body = (publish.ROOT / "pull-request.txt").read_bytes().decode("utf-8")
        inputs = [
            (publish.ORIGINAL_TITLE, original_body, {"title": publish.RELEASE_TITLE, "body": updated_body}),
            ("Edited title", original_body, {"body": updated_body}),
            (publish.ORIGINAL_TITLE, "Edited body", {"title": publish.RELEASE_TITLE}),
            ("Edited title", "Edited body", {}),
        ]
        for title, body, expected in inputs:
            pr = self.release_pr(headRefOid=publish.EXPECTED, title=title, body=body)
            with (self.subTest(title=title, body=body),
                  patch.object(publish, "ORIGINAL_BODY_DIGEST", hashlib.sha256(original_body.encode()).hexdigest()),
                  patch.object(publish, "command", return_value=json.dumps(pr)) as mock):
                publish.update_release_metadata({})
                self.assertEqual(mock.call_count, 2 if expected else 1)
                if expected:
                    self.assertEqual(mock.call_args.args[0], ["gh", "api", "--method", "PATCH",
                                     f"repos/{publish.TARGET}/pulls/{publish.RELEASE_PR}", "--input", "-"])
                    self.assertEqual(json.loads(mock.call_args.kwargs["input_text"]), expected)

    def test_metadata_update_refuses_an_unreviewed_pr_head(self):
        pr = self.release_pr(headRefOid=publish.BASE, title=publish.ORIGINAL_TITLE, body="Original\n")
        with patch.object(publish, "command", return_value=json.dumps(pr)) as mock:
            with self.assertRaisesRegex(RuntimeError, "did not match the reviewed release"):
                publish.update_release_metadata({})
            self.assertEqual(mock.call_count, 1)


class MergeIdentityTests(unittest.TestCase):
    def test_only_the_verified_open_head_has_native_auto_merge_disabled(self):
        with patch.object(publish, "command") as command:
            publish.use_saved_merge_identity({"state": "OPEN", "headRefOid": publish.EXPECTED, "autoMergeRequest": {"enabledAt": "now"}}, "https://github.com/example/pull/129", {})
            self.assertEqual(command.call_args.args[0], ["gh", "pr", "merge", "https://github.com/example/pull/129", "--repo", publish.TARGET, "--disable-auto"])
        with patch.object(publish, "command") as command:
            publish.use_saved_merge_identity({"state": "OPEN", "headRefOid": publish.EXPECTED, "autoMergeRequest": None}, "url", {})
            command.assert_not_called()

    def test_a_changed_head_is_refused_before_changing_merge_settings(self):
        with patch.object(publish, "command") as command:
            with self.assertRaisesRegex(RuntimeError, "PR head changed"):
                publish.use_saved_merge_identity({"state": "OPEN", "headRefOid": "other", "autoMergeRequest": {}}, "url", {})
            command.assert_not_called()


if __name__ == "__main__":
    unittest.main()
