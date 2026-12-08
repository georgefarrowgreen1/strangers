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
        with self.assertRaisesRegex(RuntimeError, "existing release branch was not found"):
            publish.verify_destination("")
        for head in (publish.PREVIOUS, publish.EXPECTED):
            self.assertEqual(publish.verify_destination(f"{head} refs/heads/{publish.BRANCH}"), head)
        with self.assertRaisesRegex(RuntimeError, "other work"):
            publish.verify_destination("unrelated refs/heads/" + publish.BRANCH)
        with self.assertRaisesRegex(RuntimeError, "branch response was unexpected"):
            publish.verify_destination(f"{publish.PREVIOUS} refs/heads/main")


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
                "headRefOid": publish.EXPECTED, "isDraft": False, "isCrossRepository": False,
                "mergeCommit": None, "autoMergeRequest": None} | changes

    def test_existing_release_pr_must_match_the_reviewed_url_branch_and_head(self):
        allowed = {publish.PREVIOUS, publish.EXPECTED}
        for head in allowed:
            pr = self.release_pr(headRefOid=head)
            with patch.object(publish, "command", return_value=json.dumps(pr)) as command:
                self.assertEqual(publish.read_release_pr({}, allowed), pr)
                self.assertEqual(command.call_args.args[0][:4], ["gh", "pr", "view", publish.RELEASE_URL])
        for change in ({"url": f"https://github.com/{publish.TARGET}/pull/123"},
                       {"url": f"https://github.com/another/repo/pull/{publish.RELEASE_PR}"},
                       {"baseRefName": "other"}, {"headRefName": "other"},
                       {"headRefOid": publish.BASE}, {"isDraft": True}, {"isCrossRepository": True}):
            with self.subTest(change=change):
                with self.assertRaisesRegex(RuntimeError, "did not match the reviewed release"):
                    publish.verify_release_pr(self.release_pr(**change), allowed)
        with patch.object(publish, "command", return_value=json.dumps(self.release_pr(state="CLOSED"))):
            with self.assertRaisesRegex(RuntimeError, "closed without merging"):
                publish.read_release_pr({}, allowed)

    def test_tests_run_must_belong_to_the_reviewed_source_and_workflow(self):
        reviewed = {"id": 1, "name": "Tests", "event": "pull_request", "path": ".github/workflows/test.yml",
                    "head_sha": publish.EXPECTED, "head_branch": publish.BRANCH,
                    "head_repository": {"full_name": publish.TARGET}, "pull_requests": []}
        latest = reviewed | {"id": 2, "pull_requests": [{"number": publish.RELEASE_PR}]}
        runs = [reviewed, latest, reviewed | {"id": 3, "head_sha": publish.PREVIOUS},
                reviewed | {"id": 4, "path": "other.yml"}, reviewed | {"id": 5, "event": "push"},
                reviewed | {"id": 6, "head_branch": "other"}, reviewed | {"id": 7, "head_repository": None},
                reviewed | {"id": 8, "head_repository": {"full_name": "other/StrangersRepo"}},
                reviewed | {"id": 9, "pull_requests": [{"number": 124}]}]
        with patch.object(publish, "command", return_value=json.dumps({"workflow_runs": runs})):
            self.assertEqual(publish.release_tests({}), [latest])
            self.assertEqual(publish.release_tests({}, merged=True), [latest, reviewed])

    def test_merged_release_requires_the_exact_protected_tests_run(self):
        url = publish.RELEASE_URL
        for runs in ([], [{"status": "in_progress", "conclusion": None}],
                     [{"status": "completed", "conclusion": "failure"}]):
            with (self.subTest(runs=runs), patch.object(publish, "release_tests", return_value=runs) as tests,
                  patch.object(publish, "command") as command):
                with self.assertRaisesRegex(RuntimeError, "protected pull request Tests run"):
                    publish.verify_live_release("a" * 40, url, Progress(), Path("/temporary/release"), {})
                tests.assert_called_once_with({}, merged=True)
                command.assert_not_called()

    def test_deploy_verification_rejects_an_unreviewed_squash_parent_or_tree(self):
        url = publish.RELEASE_URL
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

    def check_existing_publication(self, failure, *, starting_head=publish.PREVIOUS, remote_head=None,
                                   amend_parents=None, previous_parents=None, lease_lost=False,
                                   smoke_blob=publish.EXPECTED_SMOKE_BLOB):
        head = starting_head
        responses = {
            ("git", "rev-parse", publish.BRANCH): publish.EXPECTED,
            ("git", "rev-parse", publish.EXPECTED + "^{tree}"): publish.EXPECTED_TREE,
            ("git", "rev-parse", publish.EXPECTED + ":scripts/production-smoke.mjs"): smoke_blob,
            ("git", "rev-list", "--parents", "-n", "1", publish.EXPECTED):
                amend_parents or f"{publish.EXPECTED} {publish.PREVIOUS}",
            ("git", "rev-list", "--parents", "-n", "1", publish.PREVIOUS):
                previous_parents or f"{publish.PREVIOUS} {publish.BASE}",
        }

        def respond(args, **kwargs):
            nonlocal head
            if args[:3] == ["gh", "pr", "view"]:
                return json.dumps(self.release_pr(headRefOid=head))
            if args[:2] == ["git", "ls-remote"]:
                return f"{remote_head or head} refs/heads/{publish.BRANCH}"
            if args[0] == "git" and "push" in args:
                if lease_lost:
                    raise RuntimeError("remote lease was lost")
                head = publish.EXPECTED
            return responses.get(tuple(args), responses.get(tuple(args[:3]), ""))

        with (patch.object(publish, "command", side_effect=respond) as mock,
              patch.object(publish, "verify_base"),
              patch.object(publish, "release_tests", return_value=[{"status": "completed", "conclusion": "failure"}])):
            with self.assertRaisesRegex(RuntimeError, failure):
                publish.publish({}, Progress(), Path("/temporary/release"))
        return [call.args[0] for call in mock.call_args_list]

    def test_existing_publication_leases_only_the_reviewed_branch_and_stops_on_failed_tests(self):
        commands = self.check_existing_publication("Tests concluded failure")
        self.assertFalse(any(args[:3] in (["gh", "pr", "create"], ["gh", "pr", "merge"]) for args in commands))
        branch = f"refs/heads/{publish.BRANCH}"
        self.assertEqual([args[-4:] for args in commands if args[0] == "git" and "push" in args],
                         [["push", f"--force-with-lease={branch}:{publish.PREVIOUS}", "origin", f"{branch}:{branch}"]])

        preflight = next(args for args in commands if args[0] == "docker")
        base_archive = [args for args in commands if args[:2] == ["git", "archive"] and args[-2:] == ["--", "public"]]
        self.assertEqual(len(base_archive), 1)
        self.assertEqual(base_archive[0][-3], publish.BASE)
        self.assertTrue(any("target=/tmp/base-assets.tar,readonly" in arg for arg in preflight))

    def test_existing_publication_skips_push_after_amendment(self):
        commands = self.check_existing_publication("Tests concluded failure", starting_head=publish.EXPECTED)
        self.assertFalse(any("push" in args or args[:3] == ["gh", "pr", "create"] for args in commands))

    def test_existing_publication_refuses_branch_and_pr_disagreement(self):
        commands = self.check_existing_publication("did not match the reviewed release", remote_head=publish.EXPECTED)
        self.assertFalse(any("push" in args or args[:3] == ["gh", "pr", "merge"] for args in commands))

    def test_existing_publication_leaves_the_pr_open_after_a_lost_lease(self):
        commands = self.check_existing_publication("remote lease was lost", lease_lost=True)
        self.assertEqual(sum("push" in args for args in commands), 1)
        self.assertFalse(any(args[:3] in (["gh", "pr", "create"], ["gh", "pr", "merge"]) for args in commands))

    def test_existing_merged_amendment_only_verifies_live_production(self):
        sha = "c" * 40
        pr = self.release_pr(state="MERGED", mergeCommit={"oid": sha})
        progress = Progress()
        work = Path("/temporary/release")
        with (patch.object(publish, "command", return_value=json.dumps(pr)) as command,
              patch.object(publish, "verify_live_release") as verify):
            publish.publish({}, progress, work)
        command.assert_called_once()
        verify.assert_called_once_with(sha, publish.RELEASE_URL, progress, work, {})

    def test_unreviewed_source_smoke_blob_stops_before_publication(self):
        commands = self.check_existing_publication("smoke script blob verification failed", smoke_blob="d" * 40)
        self.assertFalse(any(args[0] == "docker" or "push" in args or args[:3] == ["gh", "pr", "create"] for args in commands))

    def test_rollback_or_merge_commit_source_never_reaches_preflight_or_push(self):
        for changed in ({"amend_parents": f"{publish.EXPECTED} {publish.BASE}"},
                        {"amend_parents": f"{publish.EXPECTED} {publish.PREVIOUS} {'d' * 40}"},
                        {"previous_parents": f"{publish.PREVIOUS} {'d' * 40}"}):
            with self.subTest(changed=changed):
                commands = self.check_existing_publication("not the sole parent", **changed)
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
