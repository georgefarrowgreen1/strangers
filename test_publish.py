import hashlib
import json
import os
from contextlib import redirect_stdout
from io import BytesIO, StringIO
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import publish


PR_NUMBER = publish.RETRY_PR
PR_URL = publish.RETRY_URL


class Progress:
    def __init__(self):
        self.messages = []

    def update(self, title, summary, **_details):
        self.messages.append((title, summary))


class VerificationRetryTests(unittest.TestCase):
    def test_transient_github_503_is_retried_for_commit_metadata(self):
        args = ["gh", "api", f"repos/{publish.TARGET}/git/commits/{publish.EXPECTED}"]
        with patch.object(publish, "command", side_effect=[RuntimeError("gh: HTTP 503"), '{"ok": true}']) as command, \
                patch.object(publish.time, "sleep") as sleep:
            self.assertEqual(publish.read_github_json(args, env={}), {"ok": True})
            self.assertEqual(command.call_count, 2)
            sleep.assert_called_once_with(3)

    def test_persistent_503_and_non_transient_failure_stop(self):
        args = ["gh", "pr", "view", PR_URL]
        for status, attempts in [(503, 3), (404, 1), (403, 1)]:
            with self.subTest(status=status), \
                    patch.object(publish, "command", side_effect=RuntimeError(f"gh: HTTP {status}")) as command, \
                    patch.object(publish.time, "sleep"):
                with self.assertRaisesRegex(RuntimeError, f"HTTP {status}"):
                    publish.read_github_json(args, env={})
                self.assertEqual(command.call_count, attempts)

    def test_retry_helper_rejects_a_write_before_running_it(self):
        with patch.object(publish, "command") as command:
            for args in [["gh", "pr", "merge", PR_URL], ["gh", "api", "repos/example", "--method", "PATCH"]]:
                with self.assertRaisesRegex(ValueError, "read-only"):
                    publish.read_github_json(args, env={})
            command.assert_not_called()


class PreflightTelemetryTests(unittest.TestCase):
    def test_reports_only_ordered_static_stages_and_heartbeat_before_child_exits(self):
        script = """
import pathlib
import sys
import time
gate = pathlib.Path(sys.argv[1])
def wait_for(name):
    deadline = time.monotonic() + 5
    while not (gate / name).exists():
        if time.monotonic() > deadline:
            raise RuntimeError("host stage update did not arrive")
        time.sleep(.01)
print("example fixture with private-data", flush=True)
print("STRANGERS_PREFLIGHT_STAGE arbitrary-log", flush=True)
print("STRANGERS_PREFLIGHT_STAGE workflow-browser", flush=True)
print("STRANGERS_PREFLIGHT_STAGE source", flush=True)
wait_for("source")
print("STRANGERS_PREFLIGHT_STAGE dependencies", flush=True)
wait_for("dependencies")
print("stage child succeeded", flush=True)
"""
        with TemporaryDirectory() as directory:
            gate = Path(directory)
            events = []

            def update(label, stage_seconds, total_seconds, previous):
                events.append((label, stage_seconds, total_seconds, previous))
                if label == "Preparing source archives" and sum(event[0] == label for event in events) == 2:
                    (gate / "source").touch()
                if label == "Installing application dependencies":
                    (gate / "dependencies").touch()

            progress = type("TestProgress", (), {"preflight": staticmethod(update)})()
            with (patch.object(publish, "PREFLIGHT_POLL_SECONDS", .03),
                  patch.object(publish, "PREFLIGHT_HEARTBEAT_SECONDS", .05)):
                output = publish.command([sys.executable, "-c", script, directory], env={},
                                         preflight_tests=True, preflight_progress=progress)
        self.assertIn("stage child succeeded", output)
        self.assertGreaterEqual(len(events), 3)
        safe = {"Starting the preflight container", "Preparing source archives", "Installing application dependencies"}
        self.assertTrue(all(label in safe and total >= stage >= 0 and isinstance(total, int)
                            for label, stage, total, _ in events))
        self.assertTrue(any(label == "Installing application dependencies" and previous[0] == "Preparing source archives"
                            for label, _, _, previous in events))

    def test_preflight_preserves_rejected_exit_and_redacted_failure_details(self):
        progress = type("TestProgress", (), {"preflight": staticmethod(lambda *_: None)})()
        secret = "synthetic-secret-value"
        script = "import os, sys; print(os.environ['GH_TOKEN'], file=sys.stderr); sys.exit(9)"
        with self.assertRaisesRegex(RuntimeError, r"failed: \[REDACTED\]") as failure:
            publish.command([sys.executable, "-c", script], env={"GH_TOKEN": secret},
                            preflight_tests=True, preflight_progress=progress)
        self.assertNotIn(secret, str(failure.exception))

    def test_diagnostic_check_has_one_bounded_request_and_an_outage_is_nonfatal(self):
        with patch.dict(os.environ, {"GITHUB_REPOSITORY": "example/publisher", "PUBLISH_CHECK_TOKEN": "synthetic-token"}):
            progress = publish.Progress()
        progress.check_id = 42
        with patch.object(progress, "request", side_effect=OSError("transient write error")) as request:
            progress.preflight("Checking QuickBooks exports", 15, 30, ("Checking backup, recovery and reporting", 10))
        request.assert_called_once_with(
            "PATCH", "check-runs/42", {
                "status": "in_progress", "output": {
                    "title": "Preflight · Checking QuickBooks exports",
                    "summary": ("Time in this stage 15s. Total preflight time 30s. "
                                "Previous stage Checking backup, recovery and reporting took 10s."),
                },
            }, timeout=3,
        )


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
        self.assertIsNone(publish.verify_destination(""))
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
        with patch.object(publish, "command", return_value=json.dumps(pr)) as command:
            self.assertEqual(publish.read_release_pr(PR_URL, env={}), pr)
            self.assertEqual(command.call_args.args[0][3], PR_URL)
        self.assertEqual(publish.verify_release_pr(pr), PR_URL)
        with self.assertRaisesRegex(RuntimeError, "did not match the reviewed release"):
            publish.verify_release_pr(pr | {"url": f"https://github.com/{publish.TARGET}/pull/124"}, url=PR_URL)
        for change in ({"url": "https://github.com/another/repo/pull/123"}, {"state": "CLOSED"},
                       {"baseRefName": "other"}, {"headRefName": "other"},
                       {"headRefOid": publish.BASE}, {"isDraft": True}, {"isCrossRepository": True}):
            with self.subTest(change=change):
                with self.assertRaisesRegex(RuntimeError, "did not match the reviewed release"):
                    publish.verify_release_pr(pr | change)

    def test_tests_run_must_belong_to_the_reviewed_source_and_workflow(self):
        reviewed = {"id": 1, "name": "Tests", "event": "pull_request", "path": ".github/workflows/test.yml",
                    "head_sha": publish.EXPECTED, "head_branch": publish.BRANCH, "workflow_id": publish.TEST_WORKFLOW,
                    "head_repository": {"full_name": publish.TARGET}, "pull_requests": []}
        latest = reviewed | {"id": 2, "pull_requests": [{"number": PR_NUMBER}]}
        runs = [reviewed, latest, reviewed | {"id": 3, "head_sha": publish.BASE},
                reviewed | {"id": 4, "path": "other.yml"}, reviewed | {"id": 5, "event": "push"},
                reviewed | {"id": 6, "head_branch": "other"}, reviewed | {"id": 7, "head_repository": None},
                reviewed | {"id": 8, "head_repository": {"full_name": "other/StrangersRepo"}},
                reviewed | {"id": 9, "pull_requests": [{"number": 124}]},
                reviewed | {"id": 10, "workflow_id": 123}]
        with patch.object(publish, "command", return_value=json.dumps({"workflow_runs": runs})):
            self.assertEqual(publish.release_tests({}, PR_NUMBER), [latest])
            self.assertEqual(publish.release_tests({}, PR_NUMBER, merged=True), [latest, reviewed])

    def test_merged_release_requires_the_exact_protected_tests_run(self):
        url = PR_URL
        for runs in ([], [{"id": publish.PROTECTED_RUN + 1, "workflow_id": publish.TEST_WORKFLOW}]):
            with (self.subTest(runs=runs), patch.object(publish, "release_tests", return_value=runs) as tests,
                  patch.object(publish, "command") as command):
                with self.assertRaisesRegex(RuntimeError, "protected pull request Tests run"):
                    publish.verify_live_release("a" * 40, url, Progress(), Path("/temporary/release"), {})
                tests.assert_called_once_with({}, PR_NUMBER, merged=True)
                command.assert_not_called()

    def test_deploy_verification_rejects_an_unreviewed_squash_parent_or_tree(self):
        url = PR_URL
        for tree, parents in ((publish.EXPECTED_TREE, []),
                              (publish.EXPECTED_TREE, [{"sha": publish.BASE}, {"sha": "b" * 40}]),
                              ("b" * 40, [{"sha": publish.BASE}])):
            commit = {"tree": {"sha": tree}, "parents": parents}
            with (self.subTest(commit=commit),
                  patch.object(publish, "reviewed_tests", return_value={"run_attempt": 2, "status": "completed", "conclusion": "success"}),
                  patch.object(publish, "command", return_value=json.dumps(commit)),
                  patch.object(publish.urllib.request, "urlopen") as fetch):
                with self.assertRaisesRegex(RuntimeError, "reviewed tree and squash parent"):
                    publish.verify_live_release("a" * 40, url, Progress(), Path("/temporary/release"), {})
                fetch.assert_not_called()

    def check_publication(self, failure, *, parent_line=None, smoke_blob=None, tree=None, branch="expected",
                          observed_head=None, merged=False, closed=False, checks_pass=False,
                          merge_after=None, public_tree="9" * 40, observed_url=PR_URL):
        remote_head = {"expected": publish.EXPECTED, "changed": publish.BASE, "missing": ""}[branch]
        pr = {"url": observed_url, "state": "MERGED" if merged else "CLOSED" if closed else "OPEN",
              "baseRefName": "main", "headRefName": publish.BRANCH,
              "headRefOid": observed_head or publish.EXPECTED, "isDraft": False,
              "isCrossRepository": False, "autoMergeRequest": None, "mergeCommit": {"oid": "f" * 40}}
        squashed, preflight_done = False, False
        responses = {
            ("git", "rev-parse", publish.BRANCH): publish.EXPECTED,
            ("git", "rev-parse", publish.EXPECTED + "^{tree}"): tree or publish.EXPECTED_TREE,
            ("git", "rev-parse", publish.EXPECTED + ":public"): public_tree,
            ("git", "rev-parse", publish.BASE + ":public"): "9" * 40,
            ("git", "rev-parse", publish.EXPECTED + ":scripts/production-smoke.mjs"): smoke_blob or publish.EXPECTED_SMOKE_BLOB,
            ("git", "ls-remote", "--heads"): f"{remote_head} {publish.BUNDLE_REF}" if remote_head else "",
            ("git", "rev-list", "--parents"): parent_line or f"{publish.EXPECTED} {publish.BASE}",
        }

        def response(args, **kwargs):
            nonlocal squashed, preflight_done
            prefix = tuple(args[:3])
            if args[0] == "docker":
                preflight_done = True
            if prefix == ("gh", "pr", "view"):
                self.assertEqual(args[3], PR_URL)
                if squashed or (preflight_done and merge_after == "preflight"):
                    return json.dumps(pr | {"state": "MERGED"})
                return json.dumps(pr)
            if prefix == ("gh", "pr", "merge"):
                squashed = True
            self.assertFalse(prefix == ("gh", "pr", "create") or args[0] == "git" and "push" in args)
            return responses.get(prefix, "")

        conclusion = "success" if checks_pass else "failure"
        with (patch.object(publish, "command", side_effect=response) as mock,
              patch.object(publish, "verify_base"), patch.object(publish, "verify_retry_pr"),
              patch.object(publish.time, "sleep"), patch.object(publish, "verify_live_release") as live,
              patch.object(publish, "verify_failed_attempt"), patch.object(publish, "retry_failed_jobs") as retry,
              patch.object(publish, "reviewed_tests", return_value={"run_attempt": 2, "status": "completed", "conclusion": conclusion})):
            progress, work = Progress(), Path("/temporary/release")
            if failure is None:
                publish.publish({}, progress, work)
                live.assert_called_once_with("f" * 40, PR_URL, progress, work, {})
            else:
                with self.assertRaisesRegex(RuntimeError, failure):
                    publish.publish({}, progress, work)
                live.assert_not_called()
            if not preflight_done or merge_after == "preflight":
                retry.assert_not_called()
        return [call.args[0] for call in mock.call_args_list]

    def test_protected_retry_preserves_preflight_and_stops_if_tests_fail(self):
        commands = self.check_publication("Tests concluded failure")
        self.assertFalse(any(args[:3] == ["gh", "pr", "merge"] for args in commands))
        preflight = next(args for args in commands if args[0] == "docker")
        base_archive = [args for args in commands if args[:2] == ["git", "archive"] and args[-2:] == ["--", "public"]]
        self.assertEqual(len(base_archive), 1)
        self.assertEqual(base_archive[0][-3], publish.BASE)
        self.assertTrue(any("target=/tmp/base-assets.tar,readonly" in arg for arg in preflight))
        self.assertEqual("REQUIRE_IDENTICAL_ASSETS=1" in preflight, publish.REQUIRE_UNCHANGED_PUBLIC)

    def test_matching_open_pr_does_not_push_or_create_again(self):
        commands = self.check_publication("Tests concluded failure")
        self.assertFalse(any("push" in args or args[:3] == ["gh", "pr", "create"] for args in commands))

    def test_different_pr_cannot_enter_retry_preflight(self):
        commands = self.check_publication("did not match the reviewed release", observed_url=f"{PR_URL}3")
        self.assertFalse(any(args[0] == "docker" for args in commands))

    def test_matching_merge_during_preflight_uses_live_verification_without_push(self):
        commands = self.check_publication(None, merge_after="preflight")
        self.assertTrue(any(args[0] == "docker" for args in commands))
        self.assertFalse(any("push" in args or args[:3] == ["gh", "pr", "merge"] for args in commands))

    def test_reviewed_head_is_required_at_protected_squash(self):
        commands = self.check_publication(None, checks_pass=True)
        merges = [args for args in commands if args[:3] == ["gh", "pr", "merge"]]
        self.assertEqual(merges, [["gh", "pr", "merge", PR_URL, "--repo", publish.TARGET, "--squash",
                                  "--delete-branch", "--match-head-commit", publish.EXPECTED]])

    def test_existing_publication_stops_if_pr_does_not_show_the_reviewed_head(self):
        commands = self.check_publication("did not match the reviewed release", observed_head=publish.BASE)
        self.assertFalse(any(args[0] == "docker" or "push" in args for args in commands))

    def test_closed_pr_stops_before_preflight(self):
        commands = self.check_publication("did not match the reviewed release", closed=True)
        self.assertFalse(any(args[0] == "docker" or "push" in args for args in commands))

    def test_conflicting_branch_stops_before_push_or_pr_creation(self):
        commands = self.check_publication("other work", branch="changed")
        self.assertFalse(any("push" in args or args[:3] == ["gh", "pr", "create"] for args in commands))

    def test_open_pr_with_missing_branch_stops_before_push(self):
        commands = self.check_publication("open pull request branch was not found", branch="missing")
        self.assertFalse(any("push" in args for args in commands))

    def test_merged_publication_only_verifies_live_release(self):
        commands = self.check_publication(None, merged=True)
        self.assertEqual(len(commands), 1)
        self.assertEqual(commands[0][:3], ["gh", "pr", "view"])

    def test_unreviewed_head_merged_stops(self):
        commands = self.check_publication("did not match the reviewed release", merged=True, observed_head=publish.BASE)
        self.assertFalse(any(args[0] == "docker" or "push" in args for args in commands))

    def test_unreviewed_source_smoke_blob_stops_before_publication(self):
        commands = self.check_publication("smoke script blob verification failed", smoke_blob="a" * 40)
        self.assertFalse(any(args[0] == "docker" or "push" in args for args in commands))

    def test_unreviewed_source_tree_stops_before_publication(self):
        commands = self.check_publication("Source tree verification failed", tree="a" * 40)
        self.assertFalse(any(args[0] == "docker" or "push" in args for args in commands))

    def test_changed_public_tree_stops_a_release_reviewed_with_identical_assets(self):
        with patch.object(publish, "REQUIRE_UNCHANGED_PUBLIC", True):
            commands = self.check_publication("requires an unchanged public tree", public_tree="a" * 40)
        self.assertFalse(any(args[0] == "docker" or "push" in args for args in commands))

    def test_asset_changing_releases_can_disable_the_identical_assets_requirement(self):
        with patch.object(publish, "REQUIRE_UNCHANGED_PUBLIC", False):
            commands = self.check_publication("Tests concluded failure", public_tree="a" * 40)
        self.assertTrue(any(args[0] == "docker" for args in commands))

    def test_rollback_or_merge_commit_source_never_reaches_preflight_or_push(self):
        for parent_line in (publish.EXPECTED, f"{publish.EXPECTED} {publish.BASE} {'a' * 40}",
                            f"{publish.EXPECTED} {'b' * 40}"):
            with self.subTest(parent_line=parent_line):
                commands = self.check_publication("sole parent", parent_line=parent_line)
                self.assertFalse(any(args[0] == "docker" or "push" in args for args in commands))


class RetryTests(unittest.TestCase):
    first = {"id": publish.PROTECTED_RUN, "workflow_id": publish.TEST_WORKFLOW, "name": "Tests",
             "path": ".github/workflows/test.yml", "event": "pull_request", "head_branch": publish.BRANCH,
             "head_sha": publish.EXPECTED, "repository": {"full_name": publish.TARGET},
             "head_repository": {"full_name": publish.TARGET}, "pull_requests": [{"number": PR_NUMBER}],
             "run_attempt": 1, "status": "completed", "conclusion": "failure"}
    second = first | {"run_attempt": 2, "status": "in_progress", "conclusion": None}
    jobs = [{"name": name, "id": job_id, "status": "completed", "run_id": publish.PROTECTED_RUN,
             "run_attempt": 1, "head_sha": publish.EXPECTED, "conclusion": "failure" if step else "success",
             "steps": [{"name": step, "conclusion": "failure"}] if step else []}
            for name, (job_id, step) in publish.PROTECTED_JOBS.items()]
    pr = {"state": "OPEN", "headRefOid": publish.EXPECTED, "autoMergeRequest": None}

    def test_exact_retry_sends_one_failed_jobs_request(self):
        self.check_retry([self.first, self.first, self.second], posts=1)

    def test_existing_or_concurrent_retry_sends_no_failed_jobs_request(self):
        self.check_retry([self.second, self.second], posts=0)
        self.check_retry([self.first, self.second], posts=0)

    def test_concurrent_retry_after_the_final_read_is_adopted_without_another_write(self):
        with (patch.object(publish, "reviewed_tests", side_effect=[self.first, self.first, self.second]),
              patch.object(publish, "read_github_json", return_value={"jobs": self.jobs}),
              patch.object(publish, "verify_base"), patch.object(publish, "verify_retry_pr"),
              patch.object(publish, "command", side_effect=RuntimeError("HTTP 409")) as command):
            publish.retry_failed_jobs(env={}, progress=Progress(), source=None, pr=self.pr)
            self.assertEqual(command.call_count, 1)

    def test_retry_waits_for_original_attempt_to_finish(self):
        self.check_retry([self.first | {"status": "in_progress", "conclusion": None}], posts=0,
                         failure="not a completed failure")

    def test_retry_stops_if_the_jobs_differ_from_the_review(self):
        for changed in ({"status": "in_progress"}, {"run_attempt": 2}, {"run_id": publish.PROTECTED_RUN + 1},
                        {"head_sha": publish.BASE}, {"id": 1}, {"conclusion": "failure"},
                        {"steps": [{"name": "Unexpected step", "conclusion": "failure"}]}):
            with self.subTest(changed=changed):
                self.check_retry([self.first], posts=0, jobs=[self.jobs[0] | changed, *self.jobs[1:]],
                                 failure="did not match the reviewed isolated Tests failure")
        self.check_retry([self.first], posts=0, jobs=self.jobs[:-1], failure="reviewed isolated Tests failure")

    def test_main_and_pr_validation_must_pass_before_retrying(self):
        for guard in ("verify_base", "verify_retry_pr"):
            with (self.subTest(guard=guard), patch.object(publish, "reviewed_tests", return_value=self.first),
                  patch.object(publish, "read_github_json", return_value={"jobs": self.jobs}),
                  patch.object(publish, "verify_base"), patch.object(publish, "verify_retry_pr"),
                  patch.object(publish, guard, side_effect=RuntimeError("Pinned revision changed")),
                  patch.object(publish, "command") as command):
                with self.assertRaisesRegex(RuntimeError, "Pinned revision changed"):
                    publish.retry_failed_jobs(env={}, progress=Progress(), source=None, pr=self.pr)
                command.assert_not_called()

    def check_retry(self, runs, *, posts, jobs=None, failure=None):
        with (patch.object(publish, "reviewed_tests", side_effect=runs),
              patch.object(publish, "read_github_json", return_value={"jobs": self.jobs if jobs is None else jobs}) as read,
              patch.object(publish, "verify_base"), patch.object(publish, "verify_retry_pr"),
              patch.object(publish, "command") as command):
            kwargs = {"env": {}, "progress": Progress(), "source": None, "pr": self.pr}
            if failure:
                with self.assertRaisesRegex(RuntimeError, failure):
                    publish.retry_failed_jobs(**kwargs)
            else:
                publish.retry_failed_jobs(**kwargs)
            self.assertEqual(command.call_count, posts)
            if posts:
                command.assert_called_once_with(["gh", "api", "--method", "POST",
                                                 publish.PROTECTED_RUN_PATH + "/rerun-failed-jobs"], env={})
                read.assert_called_once_with(["gh", "api", publish.PROTECTED_RUN_PATH + "/attempts/1/jobs?per_page=100"], env={})

    def test_changed_pr_head_or_base_stops_before_the_retry(self):
        pr = {"number": PR_NUMBER, "state": "open", "draft": False,
              "head": {"sha": publish.EXPECTED, "ref": publish.BRANCH, "repo": {"full_name": publish.TARGET}},
              "base": {"sha": publish.BASE, "ref": "main", "repo": {"full_name": publish.TARGET}}}
        with patch.object(publish, "read_github_json", return_value=pr):
            publish.verify_retry_pr({})
        for changed in ({"head": pr["head"] | {"sha": publish.BASE}},
                        {"base": pr["base"] | {"sha": publish.EXPECTED}},
                        {"head": pr["head"] | {"repo": {"full_name": "another/repository"}}},
                        {"number": PR_NUMBER + 1}, {"state": "closed"}, {"draft": True}):
            with self.subTest(changed=changed), patch.object(publish, "read_github_json", return_value=pr | changed):
                with self.assertRaisesRegex(RuntimeError, "reviewed head and base"):
                    publish.verify_retry_pr({})

    def test_review_requires_the_latest_pinned_workflow_and_at_most_one_retry(self):
        with patch.object(publish, "release_tests", return_value=[self.first]):
            with patch.object(publish, "read_github_json", return_value=self.first):
                self.assertEqual(publish.reviewed_tests({}), self.first)
            for changed in ({"run_attempt": 3}, {"workflow_id": 1}, {"id": publish.PROTECTED_RUN + 1},
                            {"pull_requests": [{"number": PR_NUMBER + 1}]}, {"head_sha": publish.BASE},
                            {"repository": {"full_name": "another/repository"}}):
                with self.subTest(changed=changed), patch.object(publish, "read_github_json", return_value=self.first | changed):
                    with self.assertRaisesRegex(RuntimeError, "Tests run did not match|unexpected protected Tests attempt"):
                        publish.reviewed_tests({})
        with patch.object(publish, "release_tests", return_value=[self.first | {"id": publish.PROTECTED_RUN + 1}, self.first]):
            with self.assertRaisesRegex(RuntimeError, "latest protected pull request Tests run"):
                publish.reviewed_tests({})

    def test_live_release_requires_second_attempt_success(self):
        for run in (self.first | {"conclusion": "success"}, self.second, self.second | {"status": "completed", "conclusion": "failure"}):
            with self.subTest(run=run), patch.object(publish, "reviewed_tests", return_value=run):
                with patch.object(publish, "read_github_json") as read:
                    with self.assertRaisesRegex(RuntimeError, "protected pull request Tests run did not report success"):
                        publish.verify_live_release("a" * 40, PR_URL, Progress(), Path("/temporary/release"), {})
                    read.assert_not_called()


class LiveVersionTests(unittest.TestCase):
    sha = "abcdef1234567890" * 2 + "abcdef12"
    label = "Version 2026.12.13.0015 · Build abcdef12"
    commit = {
        "sha": sha,
        "author": {"date": "1990-01-01T00:00:00Z"},
        "committer": {"date": "2026-12-12T23:15:59-01:00"},
        "parents": [{"sha": publish.BASE}],
        "tree": {"sha": publish.EXPECTED_TREE},
    }

    def test_release_label_converts_the_merged_committer_date_to_utc(self):
        self.assertEqual(publish.release_label(self.commit, self.sha), self.label)
        utc = self.commit | {"committer": {"date": "2026-12-13T00:15:59Z"}}
        self.assertEqual(publish.release_label(utc, self.sha), self.label)
        earlier = self.commit | {"committer": {"date": "2027-01-01T01:01:02+02:00"}}
        self.assertEqual(publish.release_label(earlier, self.sha), "Version 2026.12.31.2301 · Build abcdef12")

    def test_release_label_requires_the_merged_commit_and_a_valid_zoned_date(self):
        with self.assertRaisesRegex(RuntimeError, "did not match the merged revision"):
            publish.release_label(self.commit | {"sha": publish.EXPECTED}, self.sha)
        for date in (None, "2026-12-12T23:15:59", "2026-02-30T01:01:02Z",
                     "2026-12-12T23:15:59+01:80", "2026-12-12T23:15:60Z"):
            with self.subTest(date=date), self.assertRaisesRegex(RuntimeError, "no valid committer timestamp"):
                publish.release_label(self.commit | {"committer": {"date": date}}, self.sha)

    def verify_report(self, *, fail_at=None):
        script = b"// exact smoke script"
        smoke_blob = hashlib.sha1(b"blob " + str(len(script)).encode() + b"\x00" + script).hexdigest()

        def execute(args, **kwargs):
            if args[:2] == ["gh", "api"]:
                if args[-1] == f"repos/{publish.TARGET}/git/ref/heads/main":
                    sha = publish.BASE if fail_at == "main" else self.sha
                    return json.dumps({"ref": "refs/heads/main", "object": {"sha": sha}})
                self.assertEqual(args[-1], f"repos/{publish.TARGET}/git/commits/{self.sha}")
                return json.dumps(self.commit)
            if args[1].endswith("production-smoke.mjs"):
                self.assertEqual(kwargs["env"]["GITHUB_SHA"], self.sha)
                if fail_at == "smoke":
                    return "The release is still rolling out"
                return "Production sign-in, retail and wholesale boundaries passed for " + self.sha[:12]
            self.assertEqual(args[2:], [self.sha, "--require-identical-assets"] if publish.REQUIRE_UNCHANGED_PUBLIC else [self.sha])
            if fail_at == "assets":
                raise RuntimeError("An asset did not match the reviewed digest")
            return ""

        with TemporaryDirectory() as directory:
            work = Path(directory)
            summary = work / "summary"
            log = StringIO()
            with (patch.dict(os.environ, GITHUB_STEP_SUMMARY=str(summary)),
                  patch.object(publish, "reviewed_tests", return_value={"run_attempt": 2, "status": "completed", "conclusion": "success"}),
                  patch.object(publish, "command", side_effect=execute),
                  patch.object(publish, "EXPECTED_SMOKE_BLOB", smoke_blob),
                  patch.object(publish.urllib.request, "urlopen", return_value=BytesIO(script)),
                  patch.object(publish.Progress, "request", return_value={"id": 123}) as check,
                  patch.dict(os.environ, GITHUB_REPOSITORY="origin/publisher", GITHUB_SHA="c" * 40, PUBLISH_CHECK_TOKEN="job-token"),
                  redirect_stdout(log)):
                progress = publish.Progress()
                if fail_at:
                    with self.assertRaisesRegex(RuntimeError, "did not confirm|did not match"):
                        publish.verify_live_release(self.sha, PR_URL, progress, work, {})
                    self.assertFalse(summary.exists())
                    self.assertNotIn(self.label, log.getvalue())
                    self.assertTrue(all("conclusion" not in call.args[2] for call in check.call_args_list))
                else:
                    publish.verify_live_release(self.sha, PR_URL, progress, work, {})
                    result = check.call_args.args[2]
                    self.assertEqual(result["conclusion"], "success")
                    self.assertIn(self.label, result["output"]["title"])
                    self.assertIn(self.label, result["output"]["summary"])
                    self.assertIn(PR_URL, result["output"]["summary"])
                    self.assertIn(self.label, summary.read_text())
                    self.assertIn(self.label, log.getvalue())

    def test_live_version_is_reported_after_successful_smoke_and_asset_checks(self):
        self.verify_report()

    def test_live_version_is_not_reported_when_production_checks_fail(self):
        for check in ("main", "smoke", "assets"):
            with self.subTest(check=check):
                self.verify_report(fail_at=check)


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


class PublisherEntryPointTests(unittest.TestCase):
    def test_entrypoint_authenticates_and_runs_only_main_tests_recovery(self):
        progress = Progress()
        with (patch.object(publish, "Progress", return_value=progress),
              patch.object(publish, "runner_environment", return_value={}),
              patch.object(publish, "authenticate") as authenticate,
              patch.object(publish, "publish") as release,
              patch.object(publish, "recover_main_tests") as recover):
            publish.main()
        authenticate.assert_called_once_with({}, progress)
        release.assert_not_called()
        recover.assert_called_once()
        self.assertEqual(recover.call_args.args[:2], ({}, progress))


class MainRecoveryTests(unittest.TestCase):
    first = {"id": publish.MAIN_RUN, "workflow_id": publish.TEST_WORKFLOW, "name": "Tests",
             "path": ".github/workflows/test.yml", "event": "push", "head_branch": "main",
             "head_sha": publish.MERGED, "repository": {"full_name": publish.TARGET},
             "head_repository": {"full_name": publish.TARGET}, "pull_requests": [],
             "run_attempt": 1, "status": "completed", "conclusion": "failure"}
    second = first | {"run_attempt": 2, "status": "in_progress", "conclusion": None}
    jobs = [{"name": name, "id": job_id, "status": "completed", "run_id": publish.MAIN_RUN,
             "run_attempt": 1, "head_sha": publish.MERGED, "conclusion": "failure" if step else "success",
             "steps": [{"name": step, "conclusion": "failure"}] if step else []}
            for name, (job_id, step) in publish.MAIN_JOBS.items()]
    pr = {"url": PR_URL, "state": "MERGED", "baseRefName": "main", "headRefName": publish.BRANCH,
          "headRefOid": publish.EXPECTED, "isCrossRepository": False, "isDraft": False,
          "mergeCommit": {"oid": publish.MERGED}}
    main = {"sha": publish.MERGED, "commit": {"tree": {"sha": publish.EXPECTED_TREE}}, "parents": [{"sha": publish.BASE}]}
    successful_protected = {"run_attempt": 2, "status": "completed", "conclusion": "success"}

    def test_only_the_reviewed_main_push_can_be_retried(self):
        with patch.object(publish, "read_github_json", return_value=self.first) as read:
            self.assertEqual(publish.read_reviewed_main_run({}), self.first)
            read.assert_called_once_with(["gh", "api", publish.MAIN_RUN_PATH], env={})
        for changes in ({"id": publish.PROTECTED_RUN}, {"workflow_id": 1}, {"name": "Workers"},
                        {"path": "other.yml"}, {"event": "pull_request"}, {"head_branch": publish.BRANCH},
                        {"head_sha": publish.EXPECTED}, {"pull_requests": [{"number": PR_NUMBER}]},
                        {"repository": {"full_name": "another/repository"}},
                        {"head_repository": {"full_name": "another/repository"}}, {"run_attempt": 3}):
            with self.subTest(changes=changes), patch.object(publish, "read_github_json", return_value=self.first | changes):
                with self.assertRaisesRegex(RuntimeError, "did not match the reviewed workflow|unexpected main Tests attempt"):
                    publish.read_reviewed_main_run({})

    def test_recovery_requires_exact_merged_pr_current_main_tree_and_parent(self):
        changes = [({}, {}, {}), ({"state": "OPEN"}, {}, {}), ({"mergeCommit": {"oid": publish.EXPECTED}}, {}, {}),
                   ({}, {"sha": publish.BASE}, {}), ({}, {"commit": {"tree": {"sha": "a" * 40}}}, {}),
                   ({}, {"parents": [{"sha": publish.EXPECTED}]}, {}), ({}, {}, {"conclusion": "failure"})]
        for pr, main, protected in changes:
            with (self.subTest(pr=pr, main=main, protected=protected),
                  patch.object(publish, "read_release_pr", return_value=self.pr | pr),
                  patch.object(publish, "reviewed_tests", return_value=self.successful_protected | protected),
                  patch.object(publish, "read_github_json", return_value=self.main | main)):
                if pr or main or protected:
                    with self.assertRaisesRegex(RuntimeError, "reviewed release|verified release|Current main|must have passed"):
                        publish.verify_merged_release({})
                else:
                    publish.verify_merged_release({})

    def check_retry(self, runs, *, jobs=None, posts=0, error=None, post_error=None):
        with (patch.object(publish, "read_reviewed_main_run", side_effect=runs), patch.object(publish, "verify_merged_release"),
              patch.object(publish, "read_github_json", return_value={"jobs": self.jobs if jobs is None else jobs}) as read,
              patch.object(publish, "command", side_effect=post_error) as command):
            if error:
                with self.assertRaisesRegex(RuntimeError, error):
                    publish.retry_failed_main_jobs(env={}, progress=Progress())
            else:
                publish.retry_failed_main_jobs(env={}, progress=Progress())
            self.assertEqual(command.call_count, posts)
            if posts:
                command.assert_called_once_with(["gh", "api", "--method", "POST", publish.MAIN_RUN_PATH + "/rerun-failed-jobs"], env={})
                read.assert_called_once_with(["gh", "api", publish.MAIN_RUN_PATH + "/attempts/1/jobs?per_page=100"], env={})

    def test_requests_only_the_reviewed_failed_jobs_once(self):
        self.check_retry([self.first, self.first, self.second], posts=1)
        self.check_retry([self.first, self.first, self.second], posts=1, post_error=RuntimeError("HTTP 409"))
        self.check_retry([self.first, self.second])
        self.check_retry([self.second])

    def test_incomplete_first_attempt_or_different_failure_cannot_retry(self):
        self.check_retry([self.first | {"status": "in_progress", "conclusion": None}], error="not a completed failure")
        for changed in ({"run_id": publish.PROTECTED_RUN}, {"head_sha": publish.EXPECTED}, {"run_attempt": 2},
                        {"status": "in_progress"}, {"id": 1}, {"conclusion": "failure"},
                        {"steps": [{"name": "Typecheck and API tests", "conclusion": "failure"}]}):
            with self.subTest(changed=changed):
                self.check_retry([self.first], jobs=[self.jobs[0] | changed, *self.jobs[1:]], error="reviewed isolated Tests failure")
        self.check_retry([self.first], jobs=self.jobs[:-1], error="reviewed isolated Tests failure")

    def test_main_guard_is_rechecked_before_submitting_a_retry(self):
        with (patch.object(publish, "read_reviewed_main_run", return_value=self.first),
              patch.object(publish, "read_github_json", return_value={"jobs": self.jobs}),
              patch.object(publish, "verify_merged_release", side_effect=RuntimeError("Current main changed")),
              patch.object(publish, "command") as command):
            with self.assertRaisesRegex(RuntimeError, "Current main changed"):
                publish.retry_failed_main_jobs(env={}, progress=Progress())
            command.assert_not_called()

    def test_main_tests_must_pass_on_attempt_two_before_live_recheck(self):
        for conclusion in ("success", "failure"):
            completion = self.second | {"status": "completed", "conclusion": conclusion}
            with (self.subTest(conclusion=conclusion), patch.object(publish, "verify_merged_release") as verify,
                  patch.object(publish, "retry_failed_main_jobs") as retry, patch.object(publish.time, "sleep"),
                  patch.object(publish, "read_reviewed_main_run", side_effect=[self.second, completion]),
                  patch.object(publish, "verify_live_release") as live):
                progress, work = Progress(), Path("/temporary/recovery")
                if conclusion == "success":
                    publish.recover_main_tests({}, progress, work)
                    live.assert_called_once_with(publish.MERGED, PR_URL, progress, work, {})
                else:
                    with self.assertRaisesRegex(RuntimeError, "main Tests retry concluded failure"):
                        publish.recover_main_tests({}, progress, work)
                    live.assert_not_called()
                verify.assert_called_once_with({})
                retry.assert_called_once_with(env={}, progress=progress)


if __name__ == "__main__":
    unittest.main()
