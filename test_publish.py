import json
from pathlib import Path
import shlex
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
        with self.assertRaisesRegex(RuntimeError, "was not found"):
            publish.verify_destination("")
        for head in (publish.PREVIOUS, publish.EXPECTED):
            self.assertEqual(publish.verify_destination(f"{head} refs/heads/{publish.BRANCH}"), head)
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


    def release_pr(self, **changes):
        return {"url": publish.RELEASE_URL, "state": "OPEN", "baseRefName": "main", "headRefName": publish.BRANCH,
                "headRefOid": publish.PREVIOUS, "isDraft": False, "isCrossRepository": False, "autoMergeRequest": None,
                **changes}

    def test_existing_release_pr_must_match_reviewed_id_branch_and_head(self):
        allowed = {publish.PREVIOUS, publish.EXPECTED}
        for head in allowed:
            pr = self.release_pr(headRefOid=head)
            with patch.object(publish, "command", return_value=json.dumps(pr)):
                self.assertEqual(publish.read_release_pr({}, allowed), pr)
        for change in ({"url": f"https://github.com/{publish.TARGET}/pull/398"}, {"state": "CLOSED"},
                       {"baseRefName": "other"}, {"headRefName": "other"},
                       {"headRefOid": publish.BASE}, {"isDraft": True}, {"isCrossRepository": True}):
            with self.subTest(change=change):
                with patch.object(publish, "command", return_value=json.dumps(self.release_pr(**change))):
                    with self.assertRaises(RuntimeError):
                        publish.read_release_pr({}, allowed)

    def test_tests_run_must_belong_to_the_reviewed_source_and_workflow(self):
        reviewed = {"id": 1, "name": "Tests", "event": "pull_request", "path": ".github/workflows/test.yml",
                    "head_sha": publish.EXPECTED, "head_branch": publish.BRANCH,
                    "head_repository": {"full_name": publish.TARGET}, "pull_requests": [{"number": publish.RELEASE_PR}]}
        latest = reviewed | {"id": 2}
        runs = [reviewed, latest, reviewed | {"id": 3, "head_sha": publish.PREVIOUS},
                reviewed | {"id": 4, "path": "other.yml"}, reviewed | {"id": 5, "event": "push"},
                reviewed | {"id": 6, "head_branch": "other"}, reviewed | {"id": 7, "head_repository": None},
                reviewed | {"id": 8, "head_repository": {"full_name": "other/StrangersRepo"}},
                reviewed | {"id": 9, "pull_requests": [{"number": publish.RELEASE_PR + 1}]},
                reviewed | {"id": 10, "pull_requests": []}]
        with patch.object(publish, "command", return_value=json.dumps({"workflow_runs": runs})):
            self.assertEqual(publish.release_tests({}), [latest, reviewed])

    def check_existing_publication(self, *, starting_head, failure, revised_parents=None, previous_parents=None):
        head = starting_head
        branch = f"refs/heads/{publish.BRANCH}"

        def read(args, **kwargs):
            nonlocal head
            if args[:3] == ["gh", "pr", "view"]:
                return json.dumps(self.release_pr(headRefOid=head))
            if args[:3] == ["git", "ls-remote", "--heads"]:
                return f"{head} {branch}"
            if args[0] == "git" and "push" in args:
                head = publish.EXPECTED
            if args[:2] == ["git", "rev-parse"]:
                return publish.EXPECTED if args[2] == publish.BRANCH else publish.EXPECTED_TREE
            if args[:3] == ["git", "rev-list", "--parents"]:
                if args[-1] == publish.PREVIOUS:
                    return previous_parents or f"{publish.PREVIOUS} {publish.BASE}"
                return revised_parents or f"{publish.EXPECTED} {publish.PREVIOUS}"
            return ""

        with (patch.object(publish, "command", side_effect=read) as mock,
              patch.object(publish, "verify_base"),
              patch.object(publish, "release_tests", return_value=[{"status": "completed", "conclusion": "failure"}])):
            with self.assertRaisesRegex(RuntimeError, failure):
                publish.publish({}, Progress(), Path("/temporary/release"))
        commands = [call.args[0] for call in mock.call_args_list]
        self.assertFalse(any(args[:3] in (["gh", "pr", "create"], ["gh", "pr", "merge"], ["gh", "run", "rerun"])
                             or any("/rerun" in arg for arg in args) for args in commands))
        return commands

    def test_existing_publication_pushes_exact_branch_once_and_stops_if_tests_fail(self):
        commands = self.check_existing_publication(starting_head=publish.PREVIOUS, failure="Tests concluded failure")
        branch = f"refs/heads/{publish.BRANCH}"
        self.assertEqual([args[-1] for args in commands if args[0] == "git" and "push" in args], [f"{branch}:{branch}"])
        preflight = next(args for args in commands if args[0] == "docker")
        base_archive = [args for args in commands if args[:2] == ["git", "archive"] and args[-2:] == ["--", "public"]]
        self.assertEqual(len(base_archive), 1)
        self.assertEqual(base_archive[0][-3], publish.BASE)
        self.assertTrue(any("target=/tmp/base-assets.tar,readonly" in arg for arg in preflight))

    def test_already_updated_head_skips_push_and_leaves_failed_checks_for_review(self):
        commands = self.check_existing_publication(starting_head=publish.EXPECTED, failure="Tests concluded failure")
        self.assertFalse(any(args[0] == "git" and "push" in args for args in commands))

    def test_preflight_runs_finance_and_editor_suites_without_name_filters(self):
        script = (publish.ROOT / "release-preflight.sh").read_text().replace("\\\n", " ")
        commands = [shlex.split(line) for line in script.splitlines() if line.startswith("node ")]
        specs = ("test/quickbooks-export-api.test.mjs", "test/auto-invoicing.test.mjs",
                 "test/consumer-editor-responsivelayout.e2e.test.mjs", "test/consumer-editor-seo.e2e.test.mjs")
        for spec in specs:
            with self.subTest(spec=spec):
                invocations = [args for args in commands if spec in args]
                self.assertEqual(len(invocations), 1)
                self.assertIn("--test", invocations[0])
                self.assertFalse(any(arg.startswith("--test-name-pattern") for arg in invocations[0]))

    def test_wrong_parent_in_either_commit_stops_before_preflight_or_push(self):
        for changes, failure in (({"revised_parents": f"{publish.EXPECTED} {publish.BASE}"}, "not the sole parent"),
                                 ({"revised_parents": f"{publish.EXPECTED} {publish.PREVIOUS} {publish.BASE}"}, "not the sole parent"),
                                 ({"previous_parents": f"{publish.PREVIOUS} {'d' * 40}"}, "reviewed production parent")):
            with self.subTest(changes=changes):
                commands = self.check_existing_publication(starting_head=publish.PREVIOUS, failure=failure, **changes)
                self.assertFalse(any(args[0] == "docker" or "push" in args for args in commands))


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
