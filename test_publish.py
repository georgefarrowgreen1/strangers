import json
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch
import publish


PR_URL = publish.RELEASE_URL
TEST_RUN = {"id": publish.RETRY_TEST_RUN, "run_attempt": publish.FAILED_TEST_ATTEMPT,
            "status": "completed", "conclusion": "failure"}
RETRIED_RUN = TEST_RUN | {"run_attempt": publish.FAILED_TEST_ATTEMPT + 1}
SUCCESSFUL_RETRY = RETRIED_RUN | {"conclusion": "success"}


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

    def test_preflight_reports_all_failed_tests_without_dumping_fixture_output(self):
        token = "private-token-that-must-not-leak"
        raw = f"""ℹ tests 12
ℹ pass 10
ℹ fail 2

✖ failing tests:

test at test/admin.e2e.test.mjs:17:1
✖ first fixture (12ms)
  assertion data fixture-details-must-not-leak
test at test/rota.test.mjs:35:1
✖ second fixture {token} (24ms)
  assertion data fixture-details-must-not-leak
"""
        result = subprocess.CompletedProcess([], 1, stdout=raw, stderr="unexpected environment dump")
        output = StringIO()
        with patch.object(publish.subprocess, "run", return_value=result), redirect_stdout(output):
            with self.assertRaisesRegex(RuntimeError, "docker run failed"):
                publish.command(["docker", "run"], env={"GH_TOKEN": token}, preflight_tests=True)
        self.assertEqual(output.getvalue().splitlines(), [
            "Preflight test counts tests=12 pass=10 fail=2",
            "Preflight failed test test/admin.e2e.test.mjs:17:1 first fixture (12ms)",
            "Preflight failed test test/rota.test.mjs:35:1 second fixture [REDACTED] (24ms)",
        ])

    def test_progress_redacts_repository_secret(self):
        with patch.dict(publish.os.environ, {"GITHUB_SHA": "source-sha", "GITHUB_REPOSITORY": "owner/publisher", "PUBLISH_CHECK_TOKEN": "progress-token", "STRANGERS_DEPLOY_TOKEN": "private-deploy-token"}):
            progress = publish.Progress()
            with patch.object(progress, "request", return_value={"id": 42}) as request:
                progress.update("Status", "Denied private-deploy-token")
                self.assertNotIn("private-deploy-token", json.dumps(request.call_args.args[2]))

    def test_destination_branch_cannot_be_overwritten(self):
        with self.assertRaisesRegex(RuntimeError, "release branch was not found"):
            publish.verify_destination("")
        self.assertEqual(publish.verify_destination(f"{publish.EXPECTED} {publish.BUNDLE_REF}"), publish.EXPECTED)
        for head in (publish.BASE, "unrelated"):
            with self.subTest(head=head), self.assertRaisesRegex(RuntimeError, "other work"):
                publish.verify_destination(f"{head} {publish.BUNDLE_REF}")
        with self.assertRaisesRegex(RuntimeError, "response was unexpected"):
            publish.verify_destination(f"{publish.EXPECTED} refs/heads/other")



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
        pr = {"url": PR_URL, "state": "OPEN",
              "baseRefName": "main", "headRefName": publish.BRANCH, "headRefOid": publish.EXPECTED,
              "isDraft": False, "isCrossRepository": False}
        with patch.object(publish, "command", return_value=json.dumps([pr])):
            self.assertEqual(publish.existing_release_pr(env={}), pr)
        with patch.object(publish, "command", return_value="[]"):
            with self.assertRaisesRegex(RuntimeError, "is no longer open"):
                publish.existing_release_pr(env={})
        with patch.object(publish, "command", return_value=json.dumps([pr, pr])):
            with self.assertRaisesRegex(RuntimeError, "Multiple pull requests"):
                publish.existing_release_pr(env={})
        with patch.object(publish, "command", return_value=json.dumps(pr)) as command:
            self.assertEqual(publish.read_release_pr(PR_URL, env={}), pr)
            self.assertEqual(command.call_args.args[0][3], PR_URL)
        for change in ({"url": f"https://github.com/{publish.TARGET}/pull/124"},
                       {"url": "https://github.com/another/repo/pull/123"}, {"state": "CLOSED"},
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
            self.assertEqual(publish.release_tests({}, 123), [latest])
            self.assertEqual(publish.release_tests({}, 123, merged=True), [latest, reviewed])

    def test_merged_release_requires_the_exact_protected_tests_run(self):
        url = PR_URL
        for runs in ([], [RETRIED_RUN | {"status": "in_progress", "conclusion": None}], [RETRIED_RUN],
                     [SUCCESSFUL_RETRY | {"id": 1}], [SUCCESSFUL_RETRY | {"run_attempt": 3}]):
            with (self.subTest(runs=runs), patch.object(publish, "release_tests", return_value=runs) as tests,
                  patch.object(publish, "command") as command):
                with self.assertRaisesRegex(RuntimeError, "protected pull request Tests run"):
                    publish.verify_live_release("a" * 40, url, Progress(), Path("/temporary/release"), {})
                tests.assert_called_once_with({}, publish.RETRY_PR, merged=True)
                command.assert_not_called()

    def test_deploy_verification_rejects_an_unreviewed_squash_parent_or_tree(self):
        url = PR_URL
        for tree, parents in ((publish.EXPECTED_TREE, []),
                              (publish.EXPECTED_TREE, [{"sha": publish.BASE}, {"sha": "b" * 40}]),
                              ("b" * 40, [{"sha": publish.BASE}])):
            commit = {"tree": {"sha": tree}, "parents": parents}
            with (self.subTest(commit=commit),
                  patch.object(publish, "release_tests", return_value=[SUCCESSFUL_RETRY]),
                  patch.object(publish, "command", return_value=json.dumps(commit)),
                  patch.object(publish.urllib.request, "urlopen") as fetch):
                with self.assertRaisesRegex(RuntimeError, "reviewed tree and squash parent"):
                    publish.verify_live_release("a" * 40, url, Progress(), Path("/temporary/release"), {})
                fetch.assert_not_called()

    def test_only_the_reviewed_failed_shard_and_aggregate_can_be_retried(self):
        outcomes = {"shard 1 of 4": "success", "shard 2 of 4": "failure", "shard 3 of 4": "success",
                    "shard 4 of 4": "success", "test": "failure"}
        jobs = [{"name": name, "conclusion": outcome, "status": "completed", "id": job_id,
                 "steps": [{"name": "Earlier check", "conclusion": "success"}]
                 + ([{"name": step, "conclusion": "failure"}] if step else [])}
                for index, (name, outcome) in enumerate(outcomes.items())
                for job_id, step in [publish.FAILED_TEST_JOBS.get(name, (index, None))]]
        repo = {"full_name": publish.TARGET}
        pr = {"number": publish.RETRY_PR, "state": "open", "draft": False,
              "head": {"repo": repo, "ref": publish.BRANCH, "sha": publish.EXPECTED},
              "base": {"repo": repo, "ref": "main", "sha": publish.BASE}}
        run_path = f"repos/{publish.TARGET}/actions/runs/{publish.RETRY_TEST_RUN}"
        jobs_payload, pr_payload = json.dumps({"jobs": jobs}), json.dumps(pr)
        with (patch.object(publish, "release_tests", side_effect=[[TEST_RUN], [RETRIED_RUN]]) as tests,
              patch.object(publish, "command", side_effect=[jobs_payload, pr_payload, ""]) as command):
            self.assertTrue(publish.retry_failed_test_shard({}, Progress(), TEST_RUN))
        self.assertEqual([call.args for call in tests.call_args_list], [({}, publish.RETRY_PR)] * 2)
        self.assertEqual([call.args[0] for call in command.call_args_list], [
            ["gh", "api", f"{run_path}/attempts/{publish.FAILED_TEST_ATTEMPT}/jobs"],
            ["gh", "api", f"repos/{publish.TARGET}/pulls/{publish.RETRY_PR}"],
            ["gh", "api", "--method", "POST", run_path + "/rerun-failed-jobs"],
        ])

        for position, fields in ((0, {"conclusion": "failure"}), (1, {"id": 999}), (4, {"id": 999}),
                                 (1, {"steps": [{"name": "Wrong step", "conclusion": "failure"}]}),
                                 (3, {"status": "in_progress"})):
            with self.subTest(unexpected_job=fields):
                mismatched_jobs = jobs.copy()
                mismatched_jobs[position] = jobs[position] | fields
                with patch.object(publish, "command", return_value=json.dumps({"jobs": mismatched_jobs})) as command:
                    with self.assertRaisesRegex(RuntimeError, "reviewed isolated Diary browser failure"):
                        publish.retry_failed_test_shard({}, Progress(), TEST_RUN)
                    command.assert_called_once()

        for unexpected_pr in (pr | {"number": publish.RETRY_PR + 1}, pr | {"state": "closed"}, pr | {"draft": True},
                              pr | {"head": pr["head"] | {"sha": publish.BASE}},
                              pr | {"base": pr["base"] | {"sha": publish.EXPECTED}}):
            with (self.subTest(pr=unexpected_pr),
                  patch.object(publish, "command", side_effect=[jobs_payload, json.dumps(unexpected_pr)]) as command):
                with self.assertRaisesRegex(RuntimeError, "reviewed head and base"):
                    publish.retry_failed_test_shard({}, Progress(), TEST_RUN)
                self.assertEqual(command.call_count, 2)

        with (patch.object(publish, "release_tests", return_value=[RETRIED_RUN]),
              patch.object(publish, "command", side_effect=[jobs_payload, pr_payload]) as command):
            self.assertFalse(publish.retry_failed_test_shard({}, Progress(), TEST_RUN))
            self.assertEqual(command.call_count, 2)

        for other in (TEST_RUN | {"id": 999}, RETRIED_RUN, SUCCESSFUL_RETRY,
                      TEST_RUN | {"status": "in_progress"}):
            with (self.subTest(run=other), patch.object(publish, "command") as command):
                self.assertFalse(publish.retry_failed_test_shard({}, Progress(), other))
                command.assert_not_called()

    def check_publication(self, failure, *, parent_line=None, smoke_blob=None, tree=None,
                          branch_exists=True, missing_at=None, observed_head=None,
                          merged=False, test_runs=(RETRIED_RUN,), retry=False):
        pr = {"url": PR_URL, "state": "OPEN", "baseRefName": "main", "headRefName": publish.BRANCH,
              "headRefOid": publish.EXPECTED, "isDraft": False, "isCrossRepository": False, "autoMergeRequest": None}
        responses = {
            ("gh", "pr", "view"): json.dumps(pr | {"headRefOid": observed_head or publish.EXPECTED}),
            ("git", "rev-parse", publish.BRANCH): publish.EXPECTED,
            ("git", "rev-parse", publish.EXPECTED + "^{tree}"): tree or publish.EXPECTED_TREE,
            ("git", "rev-parse", publish.EXPECTED + ":scripts/production-smoke.mjs"): smoke_blob or publish.EXPECTED_SMOKE_BLOB,
            ("git", "rev-list", "--parents"): parent_line or f"{publish.EXPECTED} {publish.BASE}",
            ("git", "ls-remote", "--heads"): f"{publish.EXPECTED} {publish.BUNDLE_REF}" if branch_exists else "",
        }
        open_checks = iter(("before", "after"))

        def response(args, **kwargs):
            if args[:3] == ["gh", "pr", "list"]:
                if "merged" in args:
                    return json.dumps([pr | {"state": "MERGED", "mergeCommit": {"oid": "f" * 40}}]) if merged else "[]"
                return "[]" if next(open_checks) == missing_at else json.dumps([pr])
            return responses.get(tuple(args[:3]), "")

        with (patch.object(publish, "command", side_effect=response) as mock,
              patch.object(publish, "verify_base"),
              patch.object(publish, "verify_live_release") as live,
              patch.object(publish, "retry_failed_test_shard", return_value=retry) as retrier,
              patch.object(publish, "release_tests", side_effect=([run] for run in test_runs))):
            progress, work = Progress(), Path("/temporary/release")
            if merged:
                publish.publish({}, progress, work)
                live.assert_called_once_with("f" * 40, PR_URL, progress, work, {})
            else:
                with self.assertRaisesRegex(RuntimeError, failure):
                    publish.publish({}, progress, work)
                live.assert_not_called()
            if retry:
                retrier.assert_called_once_with({}, progress, TEST_RUN)
        return [call.args[0] for call in mock.call_args_list]

    def test_retry_publication_keeps_preflight_and_stops_if_required_tests_fail(self):
        commands = self.check_publication("Tests concluded failure", test_runs=(TEST_RUN, RETRIED_RUN), retry=True)
        self.assertFalse(any(args[:3] in (["gh", "pr", "create"], ["gh", "pr", "merge"]) or "push" in args
                             for args in commands))
        preflight = next(args for args in commands if args[0] == "docker")
        base_archive = [args for args in commands if args[:2] == ["git", "archive"] and args[-2:] == ["--", "public"]]
        self.assertEqual(len(base_archive), 1)
        self.assertEqual(base_archive[0][-3], publish.BASE)
        self.assertTrue(any("target=/tmp/base-assets.tar,readonly" in arg for arg in preflight))

    def test_retry_publication_requires_the_exact_pr_before_and_after_preflight(self):
        for missing_at in ("before", "after"):
            with self.subTest(missing_at=missing_at):
                commands = self.check_publication("is no longer open", missing_at=missing_at)
                self.assertEqual(any(args[0] == "docker" for args in commands), missing_at == "after")
                self.assertFalse(any(args[:3] in (["gh", "pr", "create"], ["gh", "pr", "merge"])
                                     or "push" in args or "rerun-failed-jobs" in args[-1] for args in commands))

    def test_retry_publication_requires_success_from_the_reviewed_attempt(self):
        for run in (TEST_RUN | {"conclusion": "success"}, SUCCESSFUL_RETRY | {"id": 1}):
            with self.subTest(run=run):
                commands = self.check_publication("did not match the reviewed retry", test_runs=(run,))
                self.assertFalse(any(args[:3] == ["gh", "pr", "merge"] for args in commands))

    def test_existing_publication_stops_if_pr_does_not_show_the_reviewed_head(self):
        commands = self.check_publication("did not match the reviewed release", observed_head=publish.BASE)
        self.assertFalse(any(args[:3] == ["gh", "pr", "merge"] for args in commands))

    def test_open_pr_with_missing_branch_stops_before_push(self):
        commands = self.check_publication("branch was not found", branch_exists=False)
        self.assertFalse(any("push" in args or args[:3] == ["gh", "pr", "create"] for args in commands))

    def test_merged_publication_only_verifies_live_release(self):
        commands = self.check_publication(None, merged=True)
        self.assertEqual([args[:3] for args in commands], [["gh", "pr", "list"]])

    def test_unreviewed_source_smoke_blob_stops_before_publication(self):
        commands = self.check_publication("smoke script blob verification failed", smoke_blob="d" * 40)
        self.assertFalse(any(args[0] == "docker" or "push" in args or args[:3] == ["gh", "pr", "create"] for args in commands))

    def test_unreviewed_source_tree_stops_before_publication(self):
        commands = self.check_publication("tree verification failed", tree="d" * 40)
        self.assertFalse(any(args[0] == "docker" or "push" in args for args in commands))

    def test_rollback_or_merge_commit_source_never_reaches_preflight_or_push(self):
        for parent_line in (f"{publish.EXPECTED} {'d' * 40}", f"{publish.EXPECTED} {publish.BASE} {'d' * 40}"):
            with self.subTest(parent_line=parent_line):
                commands = self.check_publication("not the sole parent", parent_line=parent_line)
                self.assertFalse(any(args[0] == "docker" or "push" in args or args[:3] == ["gh", "pr", "create"] for args in commands))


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
