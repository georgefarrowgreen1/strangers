import json
from contextlib import redirect_stdout
from io import StringIO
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
        with self.assertRaisesRegex(RuntimeError, "release branch is missing"):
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
        pr = {"url": publish.RELEASE_URL, "state": "OPEN",
              "baseRefName": "main", "headRefName": publish.BRANCH, "headRefOid": publish.EXPECTED,
              "isDraft": False, "isCrossRepository": False}
        with patch.object(publish, "command", return_value=json.dumps([pr])):
            self.assertEqual(publish.existing_release_pr(env={}), pr["url"])
        with patch.object(publish, "command", return_value="[]"):
            with self.assertRaisesRegex(RuntimeError, "Protected PR #432 is no longer open"):
                publish.existing_release_pr(env={})
        with patch.object(publish, "command", return_value=json.dumps([pr, pr])):
            with self.assertRaisesRegex(RuntimeError, "Multiple pull requests"):
                publish.existing_release_pr(env={})
        for change in ({"url": f"https://github.com/another/repo/pull/432"},
                       {"url": f"https://github.com/{publish.TARGET}/pull/431"}, {"state": "CLOSED"},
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

    def test_only_the_reviewed_failed_shard_attempt_can_be_retried(self):
        failed = {"id": 48897841363, "run_attempt": 1, "status": "completed", "conclusion": "failure"}
        next_attempt = failed | {"run_attempt": 2, "status": "queued", "conclusion": None}
        outcomes = {"shard 1 of 4": "success", "shard 2 of 4": "success", "shard 3 of 4": "failure",
                    "shard 4 of 4": "success", "test": "failure"}
        jobs = [{"name": name, "conclusion": conclusion, "status": "completed",
                 "id": 150380888030 if name == "shard 3 of 4" else index}
                for index, (name, conclusion) in enumerate(outcomes.items())]
        repo = {"full_name": publish.TARGET}
        pr = {"number": 432, "state": "open", "draft": False,
              "head": {"repo": repo, "ref": publish.BRANCH, "sha": publish.EXPECTED},
              "base": {"repo": repo, "ref": "main", "sha": publish.BASE}}
        run_path = f"repos/{publish.TARGET}/actions/runs/48897841363"
        with (patch.object(publish, "release_tests", side_effect=[[failed], [next_attempt]]) as tests,
              patch.object(publish, "command", side_effect=[json.dumps({"jobs": jobs}), json.dumps(pr), ""]) as command):
            self.assertTrue(publish.retry_failed_test_shard({}, Progress(), 432, failed))
        self.assertEqual([call.args for call in tests.call_args_list], [({}, 432), ({}, 432)])
        self.assertEqual([call.args[0] for call in command.call_args_list], [
            ["gh", "api", run_path + "/attempts/1/jobs"],
            ["gh", "api", f"repos/{publish.TARGET}/pulls/432"],
            ["gh", "api", "--method", "POST", run_path + "/rerun-failed-jobs"],
        ])

        for position, fields in ((0, {"conclusion": "failure"}), (2, {"id": 999}), (3, {"status": "in_progress"}),
                                 (4, {"conclusion": "skipped"})):
            with self.subTest(unexpected_job=fields):
                mismatched_jobs = jobs.copy()
                mismatched_jobs[position] = jobs[position] | fields
                with patch.object(publish, "command", return_value=json.dumps({"jobs": mismatched_jobs})) as command:
                    with self.assertRaisesRegex(RuntimeError, "reviewed isolated Rota timeout"):
                        publish.retry_failed_test_shard({}, Progress(), 432, failed)
                    command.assert_called_once()

        for unexpected_pr in (pr | {"state": "closed"}, pr | {"draft": True},
                              pr | {"head": pr["head"] | {"sha": publish.BASE}},
                              pr | {"base": pr["base"] | {"sha": publish.EXPECTED}}):
            with (self.subTest(pr=unexpected_pr),
                  patch.object(publish, "command", side_effect=[json.dumps({"jobs": jobs}), json.dumps(unexpected_pr)]) as command):
                with self.assertRaisesRegex(RuntimeError, "reviewed head and base"):
                    publish.retry_failed_test_shard({}, Progress(), 432, failed)
                self.assertEqual(command.call_count, 2)

        with (patch.object(publish, "release_tests", return_value=[next_attempt]),
              patch.object(publish, "command", side_effect=[json.dumps({"jobs": jobs}), json.dumps(pr)]) as command):
            self.assertFalse(publish.retry_failed_test_shard({}, Progress(), 432, failed))
            self.assertEqual(command.call_count, 2)

        for number, other in ((431, failed), (432, failed | {"id": 999}), (432, next_attempt),
                              (432, failed | {"conclusion": "success"}), (432, failed | {"status": "in_progress"})):
            with (self.subTest(number=number, run=other), patch.object(publish, "command") as command):
                self.assertFalse(publish.retry_failed_test_shard({}, Progress(), number, other))
                command.assert_not_called()

    def test_merged_release_requires_the_exact_protected_tests_run(self):
        url = f"https://github.com/{publish.TARGET}/pull/123"
        for runs in ([], [{"status": "in_progress", "conclusion": None}],
                     [{"status": "completed", "conclusion": "failure"}]):
            with (self.subTest(runs=runs), patch.object(publish, "release_tests", return_value=runs) as tests,
                  patch.object(publish, "command") as command):
                with self.assertRaisesRegex(RuntimeError, "protected pull request Tests run"):
                    publish.verify_live_release("a" * 40, url, Progress(), Path("/temporary/release"), {})
                tests.assert_called_once_with({}, 123, merged=True)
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

    def check_retry_publication(self, parent_line, failure, smoke_blob=publish.EXPECTED_SMOKE_BLOB, *, missing_at=None):
        url = publish.RELEASE_URL
        pr = {"url": url, "state": "OPEN", "baseRefName": "main", "headRefName": publish.BRANCH,
              "headRefOid": publish.EXPECTED, "isDraft": False, "isCrossRepository": False, "autoMergeRequest": None}
        responses = {
            ("git", "ls-remote", "--heads"): f"{publish.EXPECTED} {publish.BUNDLE_REF}",
            ("gh", "pr", "view"): json.dumps(pr),
            ("git", "rev-parse", publish.BRANCH): publish.EXPECTED,
            ("git", "rev-parse", publish.EXPECTED + "^{tree}"): publish.EXPECTED_TREE,
            ("git", "rev-parse", publish.EXPECTED + ":scripts/production-smoke.mjs"): smoke_blob,
            ("git", "rev-list", "--parents"): parent_line,
        }
        open_checks = iter(("before", "after"))

        def respond(args, **_kwargs):
            if args[:3] == ["gh", "pr", "list"]:
                if "merged" in args or next(open_checks) == missing_at:
                    return "[]"
                return json.dumps([pr])
            return responses.get(tuple(args[:3]), "")

        with (patch.object(publish, "command", side_effect=respond) as mock,
              patch.object(publish, "verify_base"),
              patch.object(publish, "release_tests", return_value=[{"status": "completed", "conclusion": "failure"}])):
            with self.assertRaisesRegex(RuntimeError, failure):
                publish.publish({}, Progress(), Path("/temporary/release"))
        return [call.args[0] for call in mock.call_args_list]

    def test_retry_publication_keeps_preflight_and_stops_if_required_tests_fail(self):
        commands = self.check_retry_publication(f"{publish.EXPECTED} {publish.BASE}", "Tests concluded failure")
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
                commands = self.check_retry_publication(
                    f"{publish.EXPECTED} {publish.BASE}", "Protected PR #432 is no longer open", missing_at=missing_at,
                )
                self.assertEqual(any(args[0] == "docker" for args in commands), missing_at == "after")
                self.assertFalse(any(args[:3] in (["gh", "pr", "create"], ["gh", "pr", "merge"])
                                     or "push" in args or "rerun-failed-jobs" in args[-1] for args in commands))

    def test_unreviewed_source_smoke_blob_stops_before_publication(self):
        commands = self.check_retry_publication(
            f"{publish.EXPECTED} {publish.BASE}", "smoke script blob verification failed", "d" * 40,
        )
        self.assertFalse(any(args[0] == "docker" or "push" in args or args[:3] == ["gh", "pr", "create"] for args in commands))

    def test_rollback_or_merge_commit_source_never_reaches_preflight_or_push(self):
        for parent_line in (f"{publish.EXPECTED} {'d' * 40}", f"{publish.EXPECTED} {publish.BASE} {'d' * 40}"):
            with self.subTest(parent_line=parent_line):
                commands = self.check_retry_publication(parent_line, "not the sole parent")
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
