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
        with patch.object(publish, "command", return_value=json.dumps([pr])):
            self.assertEqual(publish.existing_release_pr(env={}), pr["url"])
        with patch.object(publish, "command", return_value="[]"):
            with self.assertRaisesRegex(RuntimeError, "existing release pull request was not found"):
                publish.existing_release_pr(env={})
        with patch.object(publish, "command", return_value=json.dumps([pr, pr])):
            with self.assertRaisesRegex(RuntimeError, "Multiple pull requests"):
                publish.existing_release_pr(env={})
        for change in ({"url": f"https://github.com/{publish.TARGET}/pull/392"}, {"state": "CLOSED"},
                       {"baseRefName": "other"}, {"headRefName": "other"},
                       {"headRefOid": publish.BASE}, {"isDraft": True}, {"isCrossRepository": True}):
            with self.subTest(change=change):
                with self.assertRaisesRegex(RuntimeError, "did not match the reviewed release"):
                    publish.verify_release_pr(pr | change)


class ReviewedResumeTests(unittest.TestCase):
    def test_only_the_pinned_pull_request_tests_run_is_accepted(self):
        run = {"id": publish.REVIEWED_TEST_RUN, "name": "Tests", "event": "pull_request",
               "path": ".github/workflows/test.yml", "head_sha": publish.EXPECTED, "head_branch": publish.BRANCH,
               "pull_requests": [{"number": publish.RELEASE_PR}], "run_attempt": 1}
        for attempt in (1, 2):
            accepted = run | {"run_attempt": attempt}
            with patch.object(publish, "command", return_value=json.dumps(accepted)):
                self.assertEqual(publish.read_reviewed_tests({}), accepted)
        for changed in ({"id": 1}, {"head_sha": publish.BASE}, {"head_branch": "other"}, {"pull_requests": [{"number": 392}]},
                        {"event": "push"}, {"path": "wrong.yml"}, {"run_attempt": 3}):
            with self.subTest(changed=changed):
                with patch.object(publish, "command", return_value=json.dumps(run | changed)):
                    with self.assertRaisesRegex(RuntimeError, "did not match"):
                        publish.read_reviewed_tests({})

    def test_retry_requires_only_the_pinned_browser_job_and_its_failed_gate(self):
        jobs = [{"name": name, "head_sha": publish.EXPECTED, "status": "completed",
                 "conclusion": "success"} for name in [
                     *(f"shard {number} of 4" for number in range(1, 5)), "test",
                 ]]
        failed = next(job for job in jobs if job["name"] == publish.REVIEWED_FAILED_SHARD)
        failed.update(id=publish.REVIEWED_FAILED_JOB, conclusion="failure",
                      steps=[{"name": "Site test in a browser", "conclusion": "failure"}])
        jobs[-1]["conclusion"] = "failure"
        with patch.object(publish, "command", return_value=json.dumps({"jobs": jobs})):
            publish.verify_reviewed_failed_shard({})
        changes = (
            ("shard 1 of 4", {"conclusion": "failure"}),
            (publish.REVIEWED_FAILED_SHARD, {"id": 1}),
            (publish.REVIEWED_FAILED_SHARD, {"steps": [{"name": "Typecheck and API tests", "conclusion": "failure"}]}),
            ("test", {"status": "in_progress"}),
        )
        for name, change in changes:
            with self.subTest(change=change):
                changed = [job | change if job["name"] == name else job for job in jobs]
                with patch.object(publish, "command", return_value=json.dumps({"jobs": changed})):
                    with self.assertRaisesRegex(RuntimeError, "reviewed"):
                        publish.verify_reviewed_failed_shard({})

    def test_resume_requires_the_existing_release_branch(self):
        with self.assertRaisesRegex(RuntimeError, "existing release branch was not found"):
            publish.verify_destination("")

    def test_failed_second_attempt_leaves_the_pr_open_after_one_targeted_retry(self):
        pr = {"state": "OPEN", "headRefOid": publish.EXPECTED, "autoMergeRequest": None}
        command_responses = {
            ("gh", "pr", "list"): "[]",
            ("gh", "pr", "view"): json.dumps(pr),
            ("git", "rev-parse", publish.BRANCH): publish.EXPECTED,
            ("git", "rev-parse", publish.EXPECTED + "^{tree}"): publish.EXPECTED_TREE,
            ("git", "ls-remote", "--heads"): f"{publish.EXPECTED}\trefs/heads/{publish.BRANCH}",
        }
        attempt_one = {"status": "completed", "run_attempt": 1, "conclusion": "failure"}
        attempt_two = attempt_one | {"run_attempt": 2}
        with (
            patch.object(publish, "command", side_effect=lambda args, **kwargs: command_responses.get(tuple(args[:3]), "")) as command,
            patch.object(publish, "existing_release_pr", return_value=publish.RELEASE_URL),
            patch.object(publish, "verify_base"),
            patch.object(publish, "verify_reviewed_failed_shard") as verify_shard,
            patch.object(publish, "read_reviewed_tests", side_effect=[attempt_one, attempt_one, attempt_two]),
            patch.object(publish.time, "sleep"),
        ):
            with self.assertRaisesRegex(RuntimeError, "attempt 2 concluded failure"):
                publish.publish({}, Progress(), Path("/temporary/release"))
        verify_shard.assert_called_once_with({})
        gh_mutations = [call.args[0] for call in command.call_args_list
                        if call.args[0][0] == "gh"
                        and call.args[0][:3] not in (["gh", "pr", "list"], ["gh", "pr", "view"])]
        self.assertEqual(gh_mutations, [["gh", "run", "rerun", str(publish.REVIEWED_TEST_RUN),
                                        "--repo", publish.TARGET, "--job", str(publish.REVIEWED_FAILED_JOB)]])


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
