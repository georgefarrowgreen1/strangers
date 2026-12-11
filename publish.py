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
BRANCH = "release/payment-hub-receipt-refinements-dec11"
BUNDLE_REF = f"refs/heads/{BRANCH}"
EXPECTED = "a10ab495207c3469184fba1415ddf9b8b8334536"
BASE = "bdf3bd01a28e4e1f759f8c573a2d3b3e76379e52"
PREVIOUS = "940f102f6105bf7a4566135b399e4b22547cd8f6"
EXPECTED_TREE = "87a42a0d1777206c2dad4966e0fce37375f8f51d"
RELEASE_PR = 430
RETRY_TEST_RUN = 48802879630
RETRY_TEST_SHARD_JOB = 150045352048
MERGED_RETRY_SHA = "2733132958c21a103c07217d0b5fd60780c3c6fa"
MERGED_RETRY_RUN = 48811843563
RELEASE_URL = f"https://github.com/{TARGET}/pull/{RELEASE_PR}"
EXPECTED_SMOKE_BLOB = "d442fcb28e495b9cd5b7d41ae9e1e44d3315da1e"
EXPECTED_USER_ID = 292799750
ROOT = Path(__file__).resolve().parent


def redact(value, env=None):
    secrets = {mapping.get(name, "") for mapping in [os.environ, env or {}]
               for name in ["GH_TOKEN", "GITHUB_TOKEN", "PUBLISH_CHECK_TOKEN", "STRANGERS_DEPLOY_TOKEN"]}
    for secret in sorted((secret for secret in secrets if secret), key=len, reverse=True):
        value = value.replace(secret, "[REDACTED]")
    return value


def report_preflight_tests(output):
    counts = dict(re.findall(r"^ℹ (tests|pass|fail|cancelled|skipped|todo) (\d+)$", output, re.MULTILINE))
    if counts:
        print("Preflight test counts " + " ".join(f"{name}={count}" for name, count in counts.items()), flush=True)
    failures = re.findall(
        r"^test at ((?:test|integrations)/[\w./-]+:\d+:\d+)\n✖ ([^\r\n]+)$", output, re.MULTILINE,
    )
    for location, name in failures:
        print(f"Preflight failed test {location} {name[:240]}", flush=True)


def command(args, *, env, cwd=None, preflight_tests=False):
    result = subprocess.run(args, env=env, cwd=cwd, text=True, capture_output=True)
    if result.returncode:
        if preflight_tests:
            report_preflight_tests(redact(result.stdout, env))
        detail = redact(result.stderr + result.stdout, env)[-1600:]
        raise RuntimeError(f"{args[0]} {args[1]} failed: {detail}")
    return result.stdout.strip()


def verify_destination(existing):
    parts = existing.split()
    if len(parts) != 2 or parts[1] != BUNDLE_REF:
        raise RuntimeError("The existing release branch was not found; refusing to publish.")
    head = parts[0]
    if head not in {PREVIOUS, EXPECTED}:
        raise RuntimeError("The destination branch has other work; refusing to overwrite it.")
    return head


def verify_base(*, env, cwd):
    main = command(["git", "ls-remote", "--heads", "origin", "main"], env=env, cwd=cwd)
    if main.split() != [BASE, "refs/heads/main"]:
        raise RuntimeError("The production base changed. Verify the Payment Hub release against the new main before publishing.")


def verify_release_pr(pr, allowed_heads):
    if (pr["url"] != RELEASE_URL or pr["state"] != "OPEN" or pr["baseRefName"] != "main"
            or pr["isCrossRepository"] or pr["headRefName"] != BRANCH
            or pr["headRefOid"] not in allowed_heads or pr["isDraft"]):
        raise RuntimeError("The pull request did not match the reviewed release.")
    return pr["headRefOid"]


def existing_release_pr(allowed_heads, *, env):
    pr = json.loads(command(
        ["gh", "pr", "view", RELEASE_URL, "--repo", TARGET,
         "--json", "url,state,baseRefName,headRefName,headRefOid,isDraft,isCrossRepository"], env=env,
    ))
    return verify_release_pr(pr, allowed_heads)


def release_tests(env, pr_number, *, merged=False):
    runs = json.loads(command(
        ["gh", "api", f"repos/{TARGET}/actions/runs?head_sha={EXPECTED}&event=pull_request&per_page=100"], env=env,
    ))["workflow_runs"]
    # GitHub can omit pull_requests after the release branch is deleted.
    return sorted((run for run in runs if run["name"] == "Tests"
                   and run["path"] == ".github/workflows/test.yml"
                   and run["event"] == "pull_request" and run["head_sha"] == EXPECTED
                   and run["head_branch"] == BRANCH
                   and (run.get("head_repository") or {}).get("full_name") == TARGET
                   and ({pr["number"] for pr in run.get("pull_requests") or []} == {pr_number}
                        or (merged and not run.get("pull_requests")))),
                  key=lambda run: run["id"], reverse=True)


def retry_failed_test_shard(env, progress):
    runs = release_tests(env, RELEASE_PR)
    if not runs:
        return
    run = runs[0]
    if (run.get("id") != RETRY_TEST_RUN or run.get("run_attempt") != 1
            or run["status"] != "completed" or run["conclusion"] != "failure"):
        return
    run_path = f"repos/{TARGET}/actions/runs/{RETRY_TEST_RUN}"
    jobs = json.loads(command(["gh", "api", run_path + "/attempts/1/jobs"], env=env))["jobs"]
    expected_results = {f"shard {index} of 4": "success" for index in (1, 3, 4)}
    expected_results.update({"shard 2 of 4": "failure", "test": "failure"})
    if (len(jobs) != len(expected_results) or any(job["status"] != "completed" for job in jobs)
            or {job["name"]: job["conclusion"] for job in jobs} != expected_results
            or not any(job["name"] == "shard 2 of 4" and job.get("id") == RETRY_TEST_SHARD_JOB for job in jobs)):
        raise RuntimeError("The protected Tests results do not match the reviewed isolated runner failure.")

    progress.update("Retrying failed protected jobs",
                    "Retrying the isolated SQLite lock on the same reviewed commit. Required Tests still gate merge.",
                    url=RELEASE_URL)
    command(["gh", "api", "--method", "POST", run_path + "/rerun-failed-jobs"], env=env)
    for _ in range(12):
        current = release_tests(env, RELEASE_PR)
        if current and current[0].get("id") == RETRY_TEST_RUN and current[0].get("run_attempt") == 2:
            return
        time.sleep(5)
    raise RuntimeError("GitHub accepted a retry but did not report its protected attempt.")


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


def verify_live_release(sha, url, progress, work, env, *, finalize=True):
    if not re.fullmatch(r"[0-9a-f]{40}", sha):
        raise RuntimeError("Unexpected production revision.")
    if not re.fullmatch(rf"https://github\.com/{re.escape(TARGET)}/pull/[1-9][0-9]*", url):
        raise RuntimeError("Unexpected production pull request URL.")
    runs = release_tests(env, int(url.rsplit("/", 1)[1]), merged=True)
    if not runs or runs[0]["status"] != "completed" or runs[0]["conclusion"] != "success":
        raise RuntimeError("The exact protected pull request Tests run did not report success.")
    commit = json.loads(command(["gh", "api", f"repos/{TARGET}/git/commits/{sha}"], env=env))
    if commit["tree"]["sha"] != EXPECTED_TREE or [parent["sha"] for parent in commit["parents"]] != [BASE]:
        raise RuntimeError("The merged production commit does not match the reviewed tree and squash parent.")
    progress.update("Checking the live release", f"Waiting for Cloudflare and checking production routes for `{sha}`.", url=url)
    with urllib.request.urlopen(f"https://raw.githubusercontent.com/{TARGET}/{sha}/scripts/production-smoke.mjs", timeout=30) as response:
        script = response.read(65537)
    blob = b"blob " + str(len(script)).encode() + b"\x00" + script
    if len(script) > 65536 or hashlib.sha1(blob).hexdigest() != EXPECTED_SMOKE_BLOB:
        raise RuntimeError("The repository smoke script changed. Review it before checking this release.")
    path = work / "production-smoke.mjs"
    path.write_bytes(script)
    # Run the existing public-repository smoke check with the workflow's own token.
    check_env = {"PATH": os.environ["PATH"], "GH_TOKEN": progress.token, "GITHUB_REPOSITORY": TARGET, "GITHUB_SHA": sha}
    result = command(["node", str(path)], env=check_env, cwd=work)
    if "Production sign-in, retail and wholesale boundaries passed for " + sha[:12] not in result:
        raise RuntimeError("The production check did not confirm the release on the live routes.")
    progress.update("Checking Payment Hub access and browser assets",
                    "Checking the exact release marker, signed-out boundaries, and the reviewed current and retained asset bytes.", url=url)
    command(["node", str(ROOT / "production-audit-live-check.mjs"), sha], env={"PATH": os.environ["PATH"]}, cwd=work)
    progress.update("Verified live production release", f"[{url}]({url})\n\nCloudflare built `{sha}`. Public routes showed the merged release marker and passed their route and access checks. Current and retained assets matched the reviewed digests.", conclusion="success" if finalize else None, url=url)


def merged_release(env):
    merged = json.loads(command(
        ["gh", "pr", "list", "--repo", TARGET, "--head", BRANCH, "--base", "main",
         "--state", "merged", "--json", "url,headRefOid,mergeCommit"], env=env,
    ))
    return next((pr for pr in merged if pr["headRefOid"] == EXPECTED and pr["url"] == RELEASE_URL), None)


def publish(env, progress, work):
    if not all(re.fullmatch(r"[0-9a-f]{40}", pin) for pin in (EXPECTED, PREVIOUS, BASE, EXPECTED_TREE, EXPECTED_SMOKE_BLOB)):
        raise RuntimeError("The app commits, production base, tree and smoke blob must be pinned before publication.")
    progress.update("Verifying source", f"Authorised. Verifying the tested commit `{EXPECTED}`.")
    already = merged_release(env)
    if already:
        verify_live_release(already["mergeCommit"]["oid"], already["url"], progress, work, env)
        return
    allowed_heads = {PREVIOUS, EXPECTED}
    existing_release_pr(allowed_heads, env=env)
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
        raise RuntimeError("The reviewed PR head is not the sole parent of the source commit; no branch was pushed.")
    prior_parents = command(["git", "rev-list", "--parents", "-n", "1", PREVIOUS], env=env, cwd=source)
    if prior_parents.split() != [PREVIOUS, BASE]:
        raise RuntimeError("The production base is not the sole parent of the reviewed PR head; no branch was pushed.")
    verify_base(env=env, cwd=source)
    smoke_blob = command(["git", "rev-parse", EXPECTED + ":scripts/production-smoke.mjs"], env=env, cwd=source)
    if smoke_blob != EXPECTED_SMOKE_BLOB:
        raise RuntimeError("Source smoke script blob verification failed; no branch was pushed.")
    # Mount the source archive and preflight scripts. Repository credentials stay on the host.
    progress.update("Testing the Payment Hub release and corrected browser fixtures",
                    "Running desktop and mobile Payment Hub browser fixtures, QuickBooks and production guard tests, asset checks, signed-out route checks, TypeScript, and the Wrangler deployment dry run.")
    archive = work / "payment-hub-source.tar"
    base_assets = work / "base-assets.tar"
    command(["git", "archive", "--format=tar", "--output", str(archive), EXPECTED], env=env, cwd=source)
    command(["git", "archive", "--format=tar", "--output", str(base_assets), BASE, "--", "public"], env=env, cwd=source)
    runner = {key: os.environ[key] for key in ("PATH", "HOME", "TMPDIR") if key in os.environ}
    preflight = ROOT / "release-preflight.sh"
    release_check = ROOT / "production-audit-live-check.mjs"
    command([
        "docker", "run", "--rm", "--init", "--cap-drop=ALL", "--security-opt=no-new-privileges",
        "--shm-size=1g", "--mount", f"type=bind,source={archive},target=/tmp/source.tar,readonly",
        "--mount", f"type=bind,source={base_assets},target=/tmp/base-assets.tar,readonly",
        "--mount", f"type=bind,source={preflight},target=/tmp/release-preflight.sh,readonly",
        "--mount", f"type=bind,source={release_check},target=/tmp/production-audit-live-check.mjs,readonly",
        "--env", "CI=1", "--env", f"WORKERS_CI_COMMIT_SHA={EXPECTED}", "mcr.microsoft.com/playwright:v1.63.0-noble",
        "bash", "/tmp/release-preflight.sh",
    ], env=runner, preflight_tests=True)
    progress.update("Payment Hub release preflight passed",
                    "Payment Hub and QuickBooks tests, Worker assets, public routes, TypeScript, smoke checks, and the Wrangler deployment dry run passed. GitHub will now run the protected Tests workflow.")
    verify_base(env=env, cwd=source)
    existing = command(["git", "ls-remote", "--heads", "origin", BRANCH], env=env, cwd=source)
    head = verify_destination(existing)
    existing_release_pr({head}, env=env)
    if head == PREVIOUS:
        command(
            ["git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential",
             "push", "origin", f"{BUNDLE_REF}:{BUNDLE_REF}"],
            env=env, cwd=source,
        )
    for attempt in range(6):
        if existing_release_pr(allowed_heads, env=env) == EXPECTED:
            break
        if attempt == 5:
            raise RuntimeError("The pull request did not report the amended head after updating its branch.")
        time.sleep(2)
    url = RELEASE_URL
    pr_number = RELEASE_PR
    progress.update(f"PR #{RELEASE_PR} updated; waiting for Tests",
                    f"[{url}]({url})\n\nWaiting for protected Tests on the amended head before squash merge.", url=url)
    print(f"Pull request: {url}", flush=True)
    retry_failed_test_shard(env, progress)
    # Allow the required Tests job its 30-minute budget and time for GitHub to report the result.
    deadline = time.monotonic() + 2220
    merge_busy_since = None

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
        tests = release_tests(env, pr_number)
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


def retry_post_merge_tests(env, progress, work):
    already = merged_release(env)
    if not already or already["mergeCommit"]["oid"] != MERGED_RETRY_SHA:
        raise RuntimeError("The reviewed Payment Hub release is not merged at the pinned revision.")
    verify_live_release(MERGED_RETRY_SHA, RELEASE_URL, progress, work, env, finalize=False)
    branch = json.loads(command(["gh", "api", f"repos/{TARGET}/branches/main"], env=env))
    if branch["commit"]["sha"] != MERGED_RETRY_SHA:
        raise RuntimeError("Main changed after the verified deployment; refusing to retry.")

    run_path = f"repos/{TARGET}/actions/runs/{MERGED_RETRY_RUN}"
    run_url = f"https://github.com/{TARGET}/actions/runs/{MERGED_RETRY_RUN}"

    def read_run():
        run = json.loads(command(["gh", "api", run_path], env=env))
        if ((run["id"], run["name"], run["path"], run["event"], run["head_branch"], run["head_sha"]) != (
                MERGED_RETRY_RUN, "Tests", ".github/workflows/test.yml", "push", "main", MERGED_RETRY_SHA)
                or any((run.get(field) or {}).get("full_name") != TARGET for field in ("repository", "head_repository"))):
            raise RuntimeError("The post-merge Tests run did not match the reviewed revision.")
        return run

    run = read_run()
    if (run["run_attempt"], run["status"], run["conclusion"]) != (1, "completed", "failure"):
        raise RuntimeError("The reviewed first Tests attempt no longer needs a retry.")
    expected_jobs = {
        "shard 1 of 4": (150076988717, "success"),
        "shard 2 of 4": (150076989125, "failure"),
        "shard 3 of 4": (150076988799, "success"),
        "shard 4 of 4": (150076988224, "success"),
        "test": (150089919638, "failure"),
    }
    jobs = json.loads(command(["gh", "api", run_path + "/attempts/1/jobs"], env=env))["jobs"]
    if (len(jobs) != len(expected_jobs) or any(job["status"] != "completed" for job in jobs)
            or {job["name"]: (job["id"], job["conclusion"]) for job in jobs} != expected_jobs):
        raise RuntimeError("The first attempt's jobs do not match the reviewed fixture failure.")
    progress.update("Retrying failed post-merge Tests jobs",
                    f"Retrying the reviewed Rota fixture shard and aggregate on `{MERGED_RETRY_SHA}`.", url=run_url)
    command(["gh", "api", "--method", "POST", run_path + "/rerun-failed-jobs"], env=env)
    deadline = time.monotonic() + 2220
    while time.monotonic() < deadline:
        run = read_run()
        if run["run_attempt"] == 2 and run["status"] == "completed":
            if run["conclusion"] != "success":
                raise RuntimeError(f"The retried post-merge Tests concluded {run['conclusion']}: {run_url}")
            progress.update("Post-merge Tests passed", f"The exact revision `{MERGED_RETRY_SHA}` passed.",
                            conclusion="success", url=run_url)
            return
        if run["run_attempt"] > 2:
            raise RuntimeError("An unexpected post-merge Tests attempt was started.")
        time.sleep(10)
    raise RuntimeError(f"The approved post-merge Tests retry is still running: {run_url}")


def main():
    progress = Progress()
    with tempfile.TemporaryDirectory(prefix="payment-hub-publisher-") as directory:
        work = Path(directory)
        auth_dir = work / "github-auth"
        auth_dir.mkdir(mode=0o700)
        env = runner_environment(auth_dir, os.environ)
        try:
            authenticate(env, progress)
            retry_post_merge_tests(env, progress, work)
        except Exception as error:
            progress.update("Publication stopped", str(error), conclusion="failure")
            raise SystemExit(1) from None
        finally:
            shutil.rmtree(auth_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
