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
        publish.verify_destination("")
        publish.verify_destination(f"{publish.EXPECTED} refs/heads/{publish.BRANCH}")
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
        pr = {"url": f"https://github.com/{publish.TARGET}/pull/123", "state": "OPEN",
              "baseRefName": "main", "headRefName": publish.BRANCH, "headRefOid": publish.EXPECTED,
              "isDraft": False, "isCrossRepository": False}
        with patch.object(publish, "command", return_value=json.dumps([pr])):
            self.assertEqual(publish.existing_release_pr(env={}), pr["url"])
        with patch.object(publish, "command", return_value="[]"):
            self.assertIsNone(publish.existing_release_pr(env={}))
        with patch.object(publish, "command", return_value=json.dumps([pr, pr])):
            with self.assertRaisesRegex(RuntimeError, "Multiple pull requests"):
                publish.existing_release_pr(env={})
        for change in ({"url": f"https://github.com/another/repo/pull/123"}, {"state": "CLOSED"},
                       {"baseRefName": "other"}, {"headRefName": "other"},
                       {"headRefOid": publish.BASE}, {"isDraft": True}, {"isCrossRepository": True}):
            with self.subTest(change=change):
                with self.assertRaisesRegex(RuntimeError, "did not match the reviewed release"):
                    publish.verify_release_pr(pr | change)

    def test_tests_run_must_belong_to_the_reviewed_source_and_workflow(self):
        reviewed = {"id": 1, "name": "Tests", "event": "pull_request", "path": ".github/workflows/test.yml",
                    "head_sha": publish.EXPECTED, "head_branch": publish.BRANCH,
                    "head_repository": {"full_name": publish.TARGET}, "pull_requests": []}
        latest = reviewed | {"id": 2, "pull_requests": [{"number": 123}]}
        runs = [reviewed, latest, reviewed | {"id": 3, "head_sha": publish.BASE},
                reviewed | {"id": 4, "path": "other.yml"}, reviewed | {"id": 5, "event": "push"},
                reviewed | {"id": 6, "head_branch": "other"}, reviewed | {"id": 7, "head_repository": None},
                reviewed | {"id": 8, "head_repository": {"full_name": "other/StrangersRepo"}},
                reviewed | {"id": 9, "pull_requests": [{"number": 124}]}]
        with patch.object(publish, "command", return_value=json.dumps({"workflow_runs": runs})):
            self.assertEqual(publish.release_tests({}, 123), [latest, reviewed])

    def test_merged_release_requires_the_exact_protected_tests_run(self):
        url = f"https://github.com/{publish.TARGET}/pull/123"
        for runs in ([], [{"status": "in_progress", "conclusion": None}],
                     [{"status": "completed", "conclusion": "failure"}]):
            with (self.subTest(runs=runs), patch.object(publish, "release_tests", return_value=runs) as tests,
                  patch.object(publish, "command") as command):
                with self.assertRaisesRegex(RuntimeError, "protected pull request Tests run"):
                    publish.verify_live_release("a" * 40, url, Progress(), Path("/temporary/release"), {})
                tests.assert_called_once_with({}, 123)
                command.assert_not_called()

    def test_deploy_verification_rejects_an_unreviewed_squash_parent_or_tree(self):
        url = f"https://github.com/{publish.TARGET}/pull/123"
        for tree, parents in ((publish.EXPECTED_TREE, []),
                              (publish.EXPECTED_TREE, [{"sha": publish.BASE}, {"sha": "b" * 40}]),
                              ("b" * 40, [{"sha": publish.BASE}])):
            commit = {"tree": {"sha": tree}, "parents": parents}
            with (self.subTest(commit=commit),
                  patch.object(publish, "release_tests", return_value=[{"status": "completed", "conclusion": "success"}]),
                  patch.object(publish, "command", return_value=json.dumps(commit)),
                  patch.object(publish.urllib.request, "urlopen") as fetch):
                with self.assertRaisesRegex(RuntimeError, "reviewed tree and squash parent"):
                    publish.verify_live_release("a" * 40, url, Progress(), Path("/temporary/release"), {})
                fetch.assert_not_called()

    def check_fresh_publication(self, parent_line, failure, smoke_blob=publish.EXPECTED_SMOKE_BLOB):
        url = f"https://github.com/{publish.TARGET}/pull/123"
        pr = {"url": url, "state": "OPEN", "baseRefName": "main", "headRefName": publish.BRANCH,
              "headRefOid": publish.EXPECTED, "isDraft": False, "isCrossRepository": False, "autoMergeRequest": None}
        responses = {
            ("gh", "pr", "list"): "[]",
            ("gh", "pr", "create"): url,
            ("gh", "pr", "view"): json.dumps(pr),
            ("git", "rev-parse", publish.BRANCH): publish.EXPECTED,
            ("git", "rev-parse", publish.EXPECTED + "^{tree}"): publish.EXPECTED_TREE,
            ("git", "rev-parse", publish.EXPECTED + ":scripts/production-smoke.mjs"): smoke_blob,
            ("git", "rev-list", "--parents"): parent_line,
        }
        with (patch.object(publish, "command", side_effect=lambda args, **kw: responses.get(tuple(args[:3]), "")) as mock,
              patch.object(publish, "verify_base"),
              patch.object(publish, "release_tests", return_value=[{"status": "completed", "conclusion": "failure"}])):
            with self.assertRaisesRegex(RuntimeError, failure):
                publish.publish({}, Progress(), Path("/temporary/release"))
        return [call.args[0] for call in mock.call_args_list]

    def test_fresh_publication_opens_one_pr_and_stops_if_required_tests_fail(self):
        commands = self.check_fresh_publication(f"{publish.EXPECTED} {publish.BASE}", "Tests concluded failure")
        self.assertEqual(sum(args[:3] == ["gh", "pr", "create"] for args in commands), 1)
        self.assertFalse(any(args[:3] == ["gh", "pr", "merge"] for args in commands))
        branch = f"refs/heads/{publish.BRANCH}"
        self.assertEqual([args[-1] for args in commands if args[0] == "git" and "push" in args], [f"{branch}:{branch}"])

        preflight = next(args for args in commands if args[0] == "docker")
        base_archive = [args for args in commands if args[:2] == ["git", "archive"] and args[-2:] == ["--", "public"]]
        self.assertEqual(len(base_archive), 1)
        self.assertEqual(base_archive[0][-3], publish.BASE)
        self.assertTrue(any("target=/tmp/base-assets.tar,readonly" in arg for arg in preflight))

    def test_unreviewed_source_smoke_blob_stops_before_publication(self):
        commands = self.check_fresh_publication(
            f"{publish.EXPECTED} {publish.BASE}", "smoke script blob verification failed", "d" * 40,
        )
        self.assertFalse(any(args[0] == "docker" or "push" in args or args[:3] == ["gh", "pr", "create"] for args in commands))

    def test_rollback_or_merge_commit_source_never_reaches_preflight_or_push(self):
        for parent_line in (f"{publish.EXPECTED} {'d' * 40}", f"{publish.EXPECTED} {publish.BASE} {'d' * 40}"):
            with self.subTest(parent_line=parent_line):
                commands = self.check_fresh_publication(parent_line, "not the sole parent")
                self.assertFalse(any(args[0] == "docker" or "push" in args or args[:3] == ["gh", "pr", "create"] for args in commands))


class PostMergeRecoveryTests(unittest.TestCase):
    url = f"https://github.com/{publish.TARGET}/pull/{publish.RECOVERY_PR}"
    work = Path("/temporary/release")
    pr = {"url": url, "state": "MERGED", "baseRefName": "main", "headRefName": publish.BRANCH,
          "headRefOid": publish.EXPECTED, "mergeCommit": {"oid": publish.RECOVERY_SHA},
          "isCrossRepository": False, "isDraft": False}
    first_attempt = {"id": publish.RECOVERY_RUN, "name": "Tests", "path": ".github/workflows/test.yml",
           "event": "push", "head_branch": "main", "head_sha": publish.RECOVERY_SHA,
           "head_repository": {"full_name": publish.TARGET},
           "run_attempt": 1, "status": "completed", "conclusion": "failure"}

    def test_run_identity_is_pinned(self):
        for change in ({"id": 0}, {"path": "other.yml"}, {"event": "pull_request"}, {"head_branch": "other"},
                       {"head_sha": publish.EXPECTED}, {"head_repository": None}, {"run_attempt": 3}):
            with (self.subTest(change=change), patch.object(publish, "command", return_value=json.dumps(self.first_attempt | change)),
                  self.assertRaisesRegex(RuntimeError, "did not match the reviewed main commit")):
                publish.read_recovery_run({})

    def test_only_reviewed_browser_shard_and_gate_may_have_failed(self):
        jobs = [{"id": number, "name": f"shard {number} of 4", "status": "completed",
                 "head_sha": publish.RECOVERY_SHA, "conclusion": "success", "steps": []}
                for number in range(1, 5)]
        jobs[2].update(id=publish.RECOVERY_JOB, conclusion="failure",
                       steps=[{"name": "Site test in a browser", "conclusion": "failure"}])
        jobs.append({"id": 5, "name": "test", "status": "completed", "head_sha": publish.RECOVERY_SHA,
                     "conclusion": "failure", "steps": [{"name": "Every shard passed", "conclusion": "failure"}]})
        with patch.object(publish, "command", return_value=json.dumps({"jobs": jobs})):
            publish.verify_recovery_failure({})
        for index, change in ((0, {"conclusion": "failure"}), (2, {"id": 0}), (2, {"steps": []}), (4, {"steps": []})):
            changed = [job | change if position == index else job for position, job in enumerate(jobs)]
            with (self.subTest(index=index, change=change), patch.object(publish, "command", return_value=json.dumps({"jobs": changed})),
                  self.assertRaises(RuntimeError)):
                publish.verify_recovery_failure({})

    def check_recovery(self, runs, rerun_count, *, deployed=None, pr=None, failure=None):
        second = self.first_attempt | {"run_attempt": 2, "conclusion": "success"}
        responses = [json.dumps(self.pr if pr is None else pr), publish.RECOVERY_SHA if deployed is None else deployed, ""]
        progress = Progress()
        with (patch.object(publish, "command", side_effect=responses) as command,
              patch.object(publish, "verify_deployed_release"), patch.object(publish, "verify_live_release") as verify,
              patch.object(publish, "verify_recovery_failure"), patch.object(publish, "read_recovery_run", side_effect=runs or [second]),
              patch.object(publish.time, "sleep")):
            if failure:
                with self.assertRaisesRegex(RuntimeError, failure):
                    publish.recover_post_merge({}, progress, self.work)
                verify.assert_not_called()
            else:
                publish.recover_post_merge({}, progress, self.work)
                verify.assert_called_once_with(publish.RECOVERY_SHA, self.url, progress, self.work, {})
        commands = [call.args[0] for call in command.call_args_list]
        rerun = ["gh", "run", "rerun", str(publish.RECOVERY_RUN), "--repo", publish.TARGET, "--job", str(publish.RECOVERY_JOB)]
        self.assertEqual(commands.count(rerun), rerun_count)
        self.assertFalse(any(args[1:3] in (["pr", "create"], ["pr", "merge"]) or "push" in args for args in commands))

    def test_first_attempt_reruns_exact_job_then_verifies_live(self):
        self.check_recovery([self.first_attempt, self.first_attempt, self.first_attempt | {"run_attempt": 2, "conclusion": "success"}], 1)

    def test_second_attempt_queued_in_progress_or_success_reuses_existing_retry(self):
        second = self.first_attempt | {"run_attempt": 2, "conclusion": "success"}
        for status in ("queued", "in_progress"):
            with self.subTest(status=status):
                self.check_recovery([second | {"status": status, "conclusion": None}, second], 0)
        self.check_recovery([second], 0)
        self.check_recovery([self.first_attempt, second], 0)

    def test_refuses_wrong_release_or_failed_second_attempt(self):
        self.check_recovery(None, 0, pr=self.pr | {"state": "OPEN"}, failure="merged PR")
        self.check_recovery([self.first_attempt], 0, deployed=publish.EXPECTED, failure="Main advanced")
        self.check_recovery([self.first_attempt | {"run_attempt": 2}], 0, failure="attempt 2 concluded failure")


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
