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
        for head in (publish.PRIOR, publish.EXPECTED):
            self.assertEqual(publish.verify_destination(f"{head} refs/heads/{publish.BRANCH}"), head)
        with self.assertRaisesRegex(RuntimeError, "destination branch response"):
            publish.verify_destination("")
        with self.assertRaisesRegex(RuntimeError, "other work"):
            publish.verify_destination("unrelated refs/heads/" + publish.BRANCH)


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


    def test_existing_release_pr_must_match_the_reviewed_branch_and_head(self):
        pr = {"url": publish.RELEASE_URL, "state": "OPEN",
              "baseRefName": "main", "headRefName": publish.BRANCH, "headRefOid": publish.EXPECTED,
              "isDraft": False, "isCrossRepository": False}
        old = pr | {"headRefOid": publish.PRIOR}
        with patch.object(publish, "command", return_value=json.dumps(old)) as command:
            self.assertEqual(publish.existing_release_pr(env={}, head=publish.PRIOR), pr["url"])
            self.assertEqual(command.call_args.args[0][:4], ["gh", "pr", "view", "394"])
        with (patch.object(publish, "command", side_effect=[json.dumps(old), json.dumps(pr)]),
              patch.object(publish.time, "sleep") as sleep):
            self.assertEqual(publish.existing_release_pr(env={}, head=publish.EXPECTED), pr["url"])
            sleep.assert_called_once_with(2)
        for change in ({"url": f"https://github.com/{publish.TARGET}/pull/393"}, {"state": "CLOSED"},
                       {"baseRefName": "other"}, {"headRefName": "other"},
                       {"headRefOid": publish.BASE}, {"isDraft": True}, {"isCrossRepository": True}):
            with self.subTest(change=change):
                with self.assertRaisesRegex(RuntimeError, "did not match the reviewed release"):
                    publish.verify_release_pr(pr | change, publish.EXPECTED)

    def test_tests_run_must_belong_to_the_updated_head_and_same_pull_request(self):
        new = {"id": 1, "name": "Tests", "event": "pull_request", "path": ".github/workflows/test.yml",
               "head_sha": publish.EXPECTED, "head_branch": publish.BRANCH, "pull_requests": [{"number": 394}]}
        runs = [new, new | {"id": 2, "head_sha": publish.PRIOR}, new | {"id": 3, "pull_requests": []},
                new | {"id": 4, "path": "another.yml"}, new | {"id": 5, "head_branch": "other"}]
        with patch.object(publish, "command", return_value=json.dumps({"workflow_runs": runs})):
            self.assertEqual(publish.release_tests({}), [new])

    def test_existing_pr_gets_one_fast_forward_and_failed_tests_stop(self):
        command_responses = {
            ("gh", "pr", "list"): "[]",
            ("gh", "pr", "view"): json.dumps({"state": "OPEN", "headRefOid": publish.EXPECTED, "autoMergeRequest": None}),
            ("git", "rev-parse", publish.BRANCH): publish.EXPECTED,
            ("git", "rev-parse", publish.EXPECTED + "^{tree}"): publish.EXPECTED_TREE,
        }
        for start in (publish.PRIOR, publish.EXPECTED):
            with (self.subTest(start=start),
                  patch.object(publish, "command", side_effect=lambda args, **kw: command_responses.get(tuple(args[:3]), "")) as command,
                  patch.object(publish, "verify_base"),
                  patch.object(publish, "verify_pending_update", return_value=start),
                  patch.object(publish, "existing_release_pr", return_value=publish.RELEASE_URL),
                  patch.object(publish, "release_tests", return_value=[{"status": "completed", "conclusion": "failure"}])):
                with self.assertRaisesRegex(RuntimeError, "Tests concluded failure"):
                    publish.publish({}, Progress(), Path("/temporary/release"))
                calls = [call.args[0] for call in command.call_args_list]
                ref = f"refs/heads/{publish.BRANCH}"
                pushes = [args[5:] for args in calls if args[0] == "git" and "push" in args]
                self.assertEqual(pushes, [["push", "origin", f"{ref}:{ref}"]] if start == publish.PRIOR else [])
                self.assertEqual([args[:3] for args in calls if args[0] == "gh"], [["gh", "pr", "list"], ["gh", "pr", "view"]])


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
