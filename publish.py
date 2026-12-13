"""Publish a verified change using an encrypted repository deployment secret."""

from datetime import datetime, timezone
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
BRANCH = "release/admin-phone-and-rota-search-dec12"
BUNDLE_REF = f"refs/heads/{BRANCH}"
EXPECTED = "5354c499424c7bbf2450492317c007c71b1f0336"
BASE = "b684cba76817d3122e997c0a9707f6d500158eac"
EXPECTED_TREE = "be1b86afe190055941fd156eb9622f7ff09edf3b"
TITLE = "Find wholesale contacts by phone and open rotas by written date in Admin search"
REQUIRE_UNCHANGED_PUBLIC = False
EXPECTED_SMOKE_BLOB = "d442fcb28e495b9cd5b7d41ae9e1e44d3315da1e"
# Retry only the reviewed post-merge Tests run. No application pushes or merges.
RETRY_PR = 441
MERGED = "7947f56ec66bc6f1a849430d147006c020d22f36"
TEST_WORKFLOW = 398685429
PROTECTED_RUN = 49040123731
MAIN_RUN = 49041675755
MAIN_FAILURES = {
    "shard 2 of 4": (150849320737, "Typecheck and API tests"),
    "shard 3 of 4": (150849320431, "Site test in a browser"),
    "test": (150853559563, "Every shard passed"),
}
EXPECTED_USER_ID = 292799750
PR_URL = re.compile(rf"https://github\.com/{re.escape(TARGET)}/pull/([1-9][0-9]*)")
PR_FIELDS = "url,state,baseRefName,headRefName,headRefOid,isDraft,isCrossRepository,mergeCommit,autoMergeRequest"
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
    if not existing:
        return None
    parts = existing.split()
    if len(parts) != 2 or parts[1] != BUNDLE_REF:
        raise RuntimeError("The destination branch response was unexpected; refusing to publish.")
    head = parts[0]
    if head != EXPECTED:
        raise RuntimeError("The destination branch has other work; refusing to overwrite it.")
    return head


def verify_base(*, env, cwd):
    main = command(["git", "ls-remote", "--heads", "origin", "main"], env=env, cwd=cwd)
    if main.split() != [BASE, "refs/heads/main"]:
        raise RuntimeError("The production base changed. Verify the release against the new main before publishing.")


def verify_release_pr(pr, *, state="OPEN", url=None):
    if (not PR_URL.fullmatch(pr["url"]) or (url is not None and pr["url"] != url)
            or pr["state"] != state or pr["baseRefName"] != "main"
            or pr["isCrossRepository"] or pr["headRefName"] != BRANCH
            or pr["headRefOid"] != EXPECTED or pr["isDraft"]):
        raise RuntimeError("The pull request did not match the reviewed release.")
    return pr["url"]


def read_release_pr(url, *, env):
    if not PR_URL.fullmatch(url):
        raise RuntimeError("Unexpected release pull request URL.")
    return json.loads(command(
        ["gh", "pr", "view", url, "--repo", TARGET, "--json", PR_FIELDS], env=env,
    ))


def existing_release_pr(*, env, state="OPEN"):
    prs = json.loads(command(
        ["gh", "pr", "list", "--repo", TARGET, "--head", BRANCH, "--base", "main",
         "--state", state.lower(), "--json", PR_FIELDS], env=env,
    ))
    if len(prs) > 1:
        raise RuntimeError("Multiple pull requests match the release branch.")
    if not prs:
        return None
    verify_release_pr(prs[0], state=state)
    return prs[0]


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


def verify_merged_search(env):
    url = f"https://github.com/{TARGET}/pull/{RETRY_PR}"
    pr = read_release_pr(url, env=env)
    verify_release_pr(pr, state="MERGED", url=url)
    runs = release_tests(env, RETRY_PR, merged=True)
    if not runs or (runs[0]["id"], runs[0]["status"], runs[0]["conclusion"]) != (PROTECTED_RUN, "completed", "success"):
        raise RuntimeError("The reviewed pull request Tests run must have passed.")
    main = json.loads(command(["gh", "api", f"repos/{TARGET}/commits/main"], env=env))
    if (pr["mergeCommit"]["oid"] != MERGED or main["sha"] != MERGED
            or main["commit"]["tree"]["sha"] != EXPECTED_TREE
            or [parent["sha"] for parent in main["parents"]] != [BASE]):
        raise RuntimeError("The merged pull request or current main no longer matches the verified release.")
    return url


def read_reviewed_run(run_id, env):
    if run_id != MAIN_RUN:
        raise RuntimeError("Unexpected Tests run.")
    run = json.loads(command(["gh", "api", f"repos/{TARGET}/actions/runs/{run_id}"], env=env))
    if ((run["id"], run["workflow_id"], run["name"], run["path"], run["event"], run["head_branch"], run["head_sha"]) != (
            MAIN_RUN, TEST_WORKFLOW, "Tests", ".github/workflows/test.yml", "push", "main", MERGED)
            or any((run.get(field) or {}).get("full_name") != TARGET for field in ("repository", "head_repository"))
            or run.get("pull_requests")):
        raise RuntimeError("The Tests run did not match the reviewed workflow and revision.")
    return run


def retry_failed_jobs(*, env, progress):
    run_id = MAIN_RUN
    run_path = f"repos/{TARGET}/actions/runs/{run_id}"
    run_url = f"https://github.com/{TARGET}/actions/runs/{run_id}"

    def needs_retry(run):
        if run["run_attempt"] == 2:
            return False
        if (run["run_attempt"], run["status"], run["conclusion"]) != (1, "completed", "failure"):
            raise RuntimeError(f"The reviewed first Tests attempt is not a completed failure: {run_url}")
        return True

    if not needs_retry(read_reviewed_run(run_id, env)):
        return
    failed_jobs = MAIN_FAILURES
    jobs = json.loads(command(["gh", "api", run_path + "/attempts/1/jobs"], env=env))["jobs"]
    expected = {f"shard {index} of 4": "success" for index in (1, 2, 3, 4)}
    expected.update({name: "failure" for name in failed_jobs})
    failures = {
        job["name"]: (job["id"], tuple(step["name"] for step in job["steps"] if step["conclusion"] == "failure"))
        for job in jobs if job["conclusion"] == "failure"
    }
    if (len(jobs) != len(expected)
            or any((job["status"], job["run_id"], job["run_attempt"], job["head_sha"])
                   != ("completed", MAIN_RUN, 1, MERGED) for job in jobs)
            or {job["name"]: job["conclusion"] for job in jobs} != expected
            or failures != {name: (job_id, (step,)) for name, (job_id, step) in failed_jobs.items()}):
        raise RuntimeError("The completed jobs did not match the reviewed isolated Tests failure.")

    verify_merged_search(env)
    run = read_reviewed_run(run_id, env)
    if not needs_retry(run):
        return
    progress.update("Retrying reviewed failed Tests jobs",
                    f"Retrying the two failed shards and aggregate on `{run['head_sha']}` in the reviewed Tests run.", url=run_url)
    command(["gh", "api", "--method", "POST", run_path + "/rerun-failed-jobs"], env=env)
    for _ in range(12):
        run = read_reviewed_run(run_id, env)
        if run["run_attempt"] == 2:
            return
        if run["run_attempt"] != 1:
            raise RuntimeError(f"An unexpected Tests retry was started: {run_url}")
        time.sleep(5)
    raise RuntimeError(f"GitHub accepted a retry but has yet to report the new attempt: {run_url}")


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


def release_label(commit, sha):
    if commit.get("sha") != sha:
        raise RuntimeError("The production commit metadata did not match the merged revision.")
    timestamp = (commit.get("committer") or {}).get("date")
    if not isinstance(timestamp, str) or not re.fullmatch(
        r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]+)?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])",
        timestamp,
    ):
        raise RuntimeError("The production commit has no valid committer timestamp.")
    try:
        utc = datetime.fromisoformat(timestamp).astimezone(timezone.utc)
    except (ValueError, OverflowError) as error:
        raise RuntimeError("The production commit has no valid committer timestamp.") from error
    return f"Version {utc.year:04d}.{utc:%m.%d.%H%M} · Build {sha[:8]}"


def verify_live_release(sha, url, progress, work, env):
    if not re.fullmatch(r"[0-9a-f]{40}", sha):
        raise RuntimeError("Unexpected production revision.")
    match = PR_URL.fullmatch(url)
    if not match:
        raise RuntimeError("Unexpected production pull request URL.")
    runs = release_tests(env, int(match[1]), merged=True)
    if not runs or runs[0]["status"] != "completed" or runs[0]["conclusion"] != "success":
        raise RuntimeError("The exact protected pull request Tests run did not report success.")
    commit = json.loads(command(["gh", "api", f"repos/{TARGET}/git/commits/{sha}"], env=env))
    if commit["tree"]["sha"] != EXPECTED_TREE or [parent["sha"] for parent in commit["parents"]] != [BASE]:
        raise RuntimeError("The merged production commit does not match the reviewed tree and squash parent.")
    label = release_label(commit, sha)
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
    progress.update("Checking Admin Settings and workspace assets",
                    "Checking the exact release marker, signed-out boundaries, and the reviewed current and retained asset bytes.", url=url)
    audit = ["node", str(ROOT / "production-audit-live-check.mjs"), sha]
    if REQUIRE_UNCHANGED_PUBLIC:
        audit.append("--require-identical-assets")
    command(audit, env={"PATH": os.environ["PATH"]}, cwd=work)
    summary = (
        f"**{label}**\n\n[{url}]({url})\n\n"
        f"Cloudflare built `{sha}`. Public routes showed the merged release marker and passed their route "
        "and access checks. Current and retained assets matched the reviewed digests."
    )
    if summary_path := os.environ.get("GITHUB_STEP_SUMMARY"):
        with Path(summary_path).open("a", encoding="utf-8") as report:
            report.write(f"### Verified live production release\n\n{summary}\n")
    progress.update(f"Verified live production release · {label}", summary, conclusion="success", url=url)


def publish(env, progress, work):
    if not all(re.fullmatch(r"[0-9a-f]{40}", pin) for pin in (EXPECTED, BASE, EXPECTED_TREE, EXPECTED_SMOKE_BLOB)):
        raise RuntimeError("The app commit, production base, tree and smoke blob must be pinned before publication.")
    progress.update("Verifying source", f"Authorised. Verifying the tested commit `{EXPECTED}`.")
    already = existing_release_pr(env=env, state="MERGED")
    if already:
        verify_live_release(already["mergeCommit"]["oid"], already["url"], progress, work, env)
        return
    existing_release_pr(env=env)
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
    if parents.split() != [EXPECTED, BASE]:
        raise RuntimeError("The reviewed production base is not the sole parent of the source commit; no branch was pushed.")
    if REQUIRE_UNCHANGED_PUBLIC:
        candidate_public = command(["git", "rev-parse", f"{EXPECTED}:public"], env=env, cwd=source)
        base_public = command(["git", "rev-parse", f"{BASE}:public"], env=env, cwd=source)
        if not re.fullmatch(r"[0-9a-f]{40}", candidate_public) or candidate_public != base_public:
            raise RuntimeError("This release requires an unchanged public tree; no branch was pushed.")
    verify_base(env=env, cwd=source)
    smoke_blob = command(["git", "rev-parse", EXPECTED + ":scripts/production-smoke.mjs"], env=env, cwd=source)
    if smoke_blob != EXPECTED_SMOKE_BLOB:
        raise RuntimeError("Source smoke script blob verification failed; no branch was pushed.")
    # Mount the source archive and preflight scripts. Repository credentials stay on the host.
    progress.update("Testing the reviewed release",
                    "Running Admin Settings, search and Staff workspace browser fixtures, route and asset checks, TypeScript, and the Wrangler deployment dry run.")
    archive = work / "reviewed-source.tar"
    base_assets = work / "base-assets.tar"
    command(["git", "archive", "--format=tar", "--output", str(archive), EXPECTED], env=env, cwd=source)
    command(["git", "archive", "--format=tar", "--output", str(base_assets), BASE, "--", "public"], env=env, cwd=source)
    runner = {key: os.environ[key] for key in ("PATH", "HOME", "TMPDIR") if key in os.environ}
    preflight = ROOT / "release-preflight.sh"
    release_check = ROOT / "production-audit-live-check.mjs"
    identical_assets = ["--env", "REQUIRE_IDENTICAL_ASSETS=1"] if REQUIRE_UNCHANGED_PUBLIC else []
    command([
        "docker", "run", "--rm", "--init", "--cap-drop=ALL", "--security-opt=no-new-privileges",
        "--shm-size=1g", "--mount", f"type=bind,source={archive},target=/tmp/source.tar,readonly",
        "--mount", f"type=bind,source={base_assets},target=/tmp/base-assets.tar,readonly",
        "--mount", f"type=bind,source={preflight},target=/tmp/release-preflight.sh,readonly",
        "--mount", f"type=bind,source={release_check},target=/tmp/production-audit-live-check.mjs,readonly",
        "--env", "CI=1", "--env", f"WORKERS_CI_COMMIT_SHA={EXPECTED}", *identical_assets,
        "mcr.microsoft.com/playwright:v1.63.0-noble",
        "bash", "/tmp/release-preflight.sh",
    ], env=runner, preflight_tests=True)
    progress.update("Reviewed release preflight passed",
                    "Admin Settings, search and Staff workspace tests, Worker assets, public routes, TypeScript, smoke checks, and the Wrangler deployment dry run passed. GitHub will now run the protected Tests workflow.")
    verify_base(env=env, cwd=source)
    existing = command(["git", "ls-remote", "--heads", "origin", BRANCH], env=env, cwd=source)
    head = verify_destination(existing)
    review = existing_release_pr(env=env)
    if head is None:
        if review:
            raise RuntimeError("The open pull request branch was not found; refusing to publish.")
        command(
            ["git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential",
             "push", "origin", f"{BUNDLE_REF}:{BUNDLE_REF}"],
            env=env, cwd=source,
        )
        review = existing_release_pr(env=env)
    if review:
        url = review["url"]
    else:
        url = command(
            ["gh", "pr", "create", "--repo", TARGET, "--head", BRANCH, "--base", "main",
             "--title", TITLE, "--body-file", str(ROOT / "pull-request.txt")], env=env,
        ).splitlines()[-1]
    verify_release_pr(read_release_pr(url, env=env), url=url)
    pr_number = int(url.rsplit("/", 1)[1])
    progress.update(f"PR #{pr_number} published; waiting for Tests",
                    f"[{url}]({url})\n\nWaiting for protected Tests on the reviewed head before squash merge.", url=url)
    print(f"Pull request: {url}", flush=True)
    # Allow the required Tests job its 30-minute budget and time for GitHub to report the result.
    deadline = time.monotonic() + 2220
    merge_busy_since = None

    def finished(pr):
        if pr["headRefOid"] != EXPECTED:
            raise RuntimeError("The PR head changed; no merge was requested by this publisher.")
        if pr["state"] == "MERGED":
            verify_release_pr(pr, state="MERGED", url=url)
            verify_live_release(pr["mergeCommit"]["oid"], url, progress, work, env)
            return True
        verify_release_pr(pr, url=url)
        return False

    while time.monotonic() < deadline:
        pr = read_release_pr(url, env=env)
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
                if finished(read_release_pr(url, env=env)):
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
    with tempfile.TemporaryDirectory(prefix="strangers-publisher-") as directory:
        work = Path(directory)
        auth_dir = work / "github-auth"
        auth_dir.mkdir(mode=0o700)
        env = runner_environment(auth_dir, os.environ)
        try:
            authenticate(env, progress)
            url = verify_merged_search(env)
            retry_failed_jobs(env=env, progress=progress)
            verify_live_release(MERGED, url, progress, work, env)
        except Exception as error:
            progress.update("Publication stopped", str(error), conclusion="failure")
            raise SystemExit(1) from None
        finally:
            shutil.rmtree(auth_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
