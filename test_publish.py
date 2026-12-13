import hashlib
import json
import os
from contextlib import redirect_stdout
from io import BytesIO, StringIO
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import publish


PR_URL = publish.RETRY_URL
PROTECTED_SUCCESS = {"id": publish.PROTECTED_RUN, "workflow_id": publish.TEST_WORKFLOW,
                     "run_attempt": 2, "status": "completed", "conclusion": "success"}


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
        with patch.object(publish, "command", return_value=json.dumps([pr])):
            self.assertEqual(publish.existing_release_pr(env={}), pr)
        with patch.object(publish, "command", return_value="[]"):
            self.assertIsNone(publish.existing_release_pr(env={}))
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
                    publish.verify_release_pr(pr | change, url=PR_URL)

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
        for runs, current in (([], PROTECTED_SUCCESS),
                              ([PROTECTED_SUCCESS | {"id": -1}], PROTECTED_SUCCESS),
                              ([PROTECTED_SUCCESS], PROTECTED_SUCCESS | {"status": "in_progress", "conclusion": None}),
                              ([PROTECTED_SUCCESS], PROTECTED_SUCCESS | {"run_attempt": 1}),
                              ([PROTECTED_SUCCESS], PROTECTED_SUCCESS | {"conclusion": "failure"})):
            with (self.subTest(runs=runs, current=current), patch.object(publish, "release_tests", return_value=runs) as tests,
                  patch.object(publish, "read_reviewed_run", return_value=current),
                  patch.object(publish, "command") as command):
                with self.assertRaisesRegex(RuntimeError, "protected (pull request )?Tests run"):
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
                  patch.object(publish, "release_tests", return_value=[PROTECTED_SUCCESS]),
                  patch.object(publish, "read_reviewed_run", return_value=PROTECTED_SUCCESS),
                  patch.object(publish, "command", return_value=json.dumps(commit)),
                  patch.object(publish.urllib.request, "urlopen") as fetch):
                with self.assertRaisesRegex(RuntimeError, "reviewed tree and squash parent"):
                    publish.verify_live_release("a" * 40, url, Progress(), Path("/temporary/release"), {})
                fetch.assert_not_called()

    def check_publication(self, failure, *, parent_line=None, smoke_blob=None, tree=None,
                          branch_exists=True, open_pr=True, observed_head=None, merged=False,
                          public_tree="9" * 40, tests=None, current=None, merge_after_retry=False):
        pr = {"url": PR_URL, "state": "OPEN", "baseRefName": "main", "headRefName": publish.BRANCH,
              "headRefOid": publish.EXPECTED, "isDraft": False, "isCrossRepository": False, "autoMergeRequest": None}
        responses = {
            ("gh", "pr", "view"): json.dumps(pr | {"headRefOid": observed_head or publish.EXPECTED,
                                                    "state": "OPEN" if open_pr else "CLOSED"}),
            ("git", "rev-parse", publish.BRANCH): publish.EXPECTED,
            ("git", "rev-parse", publish.EXPECTED + "^{tree}"): tree or publish.EXPECTED_TREE,
            ("git", "rev-parse", publish.EXPECTED + ":public"): public_tree,
            ("git", "rev-parse", publish.BASE + ":public"): "9" * 40,
            ("git", "rev-parse", publish.EXPECTED + ":scripts/production-smoke.mjs"): smoke_blob or publish.EXPECTED_SMOKE_BLOB,
            ("git", "rev-list", "--parents"): parent_line or f"{publish.EXPECTED} {publish.BASE}",
            ("git", "ls-remote", "--heads"): f"{publish.EXPECTED} {publish.BUNDLE_REF}" if branch_exists else "",
        }

        merge_requested = False

        def response(args, **kwargs):
            nonlocal merge_requested
            prefix = tuple(args[:3])
            if prefix == ("gh", "pr", "merge"):
                merge_requested = True
                return ""
            if prefix == ("gh", "pr", "view") and merge_requested:
                return json.dumps(pr | {"state": "MERGED", "mergeCommit": {"oid": "f" * 40}})
            if prefix == ("gh", "pr", "list"):
                state = args[args.index("--state") + 1]
                if state == "open" and open_pr:
                    return json.dumps([pr])
                if state == "merged" and merged:
                    return json.dumps([pr | {"state": "MERGED", "mergeCommit": {"oid": "f" * 40}}])
                return "[]"
            return responses.get(prefix, "")

        observed = current or PROTECTED_SUCCESS | {"conclusion": "failure"}
        with (patch.object(publish, "command", side_effect=response) as mock,
              patch.object(publish, "verify_base"),
              patch.object(publish, "verify_retry_pr"),
              patch.object(publish, "retry_failed_jobs") as retry,
              patch.object(publish, "verify_live_release") as live,
              patch.object(publish.time, "sleep"),
              patch.object(publish, "read_reviewed_run", return_value=observed),
              patch.object(publish, "release_tests", return_value=tests if tests is not None else [observed])):
            progress, work = Progress(), Path("/temporary/release")
            if merged or merge_after_retry:
                publish.publish({}, progress, work)
                live.assert_called_once_with("f" * 40, PR_URL, progress, work, {})
                if merge_after_retry:
                    retry.assert_called_once_with(env={}, progress=progress, source=work / "StrangersRepo")
                else:
                    retry.assert_not_called()
            else:
                with self.assertRaisesRegex(RuntimeError, failure):
                    publish.publish({}, progress, work)
                live.assert_not_called()
        return [call.args[0] for call in mock.call_args_list]

    def test_existing_publication_runs_preflight_and_stops_if_required_tests_fail(self):
        commands = self.check_publication("Tests concluded failure")
        self.assertFalse(any("push" in args or args[:3] in [["gh", "pr", "create"], ["gh", "pr", "merge"]]
                             for args in commands))
        preflight = next(args for args in commands if args[0] == "docker")
        base_archive = [args for args in commands if args[:2] == ["git", "archive"] and args[-2:] == ["--", "public"]]
        self.assertEqual(len(base_archive), 1)
        self.assertEqual(base_archive[0][-3], publish.BASE)
        self.assertTrue(any("target=/tmp/base-assets.tar,readonly" in arg for arg in preflight))
        self.assertEqual("REQUIRE_IDENTICAL_ASSETS=1" in preflight, publish.REQUIRE_UNCHANGED_PUBLIC)

    def test_closed_pr_cannot_be_recreated(self):
        commands = self.check_publication("did not match the reviewed release", open_pr=False)
        self.assertFalse(any(args[0] == "docker" or "push" in args or args[:3] == ["gh", "pr", "create"] for args in commands))

    def test_successful_retry_requests_one_protected_squash_for_the_pinned_head(self):
        commands = self.check_publication(None, current=PROTECTED_SUCCESS, merge_after_retry=True)
        self.assertFalse(any("push" in args or args[:3] == ["gh", "pr", "create"] for args in commands))
        self.assertEqual([args for args in commands if args[:3] == ["gh", "pr", "merge"]], [
            ["gh", "pr", "merge", PR_URL, "--repo", publish.TARGET, "--squash", "--delete-branch",
             "--match-head-commit", publish.EXPECTED],
        ])

    def test_unreviewed_tests_run_or_attempt_prevents_merge(self):
        for settings in ({"tests": [PROTECTED_SUCCESS | {"id": -1}]}, {"current": PROTECTED_SUCCESS | {"run_attempt": 3}}):
            with self.subTest(settings=settings):
                commands = self.check_publication("reviewed retry|unexpected protected Tests", **settings)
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

    def test_changed_public_tree_stops_a_release_reviewed_with_identical_assets(self):
        with patch.object(publish, "REQUIRE_UNCHANGED_PUBLIC", True):
            commands = self.check_publication("requires an unchanged public tree", public_tree="8" * 40)
        self.assertFalse(any(args[0] == "docker" or "push" in args for args in commands))

    def test_asset_changing_releases_can_disable_the_identical_assets_requirement(self):
        with patch.object(publish, "REQUIRE_UNCHANGED_PUBLIC", False):
            commands = self.check_publication("Tests concluded failure", public_tree="8" * 40)
        preflight = next(args for args in commands if args[0] == "docker")
        self.assertNotIn("REQUIRE_IDENTICAL_ASSETS=1", preflight)

    def test_rollback_or_merge_commit_source_never_reaches_preflight_or_push(self):
        for parent_line in (f"{publish.EXPECTED} {'d' * 40}", f"{publish.EXPECTED} {publish.BASE} {'d' * 40}"):
            with self.subTest(parent_line=parent_line):
                commands = self.check_publication("not the sole parent", parent_line=parent_line)
                self.assertFalse(any(args[0] == "docker" or "push" in args or args[:3] == ["gh", "pr", "create"] for args in commands))


class RetryTests(unittest.TestCase):
    def retry(self, *, mutation=None, attempt=1, moved=False, simultaneous_retry=False):
        run = {
            "id": publish.PROTECTED_RUN, "workflow_id": publish.TEST_WORKFLOW, "name": "Tests",
            "path": ".github/workflows/test.yml", "event": "pull_request", "head_branch": publish.BRANCH,
            "head_sha": publish.EXPECTED, "repository": {"full_name": publish.TARGET},
            "head_repository": {"full_name": publish.TARGET}, "pull_requests": [{"number": publish.RETRY_PR}],
            "run_attempt": attempt, "status": "completed", "conclusion": "failure",
        }
        jobs = [{"name": f"shard {index} of 4", "status": "completed", "conclusion": "success"}
                for index in (1, 3, 4)]
        jobs.extend({"name": name, "id": job_id, "status": "completed", "conclusion": "failure",
                     "steps": [{"name": step, "conclusion": "failure"}]} for name, (job_id, step)
                    in publish.PROTECTED_FAILURES.items())
        if mutation == "job":
            jobs[-1]["id"] = -1
        if mutation == "step":
            jobs[-1]["steps"][0]["name"] = "Unexpected failure"
        if mutation == "passing shard":
            jobs[0]["status"] = "in_progress"
        if mutation == "sha":
            run["head_sha"] = "c" * 40
        if mutation == "workflow":
            run["workflow_id"] = -1
        if mutation == "pr":
            run["pull_requests"] = [{"number": 17}]
        path = f"repos/{publish.TARGET}/actions/runs/{publish.PROTECTED_RUN}"
        post = ["gh", "api", "--method", "POST", path + "/rerun-failed-jobs"]
        posted = False
        run_reads = 0

        def respond(args, **kwargs):
            nonlocal posted, run_reads
            if args == post:
                self.assertFalse(posted)
                posted = True
                return ""
            if args[-1] == path:
                run_reads += 1
                if posted or (simultaneous_retry and run_reads > 1) or attempt == 2:
                    return json.dumps(run | {"run_attempt": 2, "status": "queued", "conclusion": None})
                return json.dumps(run)
            self.assertEqual(args[-1], path + "/attempts/1/jobs")
            return json.dumps({"jobs": jobs})

        with (patch.object(publish, "command", side_effect=respond) as command,
              patch.object(publish, "verify_base") as base,
              patch.object(publish, "verify_retry_pr", side_effect=RuntimeError("PR moved") if moved else None) as pr,
              patch.object(publish, "release_tests", return_value=[PROTECTED_SUCCESS])):
            args = {"env": {}, "progress": Progress(), "source": Path("/source")}
            if mutation or attempt == 3 or moved:
                with self.assertRaisesRegex(RuntimeError, "did not match|not a completed failure|PR moved"):
                    publish.retry_failed_jobs(**args)
            else:
                publish.retry_failed_jobs(**args)
            self.assertEqual(posted, not (mutation or moved or simultaneous_retry or attempt != 1))
            self.assertEqual(sum(call.args[0] == post for call in command.call_args_list), int(posted))
            if posted:
                base.assert_called_once_with(env={}, cwd=Path("/source"))
                pr.assert_called_once_with({})

    def test_exact_failed_jobs_are_retried_once(self):
        self.retry()

    def test_existing_or_simultaneous_retry_is_not_submitted_again(self):
        self.retry(attempt=2)
        self.retry(simultaneous_retry=True)

    def test_moved_pr_or_new_attempt_is_never_retried(self):
        self.retry(moved=True)
        self.retry(attempt=3)

    def test_jobs_or_identity_outside_the_review_are_never_retried(self):
        for mutation in ("job", "step", "passing shard", "sha", "workflow", "pr"):
            with self.subTest(mutation=mutation):
                self.retry(mutation=mutation)

    def test_retry_pr_must_keep_the_pinned_app_base_and_head_in_the_target_repo(self):
        repo = {"full_name": publish.TARGET}
        pr = {"number": publish.RETRY_PR, "state": "open", "draft": False,
              "head": {"repo": repo, "ref": publish.BRANCH, "sha": publish.EXPECTED},
              "base": {"repo": repo, "ref": "main", "sha": publish.BASE}}
        with patch.object(publish, "command", return_value=json.dumps(pr)):
            publish.verify_retry_pr({})
        for change in ({"number": 17}, {"base": pr["base"] | {"sha": "c" * 40}},
                       {"head": pr["head"] | {"repo": {"full_name": "another/repo"}}}):
            with (self.subTest(change=change), patch.object(publish, "command", return_value=json.dumps(pr | change)),
                  self.assertRaisesRegex(RuntimeError, "no longer matches")):
                publish.verify_retry_pr({})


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
                  patch.object(publish, "release_tests", return_value=[PROTECTED_SUCCESS]),
                  patch.object(publish, "read_reviewed_run", return_value=PROTECTED_SUCCESS),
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
        for check in ("smoke", "assets"):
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


if __name__ == "__main__":
    unittest.main()
