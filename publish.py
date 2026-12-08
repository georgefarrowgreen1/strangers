"""Publish a verified change using an encrypted repository deployment secret."""

import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
import urllib.request
import urllib.error


TARGET = "strangerscoffee/StrangersRepo"
BRANCH = "release/wholesale-buyer-history-dec8"
BUNDLE_REF = "refs/heads/audit/dec8-buyer-history-editor-final-1238"
EXPECTED = "2a0a6f4e69d5a5c0212a37cd065e2c14a074edd0"
BASE = "531f1de5e3d136c9668896d0e637acb06c3bf26d"
EXPECTED_TREE = "62bd59525319d7dd6c4300857be244a5fd5dea6f"
PREVIOUS = "25a165eb6106393f469ccd5b0a71ca07924dc0e3"
RELEASE_PR = 398
RELEASE_URL = f"https://github.com/{TARGET}/pull/{RELEASE_PR}"
PR_FIELDS = "url,state,baseRefName,headRefName,headRefOid,isDraft,isCrossRepository"
ORIGINAL_TITLE = "Refresh reopened Wholesale history and discard expired requests"
ORIGINAL_BODY_DIGEST = "644ab6897f67eeaa0377f2b52a7a8619d078671d14ce92029d499481b2a879dc"
RELEASE_TITLE = "Refresh Wholesale history and stabilize the phone editor"
EXPECTED_USER_ID = 292799750
ROOT = Path(__file__).resolve().parent


def redact(value, env=None):
    secrets = {mapping.get(name, "") for mapping in [os.environ, env or {}]
               for name in ["GH_TOKEN", "GITHUB_TOKEN", "PUBLISH_CHECK_TOKEN", "STRANGERS_DEPLOY_TOKEN"]}
    for secret in sorted((secret for secret in secrets if secret), key=len, reverse=True):
        value = value.replace(secret, "[REDACTED]")
    return value


def command(args, *, env, cwd=None, input_text=None):
    result = subprocess.run(args, env=env, cwd=cwd, input=input_text, text=True, capture_output=True)
    if result.returncode:
        detail = redact(result.stderr + result.stdout, env)[-1600:]
        raise RuntimeError(f"{args[0]} {args[1]} failed: {detail}")
    return result.stdout.strip()


def verify_destination(existing):
    if not existing:
        raise RuntimeError("The existing release branch was not found.")
    parts = existing.split()
    if len(parts) != 2 or parts[1] != f"refs/heads/{BRANCH}":
        raise RuntimeError("The destination branch response was unexpected; refusing to publish.")
    head = parts[0]
    if head not in {PREVIOUS, EXPECTED}:
        raise RuntimeError("The destination branch has other work; refusing to overwrite it.")
    return head


def verify_base(*, env, cwd):
    main = command(["git", "ls-remote", "--heads", "origin", "main"], env=env, cwd=cwd)
    if main.split() != [BASE, "refs/heads/main"]:
        raise RuntimeError("The production base changed. Rehearse the Wholesale order history release against the new main before publishing.")


def verify_release_pr(pr, allowed_heads):
    if (pr["url"] != RELEASE_URL
            or pr["state"] != "OPEN" or pr["baseRefName"] != "main"
            or pr["isCrossRepository"] or pr["headRefName"] != BRANCH
            or pr["headRefOid"] not in allowed_heads or pr["isDraft"]):
        raise RuntimeError("The pull request did not match the reviewed release.")
    return pr["headRefOid"]


def existing_release_pr(*, env, allowed_heads):
    prs = json.loads(command(
        ["gh", "pr", "list", "--repo", TARGET, "--head", BRANCH, "--base", "main",
         "--state", "open", "--json", PR_FIELDS], env=env,
    ))
    if len(prs) > 1:
        raise RuntimeError("Multiple pull requests match the release branch.")
    if not prs:
        raise RuntimeError("The existing release pull request was not found.")
    return verify_release_pr(prs[0], allowed_heads)


def update_release_metadata(env):
    try:
        response = command(["gh", "pr", "view", RELEASE_URL, "--repo", TARGET, "--json", PR_FIELDS + ",title,body"], env=env)
    except RuntimeError:
        print("::warning::Could not read PR metadata; the protected release checks continue.", flush=True)
        return
    pr = json.loads(response)
    verify_release_pr(pr, {EXPECTED})
    edits = {}
    if pr["title"] == ORIGINAL_TITLE:
        edits["title"] = RELEASE_TITLE
    if hashlib.sha256((pr["body"] or "").encode()).hexdigest() == ORIGINAL_BODY_DIGEST:
        edits["body"] = (ROOT / "pull-request.txt").read_bytes().decode("utf-8")
    if edits:
        try:
            command(["gh", "api", "--method", "PATCH", f"repos/{TARGET}/pulls/{RELEASE_PR}", "--input", "-"],
                    env=env, input_text=json.dumps(edits))
        except RuntimeError:
            print("::warning::Could not update PR metadata; the protected release checks continue.", flush=True)


def release_tests(env):
    runs = json.loads(command(
        ["gh", "api", f"repos/{TARGET}/actions/runs?head_sha={EXPECTED}&event=pull_request&per_page=100"], env=env,
    ))["workflow_runs"]
    return sorted((run for run in runs if run["name"] == "Tests"
                   and run["path"] == ".github/workflows/test.yml"
                   and run["event"] == "pull_request" and run["head_sha"] == EXPECTED
                   and run["head_branch"] == BRANCH
                   and (run.get("head_repository") or {}).get("full_name") == TARGET
                   and {pr["number"] for pr in run.get("pull_requests", [])} == {RELEASE_PR}),
                  key=lambda run: run["id"], reverse=True)


class Progress:
    def __init__(self):
        self.repository = os.environ["GITHUB_REPOSITORY"]
        self.token = os.environ["PUBLISH_CHECK_TOKEN"]
        self.check_id = None

    def request(self, method, path, data):
        request = urllib.request.Request(
            f"https://api.github.com/repos/{self.repository}/{path}",
            data=json.dumps(data).encode(),
            headers={
                "Authorization": f"Bearer {self.token}",
                "Accept": "application/vnd.github+json",
                "Content-Type": "application/json",
                "X-GitHub-Api-Version": "2022-11-28",
            },
            method=method,
        )
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.load(response)

    def update(self, title, summary, *, conclusion=None, url=None):
        body = {
            "status": "completed" if conclusion else "in_progress",
            "output": {"title": redact(title), "summary": redact(summary)},
        }
        if conclusion:
            body["conclusion"] = conclusion
        if url:
            body["details_url"] = url
        if self.check_id is None:
            body.update(name="Strangers deployment publisher", head_sha=os.environ["GITHUB_SHA"])
            self.check_id = self.request("POST", "check-runs", body)["id"]
        else:
            for attempt in range(3):
                try:
                    self.request("PATCH", f"check-runs/{self.check_id}", body)
                    break
                except urllib.error.HTTPError as error:
                    if error.code != 404 or attempt == 2:
                        raise
                    time.sleep(attempt + 1)  # A newly created check can briefly be absent on another API replica.
        print(title, flush=True)


def authenticate(env, progress):
    if not env.get("GH_TOKEN"):
        raise RuntimeError("STRANGERS_DEPLOY_TOKEN is missing. Add it as an encrypted Actions repository secret in georgefarrowgreen1/strangers, then rerun this workflow. No device sign-in was started.")
    progress.update("Verifying saved deployment access", "Using STRANGERS_DEPLOY_TOKEN from GitHub Actions secrets. Its value is never displayed or written to the checkout.")
    account = json.loads(command(["gh", "api", "user"], env=env))
    if account.get("id") != EXPECTED_USER_ID:
        raise RuntimeError("The deployment token does not belong to georgefarrowgreen1; no change was published.")
    repository = json.loads(command(["gh", "api", f"repos/{TARGET}"], env=env))
    if not repository.get("permissions", {}).get("push"):
        raise RuntimeError("The deployment token has no write access to StrangersRepo; no change was published.")
    progress.update("Saved deployment access verified", "The expected collaborator account has repository write access. No device sign-in is needed.")


def runner_environment(auth_dir, source):
    env = {key: value for key, value in source.items()
           if key not in {"GH_TOKEN", "GITHUB_TOKEN", "PUBLISH_CHECK_TOKEN", "STRANGERS_DEPLOY_TOKEN"}}
    token = source.get("STRANGERS_DEPLOY_TOKEN", "").strip()
    if token:
        env["GH_TOKEN"] = token
    env.update(GH_CONFIG_DIR=str(auth_dir), GH_BROWSER="/bin/true", GH_PROMPT_DISABLED="1", GIT_TERMINAL_PROMPT="0")
    return env


def use_saved_merge_identity(pr, url, env):
    """Keep the merge under the verified saved identity so production deploy events run."""
    if pr["headRefOid"] != EXPECTED:
        raise RuntimeError("The PR head changed; no merge setting was changed.")
    if pr["state"] == "OPEN" and pr.get("autoMergeRequest"):
        command(["gh", "pr", "merge", url, "--repo", TARGET, "--disable-auto"], env=env)


def verify_live_release(sha, url, progress, work, env):
    if not re.fullmatch(r"[0-9a-f]{40}", sha):
        raise RuntimeError("Unexpected production revision.")
    merged_tree = command(["gh", "api", f"repos/{TARGET}/git/commits/{sha}", "--jq", ".tree.sha"], env=env)
    if merged_tree != EXPECTED_TREE:
        raise RuntimeError("The merged production commit does not match the reviewed source tree.")
    progress.update("Checking the live release", f"Waiting for Cloudflare and checking production routes for `{sha}`.", url=url)
    with urllib.request.urlopen(f"https://raw.githubusercontent.com/{TARGET}/{sha}/scripts/production-smoke.mjs", timeout=30) as response:
        script = response.read(65537)
    blob = b"blob " + str(len(script)).encode() + b"\x00" + script
    if len(script) > 65536 or hashlib.sha1(blob).hexdigest() != "37d9c24c99e9e2b4db5c8c8b5ac9ef1beeca3e5a":
        raise RuntimeError("The repository smoke script changed. Review it before checking this release.")
    path = work / "production-smoke.mjs"
    path.write_bytes(script)
    # Run the existing public-repository smoke check with the workflow's own token.
    check_env = {"PATH": os.environ["PATH"], "GH_TOKEN": progress.token, "GITHUB_REPOSITORY": TARGET, "GITHUB_SHA": sha}
    result = command(["node", str(path)], env=check_env, cwd=work)
    if "Production sign-in, retail and wholesale boundaries passed for " + sha[:12] not in result:
        raise RuntimeError("The production check did not confirm the release on the live routes.")
    progress.update("Checking Wholesale history and the Admin editor on production", "Checking the Wholesale sign-in release marker, the reviewed raw and immutable buyer, shared session and editor assets, and signed-out boundaries.", url=url)
    command(["node", str(ROOT / "production-audit-live-check.mjs"), sha], env={"PATH": os.environ["PATH"]}, cwd=work)
    progress.update("Verified live production release", f"[{url}]({url})\n\nCloudflare built `{sha}`. Wholesale sign-in showed the merged release marker. The raw and immutable buyer, shared session and Admin editor assets matched the reviewed digests. Wholesale orders and the Admin editor API required sign-in.", conclusion="success", url=url)


def verify_already_merged(env, progress, work):
    merged = json.loads(command(
        ["gh", "pr", "list", "--repo", TARGET, "--head", BRANCH, "--base", "main",
         "--state", "merged", "--json", "url,headRefOid,mergeCommit"], env=env,
    ))
    already = next((pr for pr in merged if pr["headRefOid"] == EXPECTED and pr["url"] == RELEASE_URL), None)
    if already is None:
        return False
    verify_live_release(already["mergeCommit"]["oid"], RELEASE_URL, progress, work, env)
    return True


def publish(env, progress, work):
    progress.update("Verifying source", f"Authorised. Verifying the tested commit `{EXPECTED}`.")
    if verify_already_merged(env, progress, work):
        return
    allowed_heads = {PREVIOUS, EXPECTED}
    existing_release_pr(env=env, allowed_heads=allowed_heads)
    source = work / "StrangersRepo"
    command(["git", "clone", "--no-checkout", f"https://github.com/{TARGET}.git", str(source)], env=env)
    bundle = str(ROOT / "wholesale-staff-integration.bundle")
    command(["git", "bundle", "verify", bundle], env=env, cwd=source)
    command(["git", "fetch", bundle, f"{BUNDLE_REF}:refs/heads/{BRANCH}"], env=env, cwd=source)
    actual = command(["git", "rev-parse", BRANCH], env=env, cwd=source)
    if actual != EXPECTED:
        raise RuntimeError("Source commit verification failed; no branch was pushed.")
    tree = command(["git", "rev-parse", EXPECTED + "^{tree}"], env=env, cwd=source)
    if tree != EXPECTED_TREE:
        raise RuntimeError("Source tree verification failed; no branch was pushed.")
    parents = command(["git", "rev-list", "--parents", "-n", "1", EXPECTED], env=env, cwd=source)
    if parents.split() != [EXPECTED, PREVIOUS]:
        raise RuntimeError("The prior release head is not the sole parent of the revised source commit; no branch was pushed.")
    original_parents = command(["git", "rev-list", "--parents", "-n", "1", PREVIOUS], env=env, cwd=source)
    if original_parents.split() != [PREVIOUS, BASE]:
        raise RuntimeError("The original release head did not have the reviewed production parent; no branch was pushed.")
    verify_base(env=env, cwd=source)
    # Mount the source archive and preflight scripts. Repository credentials stay on the host.
    progress.update("Testing Wholesale history and the Admin editor",
                    "Building the Worker assets, verifying the Wholesale and Admin asset versions in a local Worker, running the Wholesale browser, session and Consumer SEO tests, checking TypeScript, and running the Wrangler deployment dry run.")
    archive = work / "wholesale-buyer-history-source.tar"
    command(["git", "archive", "--format=tar", "--output", str(archive), EXPECTED], env=env, cwd=source)
    runner = {key: os.environ[key] for key in ("PATH", "HOME", "TMPDIR") if key in os.environ}
    preflight = ROOT / "release-preflight.sh"
    release_check = ROOT / "production-audit-live-check.mjs"
    command([
        "docker", "run", "--rm", "--init", "--cap-drop=ALL", "--security-opt=no-new-privileges",
        "--shm-size=1g", "--mount", f"type=bind,source={archive},target=/tmp/source.tar,readonly",
        "--mount", f"type=bind,source={preflight},target=/tmp/release-preflight.sh,readonly",
        "--mount", f"type=bind,source={release_check},target=/tmp/production-audit-live-check.mjs,readonly",
        "--env", "CI=1", "--env", f"WORKERS_CI_COMMIT_SHA={EXPECTED}", "mcr.microsoft.com/playwright:v1.63.0-noble",
        "bash", "/tmp/release-preflight.sh",
    ], env=runner)
    progress.update("Wholesale history and Admin editor preflight passed",
                    "The Worker assets, Wholesale browser, session and Consumer SEO tests, access boundaries, TypeScript, and the Wrangler deployment dry run passed. GitHub will now run the protected Tests workflow.")
    try:
        verify_base(env=env, cwd=source)
        existing = command(["git", "ls-remote", "--heads", "origin", BRANCH], env=env, cwd=source)
        head = verify_destination(existing)
        existing_release_pr(env=env, allowed_heads={head})
        if head != EXPECTED:
            command(
                ["git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential",
                 "push", "origin", f"refs/heads/{BRANCH}:refs/heads/{BRANCH}"],
                env=env, cwd=source,
            )
        for attempt in range(6):
            if existing_release_pr(env=env, allowed_heads=allowed_heads) == EXPECTED:
                break
            if attempt == 5:
                raise RuntimeError("The pull request did not report the revised head after updating its branch.")
            time.sleep(2)
        update_release_metadata(env)
    except RuntimeError:
        if verify_already_merged(env, progress, work):
            return
        raise
    url = RELEASE_URL
    progress.update(f"PR #{RELEASE_PR} updated; waiting for Tests", f"[{url}]({url})\n\nWaiting for the protected Tests workflow on the revised head before squash merge.", url=url)
    print(f"Pull request: {url}", flush=True)
    # Allow the required Tests job its 30-minute budget and time for GitHub to report the result.
    deadline = time.monotonic() + 2220
    merge_busy_since = None

    def read_pr():
        return json.loads(command(
            ["gh", "pr", "view", url, "--repo", TARGET, "--json", PR_FIELDS + ",mergeCommit,autoMergeRequest"], env=env,
        ))

    def finished(pr):
        if pr["headRefOid"] != EXPECTED:
            raise RuntimeError("The PR head changed; no merge was requested by this publisher.")
        if pr["state"] == "MERGED":
            verify_live_release(pr["mergeCommit"]["oid"], url, progress, work, env)
            return True
        if pr["state"] != "OPEN":
            raise RuntimeError("The PR closed without merging; no merge was requested by this publisher.")
        verify_release_pr(pr, {EXPECTED})
        return False

    while time.monotonic() < deadline:
        pr = read_pr()
        if finished(pr):
            return
        use_saved_merge_identity(pr, url, env)
        tests = release_tests(env)
        if tests and tests[0]["status"] == "completed":
            if tests[0]["conclusion"] != "success":
                run = tests[0]
                raise RuntimeError(f"Tests concluded {run['conclusion']}; the PR has been left for review: {url}")
            try:
                verify_base(env=env, cwd=source)
                command(
                    ["gh", "pr", "merge", url, "--repo", TARGET, "--squash", "--delete-branch",
                     "--match-head-commit", EXPECTED], env=env,
                )
                merge_busy_since = None
            except RuntimeError as error:
                # The repository's own auto-merge may finish between our state read and merge call.
                # Re-read before reporting a failure; a brief mergeability delay never bypasses rules.
                if finished(read_pr()):
                    return
                detail = str(error).lower()
                if not any(message in detail for message in ["not mergeable", "already been merged"]):
                    raise
                if merge_busy_since is None:
                    merge_busy_since = time.monotonic()
                if time.monotonic() - merge_busy_since >= 60:
                    raise
        time.sleep(10)
    progress.update("PR ready; checks still running", f"[{url}]({url})\n\nThe PR remains open. The target repository's existing auto-merge workflow can squash it after its required checks pass.", conclusion="neutral", url=url)


def main():
    progress = Progress()
    with tempfile.TemporaryDirectory(prefix="wholesale-publisher-") as directory:
        work = Path(directory)
        auth_dir = work / "github-auth"
        auth_dir.mkdir(mode=0o700)
        env = runner_environment(auth_dir, os.environ)
        try:
            authenticate(env, progress)
            publish(env, progress, work)
        except Exception as error:
            progress.update("Publication stopped", str(error), conclusion="failure")
            raise SystemExit(1) from None
        finally:
            shutil.rmtree(auth_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
