import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch
import publish


class Progress:
    def __init__(self):
        self.messages = []

    def update(self, title, summary):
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
        publish.verify_destination(f"{publish.PRIOR} refs/heads/{publish.BRANCH}", publish.PRIOR)
        for tip in ("", "unrelated refs/heads/" + publish.BRANCH):
            with self.assertRaisesRegex(RuntimeError, "differs"):
                publish.verify_destination(tip, publish.PRIOR)


class PayloadTests(unittest.TestCase):
    def test_unpinned_recovery_stops_before_repository_access(self):
        with patch.object(publish, "EXPECTED", publish.PRIOR), patch.object(publish, "command") as command:
            with self.assertRaisesRegex(RuntimeError, "needs a new reviewed source"):
                publish.publish({}, Progress(), Path("/unused"))
            command.assert_not_called()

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


    def test_existing_release_pr_must_match_the_reviewed_number_branch_and_head(self):
        pr = {"url": publish.RELEASE_URL, "state": "OPEN",
              "baseRefName": "main", "headRefName": publish.BRANCH, "headRefOid": publish.PRIOR,
              "isDraft": False, "isCrossRepository": False}
        with patch.object(publish, "command", return_value=json.dumps(pr)) as command:
            self.assertEqual(publish.existing_release_pr(env={}, heads=(publish.PRIOR,)), pr["url"])
            self.assertEqual(command.call_args.args[0][:4], ["gh", "pr", "view", "382"])
        for change in ({"url": f"https://github.com/{publish.TARGET}/pull/381"}, {"state": "CLOSED"},
                       {"baseRefName": "other"}, {"headRefName": "other"},
                       {"headRefOid": publish.BASE}, {"isDraft": True}, {"isCrossRepository": True}):
            with self.subTest(change=change):
                with self.assertRaisesRegex(RuntimeError, "did not match the reviewed release"):
                    publish.verify_release_pr(pr | change, publish.PRIOR)

    def test_existing_release_pr_waits_for_updated_head_metadata(self):
        prior = {"url": publish.RELEASE_URL, "state": "OPEN", "baseRefName": "main",
                 "headRefName": publish.BRANCH, "headRefOid": publish.PRIOR,
                 "isDraft": False, "isCrossRepository": False}
        expected = "3" * 40
        updated = prior | {"headRefOid": expected}
        with patch.object(publish, "command", side_effect=[json.dumps(prior), json.dumps(updated)]):
            with patch.object(publish.time, "sleep") as sleep:
                self.assertEqual(publish.existing_release_pr(env={}, heads=(publish.PRIOR, expected)), prior["url"])
                sleep.assert_called_once_with(2)


class ReviewedResumeTests(unittest.TestCase):
    def test_only_the_pinned_tests_run_for_pr_382_is_accepted(self):
        result = {"id": publish.REVIEWED_TEST_RUN, "name": "Tests", "event": "pull_request",
                  "head_sha": publish.EXPECTED, "pull_requests": [{"number": publish.RELEASE_PR}]}
        with patch.object(publish, "command", return_value=json.dumps(result)):
            self.assertEqual(publish.read_reviewed_tests({}), result)
        for changed in ({"head_sha": publish.PRIOR}, {"pull_requests": [{"number": 381}]}, {"event": "push"}):
            with self.subTest(changed=changed):
                with patch.object(publish, "command", return_value=json.dumps(result | changed)):
                    with self.assertRaisesRegex(RuntimeError, "did not match"):
                        publish.read_reviewed_tests({})

    def test_retry_requires_only_the_pinned_failed_browser_job(self):
        jobs = [{"name": f"shard {number} of 4", "head_sha": publish.EXPECTED, "status": "completed",
                 "conclusion": "success"} for number in range(1, 5)]
        jobs[-1].update(id=publish.REVIEWED_FAILED_JOB, conclusion="failure",
                        steps=[{"name": "Site test in a browser", "conclusion": "failure"}])
        with patch.object(publish, "command", return_value=json.dumps({"jobs": jobs})):
            publish.verify_reviewed_failed_shard({})
        for index, change in ((0, {"conclusion": "failure"}), (3, {"id": 1}),
                              (3, {"steps": [{"name": "Typecheck and API tests", "conclusion": "failure"}]})):
            with self.subTest(change=change):
                changed = [job | change if position == index else job for position, job in enumerate(jobs)]
                with patch.object(publish, "command", return_value=json.dumps({"jobs": changed})):
                    with self.assertRaisesRegex(RuntimeError, "reviewed"):
                        publish.verify_reviewed_failed_shard({})


class RetryTests(unittest.TestCase):
    def test_exact_schema_fixture_reader_lock_can_retry_once(self):
        log = "not ok 100 - migrations run once each, in order, and are recorded; the list indexes are used\nCommand failed: wrangler d1 execute kitchen-diary --local --persist-to /tmp/test --json --command SELECT id FROM wholesale_invoice_settings\ndatabase is locked: SQLITE_BUSY\ntest/migration.test.mjs:85:24\n# fail 1\n"
        self.assertTrue(publish.transient_schema_read_lock(log))
        for old, new in [("# fail 1", "# fail 2"), ("# fail 1", "# fail 10"), ("SELECT id", "UPDATE id"), ("test/migration.test.mjs:85:", "test/other.test.mjs:85:"), ("the list indexes are used", "an unrelated test"), ("--local --persist-to", "--remote --persist-to")]:
            self.assertFalse(publish.transient_schema_read_lock(log.replace(old, new)))

    def test_schema_reader_retry_never_accepts_assertion_failures(self):
        log = "not ok 100 - migrations run once each, in order, and are recorded; the list indexes are used\nwrangler --local --persist-to /tmp/test --json --command SELECT id FROM wholesale_invoice_settings\ndatabase is locked: SQLITE_BUSY\ntest/migration.test.mjs:85:24\n# fail 1\n"
        for error in ["ERR_ASSERTION", "AssertionError"]:
            self.assertFalse(publish.transient_schema_read_lock(log + error))

    def test_exact_migration_sequence_reader_lock_is_retryable(self):
        log = (
            "not ok 161 - migrations run once each, in order, and are recorded; the list indexes are used\n"
            "Command failed: wrangler d1 execute kitchen-diary --local --persist-to /tmp/test "
            "--json --command SELECT v FROM meta WHERE k='seq'\n"
            "database is locked: SQLITE_BUSY\ntest/migration.test.mjs:86:20\n# fail 1\n"
        )
        self.assertTrue(publish.transient_schema_read_lock(log))
        for old, new in [
            ("SELECT v", "UPDATE meta"),
            ("test/migration.test.mjs:86:", "test/migration.test.mjs:87:"),
            ("# fail 1", "# fail 2"),
            ("--local --persist-to", "--remote --persist-to"),
        ]:
            with self.subTest(old=old):
                self.assertFalse(publish.transient_schema_read_lock(log.replace(old, new)))

    def test_only_the_observed_invoice_port_collision_is_retryable(self):
        log = "\n".join(f"not ok {i} - wholesale invoices: case {i}\n failureType: 'hookFailed'\n Address already in use (127.0.0.1:39849)" for i in range(9)) + "\n# fail 9\n"
        self.assertTrue(publish.transient_invoice_fixture_port(log))
        self.assertFalse(publish.transient_invoice_fixture_port(log.replace("# fail 9", "# fail 10")))
        self.assertFalse(publish.transient_invoice_fixture_port(log.replace("case 0", "case 0\n Address already in use (127.0.0.1:39850)")))
        self.assertFalse(publish.transient_invoice_fixture_port(log.replace("hookFailed", "testCodeFailure", 1)))
        self.assertFalse(publish.transient_invoice_fixture_port(log.replace("wholesale invoices: case 0", "an unrelated failure")))
        self.assertFalse(publish.transient_invoice_fixture_port(log + "ERR_ASSERTION"))

    def test_only_single_observed_migration_lock_is_retryable(self):
        log = "not ok 132 - Migration 16 preserves legacy Sandbox tokens/mappings\n database is locked: SQLITE_BUSY\n# fail 1\n"
        self.assertTrue(publish.transient_database_lock(log))
        self.assertFalse(publish.transient_database_lock(log.replace("# fail 1", "# fail 2")))
        self.assertFalse(publish.transient_database_lock(log.replace("# fail 1", "# fail 10")))
        self.assertFalse(publish.transient_database_lock(log.replace("database is locked: SQLITE_BUSY", "assertion failed")))
        self.assertFalse(publish.transient_database_lock(log.replace("Migration 16 preserves legacy Sandbox tokens/mappings", "another test")))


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
