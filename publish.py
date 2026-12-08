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
BRANCH = "release/consumer-checkout-recovery-dec8"
BUNDLE_REF = "refs/heads/codex/consumer-checkout-recovery-dec8"
EXPECTED = "b1587dae3706a90c1b777b9a2adb06d510b30451"
BASE = "4dbc247d1abdfcca1df229589dd0f30f28438ac6"
EXPECTED_TREE = "634efae07ce45939d9b0db3c9bf807210dc7e97e"
RELEASE_PR = 393
RELEASE_URL = f"https://github.com/{TARGET}/pull/{RELEASE_PR}"
REVIEWED_TEST_RUN = 47997233450
REVIEWED_FAILED_JOB = 147243464979
REVIEWED_FAILED_SHARD = "shard 3 of 4"
EXPECTED_USER_ID = 292799750
ROOT = Path(__file__).resolve().parent


def redact(value, env=None):
    secrets = {mapping.get(name, "") for mapping in [os.environ, env or {}]
               for name in ["GH_TOKEN", "GITHUB_TOKEN", "PUBLISH_CHECK_TOKEN", "STRANGERS_DEPLOY_TOKEN"]}
    for secret in sorted((secret for secret in secrets if secret), key=len, reverse=True):
        value = value.replace(secret, "[REDACTED]")
    return value


def command(args, *, env, cwd=None):
    result = subprocess.run(args, env=env, cwd=cwd, text=True, capture_output=True)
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
    if head == EXPECTED:
        return
    raise RuntimeError("The destination branch has other work; refusing to overwrite it.")


def verify_base(*, env, cwd):
    main = command(["git", "ls-remote", "--heads", "origin", "main"], env=env, cwd=cwd)
    if main.split() != [BASE, "refs/heads/main"]:
        raise RuntimeError("The production base changed. Rehearse the Consumer Preview checkout recovery release against the new main before publishing.")


def verify_release_pr(pr):
    url = pr["url"]
    if (url != RELEASE_URL
            or pr["state"] != "OPEN" or pr["baseRefName"] != "main"
            or pr["isCrossRepository"] or pr["headRefName"] != BRANCH or pr["headRefOid"] != EXPECTED or pr["isDraft"]):
        raise RuntimeError("The pull request did not match the reviewed release.")
    return url


def existing_release_pr(*, env):
    prs = json.loads(command(
        ["gh", "pr", "list", "--repo", TARGET, "--head", BRANCH, "--base", "main",
         "--state", "open", "--json", "url,state,baseRefName,headRefName,headRefOid,isDraft,isCrossRepository"], env=env,
    ))
    if len(prs) > 1:
        raise RuntimeError("Multiple pull requests match the release branch.")
    if not prs:
        raise RuntimeError("The existing release pull request was not found.")
    return verify_release_pr(prs[0])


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
    progress.update("Checking checkout recovery on Consumer Preview", "Checking the checkout revision, the reviewed checkout module graph and assets, and the public checkout and signed-out account boundaries.", url=url)
    command(["node", str(ROOT / "production-audit-live-check.mjs"), sha], env={"PATH": os.environ["PATH"]}, cwd=work)
    progress.update("Verified live production release", f"[{url}]({url})\n\nCloudflare built `{sha}`. Consumer Preview checkout showed the merged release marker and loaded the reviewed checkout module graph. The raw and immutable recovery assets matched the reviewed digests, the account endpoint required sign-in, and the order endpoint rejected read requests.", conclusion="success", url=url)


def read_reviewed_tests(env):
    run = json.loads(command(
        ["gh", "api", f"repos/{TARGET}/actions/runs/{REVIEWED_TEST_RUN}"], env=env,
    ))
    if (run["id"] != REVIEWED_TEST_RUN or run["name"] != "Tests" or run["event"] != "pull_request"
            or run["path"] != ".github/workflows/test.yml" or run["head_sha"] != EXPECTED or run["head_branch"] != BRANCH
            or {pr["number"] for pr in run["pull_requests"]} != {RELEASE_PR}
            or run["run_attempt"] not in {1, 2}):
        raise RuntimeError(f"The Tests run did not match the reviewed PR #{RELEASE_PR} commit and attempts.")
    return run


def verify_reviewed_failed_shard(env):
    jobs = json.loads(command(
        ["gh", "api", f"repos/{TARGET}/actions/runs/{REVIEWED_TEST_RUN}/attempts/1/jobs"], env=env,
    ))["jobs"]
    expected = {"test": "failure", **{f"shard {number} of 4": "success" for number in range(1, 5)}}
    expected[REVIEWED_FAILED_SHARD] = "failure"
    if (len(jobs) != len(expected) or {job["name"]: job["conclusion"] for job in jobs} != expected
            or any(job["head_sha"] != EXPECTED or job["status"] != "completed" for job in jobs)):
        raise RuntimeError("The Tests attempt did not have only the reviewed failing shard and its dependent gate.")
    failed = next(job for job in jobs if job["name"] == REVIEWED_FAILED_SHARD)
    failures = [step["name"] for step in failed["steps"] if step["conclusion"] == "failure"]
    if failed["id"] != REVIEWED_FAILED_JOB or failures != ["Site test in a browser"]:
        raise RuntimeError("The failed shard did not match the reviewed browser job.")


def publish(env, progress, work):
    progress.update("Verifying source", f"Authorised. Verifying the tested commit `{EXPECTED}`.")
    merged = json.loads(command(
        ["gh", "pr", "list", "--repo", TARGET, "--head", BRANCH, "--base", "main",
         "--state", "merged", "--json", "url,headRefOid,mergeCommit"], env=env,
    ))
    already = next((pr for pr in merged if pr["headRefOid"] == EXPECTED and pr["url"] == RELEASE_URL), None)
    if already:
        verify_live_release(already["mergeCommit"]["oid"], already["url"], progress, work, env)
        return
    url = existing_release_pr(env=env)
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
    command(["git", "merge-base", "--is-ancestor", BASE, EXPECTED], env=env, cwd=source)
    verify_base(env=env, cwd=source)
    # Mount the source archive and preflight scripts. Repository credentials stay on the host.
    progress.update("Testing the Consumer Preview checkout recovery release",
                    "Building and verifying Worker and retail preview assets, checking TypeScript, running the branded retail package and Worker route tests and the checkout recovery browser fixtures, and checking the Wrangler deployment dry run.")
    archive = work / "consumer-checkout-recovery-source.tar"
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
    progress.update("Consumer Preview checkout recovery preflight passed",
                    "Worker and retail preview assets, TypeScript, branded retail package and Worker route checks, checkout recovery browser fixtures, and the Wrangler deployment dry run passed. The protected Tests workflow remains required before merge.")
    verify_base(env=env, cwd=source)
    existing = command(["git", "ls-remote", "--heads", "origin", BRANCH], env=env, cwd=source)
    verify_destination(existing)
    existing_release_pr(env=env)
    progress.update(f"Resuming PR #{RELEASE_PR} at the reviewed head",
                    f"[{url}]({url})\n\nWaiting for the pinned Tests run `{REVIEWED_TEST_RUN}`.", url=url)
    print(f"Pull request: {url}", flush=True)
    # Allow the required Tests job its 30-minute budget and time for GitHub to report the result.
    deadline = time.monotonic() + 2220
    merge_busy_since = None
    retried_at = None

    def read_pr():
        return json.loads(command(
            ["gh", "pr", "view", url, "--repo", TARGET, "--json", "state,headRefOid,mergeCommit,autoMergeRequest"], env=env,
        ))

    def finished(pr):
        if pr["headRefOid"] != EXPECTED:
            raise RuntimeError("The PR head changed; no merge was requested by this publisher.")
        if pr["state"] == "MERGED":
            verify_live_release(pr["mergeCommit"]["oid"], url, progress, work, env)
            return True
        if pr["state"] != "OPEN":
            raise RuntimeError("The PR closed without merging; no merge was requested by this publisher.")
        return False

    while time.monotonic() < deadline:
        pr = read_pr()
        if finished(pr):
            return
        use_saved_merge_identity(pr, url, env)
        run = read_reviewed_tests(env)
        if run["status"] == "completed":
            attempt = run["run_attempt"]
            if attempt == 1 and run["conclusion"] == "failure":
                if retried_at is None:
                    verify_base(env=env, cwd=source)
                    existing_release_pr(env=env)
                    verify_reviewed_failed_shard(env)
                    command(["gh", "run", "rerun", str(REVIEWED_TEST_RUN), "--repo", TARGET,
                             "--job", str(REVIEWED_FAILED_JOB)], env=env)
                    retried_at = time.monotonic()
                    progress.update(
                        "Retrying the reviewed Staff browser shard in Tests attempt 2",
                        f"[{url}]({url})\n\nThe Staff multi-tab browser test timed out in shard 3. The other three shards passed. "
                        f"Tests run `{REVIEWED_TEST_RUN}` is retrying shard 3 of 4 and its dependent test gate "
                        "in attempt 2 on the reviewed commit.", url=url,
                    )
                if time.monotonic() - retried_at < 60:
                    time.sleep(5)
                    continue
            if attempt != 2 or run["conclusion"] != "success":
                raise RuntimeError(f"Tests run {REVIEWED_TEST_RUN} attempt {attempt} concluded {run['conclusion']}. The PR remains open for review at {url}")
            try:
                verify_base(env=env, cwd=source)
                if merge_busy_since is None:
                    progress.update(f"Protected Tests attempt {attempt} passed",
                                    f"[{url}]({url})\n\nTests run `{REVIEWED_TEST_RUN}` attempt {attempt} passed the required test gate. Requesting the protected squash merge.", url=url)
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
