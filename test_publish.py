import hashlib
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
        branch = f"refs/heads/{publish.BRANCH}"
        self.assertEqual(publish.verify_destination(f"{publish.EXPECTED} {branch}"), publish.EXPECTED)
        with self.assertRaisesRegex(RuntimeError, "was not found"):
            publish.verify_destination("")
        for head in [publish.BASE, publish.PREVIOUS]:
            with self.assertRaisesRegex(RuntimeError, "did not match the reviewed release head"):
                publish.verify_destination(f"{head} {branch}")
        with self.assertRaisesRegex(RuntimeError, "response was unexpected"):
            publish.verify_destination(f"{publish.EXPECTED} refs/heads/main")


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
              "baseRefName": "main", "headRefName": publish.BRANCH, "headRefOid": publish.PREVIOUS,
              "isDraft": False, "isCrossRepository": False}
        with patch.object(publish, "command", return_value=json.dumps([pr])):
            self.assertEqual(publish.existing_release_pr(env={}, allowed_heads={publish.PREVIOUS}), publish.PREVIOUS)
        with patch.object(publish, "command", return_value="[]"):
            with self.assertRaisesRegex(RuntimeError, "was not found"):
                publish.existing_release_pr(env={}, allowed_heads={publish.PREVIOUS})
        with patch.object(publish, "command", return_value=json.dumps([pr, pr])):
            with self.assertRaisesRegex(RuntimeError, "Multiple pull requests"):
                publish.existing_release_pr(env={}, allowed_heads={publish.PREVIOUS})
        for change in ({"url": f"https://github.com/{publish.TARGET}/pull/398"}, {"state": "CLOSED"},
                       {"baseRefName": "other"}, {"headRefName": "other"},
                       {"headRefOid": publish.BASE}, {"isDraft": True}, {"isCrossRepository": True}):
            with self.subTest(change=change):
                with self.assertRaisesRegex(RuntimeError, "did not match the reviewed release"):
                    publish.verify_release_pr(pr | change, {publish.PREVIOUS})

    def test_tests_run_must_belong_to_the_reviewed_source_and_workflow(self):
        reviewed = {"id": publish.REVIEWED_TEST_RUN, "name": "Tests", "event": "pull_request",
                    "path": ".github/workflows/test.yml", "head_sha": publish.EXPECTED, "head_branch": publish.BRANCH,
                    "head_repository": {"full_name": publish.TARGET}, "pull_requests": [{"number": publish.RELEASE_PR}]}
        with patch.object(publish, "command", return_value=json.dumps(reviewed)) as call:
            self.assertEqual(publish.release_tests({}), reviewed)
        self.assertEqual(call.call_args.args[0], [
            "gh", "api", f"repos/{publish.TARGET}/actions/runs/{publish.REVIEWED_TEST_RUN}",
        ])
        for change in [
            {"id": publish.REVIEWED_TEST_RUN + 1}, {"head_sha": publish.PREVIOUS}, {"path": "other.yml"},
            {"event": "push"}, {"head_branch": "other"}, {"head_repository": None},
            {"head_repository": {"full_name": "other/StrangersRepo"}},
            {"pull_requests": [{"number": publish.RELEASE_PR + 1}]}, {"pull_requests": []},
        ]:
            with (self.subTest(change=change),
                  patch.object(publish, "command", return_value=json.dumps(reviewed | change))):
                with self.assertRaisesRegex(RuntimeError, "Tests run did not match"):
                    publish.release_tests({})

    def test_resume_without_pushing_or_dispatching_and_verify_merge_once(self):
        self.check_resume(conclusion="success")

    def test_pr_head_mismatch_after_preflight_stops_before_metadata_update(self):
        self.check_resume(drift=True)

    def test_metadata_failure_still_checks_the_existing_tests_run(self):
        self.check_resume(metadata_failure=True)

    def test_preflight_race_verifies_the_existing_merge_without_merging_again(self):
        self.check_resume(merged_during_preflight=True)

    def check_resume(self, *, conclusion="failure", drift=False, metadata_failure=False, merged_during_preflight=False):
        revision = "b" * 40
        branch = f"refs/heads/{publish.BRANCH}"
        pr = {"url": publish.RELEASE_URL, "state": "OPEN", "baseRefName": "main", "headRefName": publish.BRANCH,
              "headRefOid": publish.EXPECTED, "isDraft": False, "isCrossRepository": False, "autoMergeRequest": None,
              "title": publish.ORIGINAL_TITLE, "body": ""}
        merged = False
        remote_head = publish.EXPECTED

        def remote_command(args, **_kwargs):
            nonlocal remote_head, merged
            if args[:3] == ["gh", "pr", "list"]:
                if "merged" in args:
                    return json.dumps([pr | {"mergeCommit": {"oid": revision}}]) if merged else "[]"
                return "[]" if merged else json.dumps([pr | {"headRefOid": remote_head}])
            if args[:3] == ["gh", "pr", "view"]:
                state = {"state": "MERGED", "mergeCommit": {"oid": revision}} if merged else {}
                return json.dumps(pr | state)
            if args[:3] == ["gh", "pr", "merge"]:
                merged = True
            if args[:4] == ["gh", "api", "--method", "PATCH"] and metadata_failure:
                raise RuntimeError("unavailable")
            if args[:2] == ["docker", "run"]:
                if drift:
                    remote_head = publish.PREVIOUS
                if merged_during_preflight:
                    merged = True
            if args[:3] == ["git", "ls-remote", "--heads"]:
                return "" if merged else f"{publish.EXPECTED} {branch}"
            if args[:3] == ["git", "rev-parse", publish.BRANCH]:
                return publish.EXPECTED
            if args[:3] == ["git", "rev-parse", publish.EXPECTED + "^{tree}"]:
                return publish.EXPECTED_TREE
            return ""

        progress, work, env = Progress(), Path("/temporary/release"), {}
        with (patch.object(publish, "command", side_effect=remote_command) as command,
              patch.object(publish, "verify_base"),
              patch.object(publish, "verify_live_release") as live,
              patch.object(publish, "release_tests", return_value={"status": "completed", "conclusion": conclusion}) as tests,
              patch("builtins.print") as output, patch.object(publish.time, "sleep")):
            if conclusion == "success" or merged_during_preflight:
                publish.publish(env, progress, work)
                live.assert_called_once_with(revision, publish.RELEASE_URL, progress, work, env)
            else:
                error = "did not match the reviewed release" if drift else "Tests concluded failure"
                with self.assertRaisesRegex(RuntimeError, error):
                    publish.publish(env, progress, work)
                live.assert_not_called()
            if drift or merged_during_preflight:
                tests.assert_not_called()
            else:
                tests.assert_called_once_with(env)
            if metadata_failure:
                self.assertTrue(any("::warning::Could not update PR metadata" in str(call) for call in output.call_args_list))
        commands = [call.args[0] for call in command.call_args_list]
        self.assertFalse(any(args[:3] in (["gh", "pr", "create"], ["gh", "workflow", "run"],
                                         ["gh", "run", "rerun"]) for args in commands))
        self.assertFalse(any(args[0] == "git" and "push" in args for args in commands))
        self.assertIn(["git", "merge-base", "--is-ancestor", publish.PREVIOUS, publish.EXPECTED], commands)
        merges = [args for args in commands if args[:3] == ["gh", "pr", "merge"]]
        if conclusion == "success":
            self.assertEqual(merges, [
                ["gh", "pr", "merge", publish.RELEASE_URL, "--repo", publish.TARGET, "--squash",
                 "--delete-branch", "--match-head-commit", publish.EXPECTED],
            ])
        else:
            self.assertEqual(merges, [])
        metadata_edits = [args for args in commands if args[:4] == ["gh", "api", "--method", "PATCH"]]
        self.assertEqual(len(metadata_edits), 0 if drift or merged_during_preflight else 1)


class MetadataTests(unittest.TestCase):
    def pr(self, **changes):
        return {
            "url": publish.RELEASE_URL, "state": "OPEN", "baseRefName": "main", "headRefName": publish.BRANCH,
            "headRefOid": publish.EXPECTED, "isDraft": False, "isCrossRepository": False,
            "title": publish.ORIGINAL_TITLE, "body": "Original body\n", **changes,
        }

    def test_updates_only_metadata_that_still_matches_original(self):
        destination = ["gh", "api", "--method", "PATCH", f"repos/{publish.TARGET}/pulls/{publish.RELEASE_PR}", "--input", "-"]
        title = {"title": publish.RELEASE_TITLE}
        body = {"body": (publish.ROOT / "pull-request.txt").read_bytes().decode("utf-8")}
        cases = [
            ({}, title | body),
            ({"body": "Original body\n\nHuman edits"}, title),
            ({"title": "Human title"}, body),
            ({"title": "Human title", "body": "Human body"}, {}),
            ({"title": publish.RELEASE_TITLE, "body": "Revised body"}, {}),
        ]
        digest = hashlib.sha256(b"Original body\n").hexdigest()
        for changes, expected in cases:
            with (self.subTest(changes=changes),
                  patch.object(publish, "ORIGINAL_BODY_DIGEST", digest),
                  patch.object(publish, "command", return_value=json.dumps(self.pr(**changes))) as command):
                publish.update_release_metadata({})
                commands = [call.args[0] for call in command.call_args_list]
                self.assertEqual(commands[0][:4], ["gh", "pr", "view", publish.RELEASE_URL])
                self.assertEqual(commands[1:], [destination] if expected else [])
                if expected:
                    self.assertEqual(json.loads(command.call_args.kwargs["input_text"]), expected)

    def test_metadata_read_failure_warns_without_attempting_a_patch(self):
        with (patch.object(publish, "command", side_effect=RuntimeError("unavailable")) as command,
              patch("builtins.print") as output):
            publish.update_release_metadata({})
        self.assertEqual(command.call_count, 1)
        self.assertIn("::warning::Could not read PR metadata", output.call_args.args[0])

    def test_metadata_requires_the_revised_protected_pr(self):
        for changes in [
            {"headRefOid": publish.PREVIOUS},
            {"url": f"https://github.com/{publish.TARGET}/pull/398"},
            {"baseRefName": "unrelated"},
            {"state": "CLOSED"},
        ]:
            with (self.subTest(changes=changes),
                  patch.object(publish, "command", return_value=json.dumps(self.pr(**changes))) as command):
                with self.assertRaisesRegex(RuntimeError, "did not match the reviewed release"):
                    publish.update_release_metadata({})
                self.assertEqual(command.call_count, 1)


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
