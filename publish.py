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
BRANCH = "release/retail-contact-retry-dec7"
BUNDLE_REF = "refs/heads/review/consumer-enquiry-dec7-71decdf"
EXPECTED = "981298a028885beca51d3abb9511b33d6c6b57ef"
BASE = "71decdf5588f82adf6a91b3b703394b649857c2d"
REVIEWED_CONTACT_PR = 373
REVIEWED_CONTACT_RUN = 47804986727
REVIEWED_CONTACT_JOB = 146580473148
TIMED_OUT_TEST_RUN = None
REVIEWED_BROWSER_RETRY = None
REVIEWED_QUICKBOOKS_RETRY = None
TITLE = "Keep keyboard focus when retrying a retail enquiry"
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
        return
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
        raise RuntimeError("The production base changed. Rehearse the retail Contact release against the new main before publishing.")


def verify_release_pr(pr):
    url = pr["url"]
    if (not re.fullmatch(rf"https://github\.com/{re.escape(TARGET)}/pull/[1-9][0-9]*", url)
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
    return verify_release_pr(prs[0]) if prs else None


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


def transient_database_lock(log):
    # Rerun only the observed local migration fixture's single SQLite lock failure.
    return ("database is locked: SQLITE_BUSY" in log
            and bool(re.search(r"not ok \d+ - Migration 16 preserves legacy Sandbox tokens/mappings", log))
            and bool(re.search(r"# fail 1(?:\s|$)", log))
            and not bool(re.search(r"# fail (?:[2-9]|[1-9]\d+)(?:\s|$)", log)))


def transient_schema_read_lock(log):
    # Wrangler's local SQL reader can collide with the running migration fixture.
    reader = (
        ("--json --command SELECT id FROM wholesale_invoice_settings" in log and "test/migration.test.mjs:85:" in log)
        or ("--json --command SELECT v FROM meta WHERE k='seq'" in log and "test/migration.test.mjs:86:" in log)
    )
    return ("database is locked: SQLITE_BUSY" in log
            and bool(re.search(r"not ok \d+ - migrations run once each, in order, and are recorded; the list indexes are used", log))
            and "--local --persist-to" in log
            and reader
            and bool(re.search(r"# fail 1(?:\s|$)", log))
            and not bool(re.search(r"# fail (?:[2-9]|[1-9]\d+)(?:\s|$)", log))
            and "ERR_ASSERTION" not in log and "AssertionError" not in log)


def transient_invoice_fixture_port(log):
    # One shared invoice before-hook failed to start; none of its nine cases ran.
    # Retry that observed infrastructure failure once, never an assertion failure.
    names = set(re.findall(r"not ok \d+ - ([^\r\n]+)", log))
    ports = set(re.findall(r"Address already in use \(127\.0\.0\.1:(\d+)\)", log))
    failures = set(re.findall(r"# fail (\d+)(?:\s|$)", log))
    return (len(names) == 9 and all(name.startswith("wholesale invoices:") for name in names)
            and len(ports) == 1 and failures == {"9"}
            and "failureType: 'hookFailed'" in log
            and "failureType: 'testCodeFailure'" not in log
            and "ERR_ASSERTION" not in log)


def use_saved_merge_identity(pr, url, env):
    """Keep the merge under the verified saved identity so production deploy events run."""
    if pr["headRefOid"] != EXPECTED:
        raise RuntimeError("The PR head changed; no merge setting was changed.")
    if pr["state"] == "OPEN" and pr.get("autoMergeRequest"):
        command(["gh", "pr", "merge", url, "--repo", TARGET, "--disable-auto"], env=env)


def verify_live_release(sha, url, progress, work):
    if not re.fullmatch(r"[0-9a-f]{40}", sha):
        raise RuntimeError("Unexpected production revision.")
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
    progress.update("Verifying retail Contact on production", "Checking the released Contact assets and public and authenticated route boundaries.", url=url)
    command(["node", str(ROOT / "production-audit-live-check.mjs"), sha], env={"PATH": os.environ["PATH"]}, cwd=work)
    progress.update("Verified live production release", f"[{url}]({url})\n\nCloudflare built `{sha}`. The changed retail assets matched the reviewed hashes on their raw and versioned routes. Wholesale sign-in suppressed referrers and anonymous access was checked on the wholesale and Admin APIs. Public sign-in and navigation checks passed.", conclusion="success", url=url)


def reviewed_contact_run(run):
    return (run["id"] == REVIEWED_CONTACT_RUN and run["name"] == "Tests"
            and run["head_sha"] == EXPECTED and run["head_branch"] == BRANCH
            and run["event"] == "pull_request"
            and any(pr["number"] == REVIEWED_CONTACT_PR for pr in run["pull_requests"]))


def retry_contact_shard(run, *, env, cwd):
    if not reviewed_contact_run(run) or (run["run_attempt"], run["status"], run["conclusion"]) != (1, "completed", "failure"):
        raise RuntimeError("The Tests run no longer matches the approved first attempt.")
    jobs = json.loads(command(
        ["gh", "api", f"repos/{TARGET}/actions/runs/{REVIEWED_CONTACT_RUN}/attempts/1/jobs"], env=env,
    ))["jobs"]
    shards = [job for job in jobs if job["name"].startswith("shard ")]
    expected_results = {f"shard {index} of 4": "success" for index in (1, 3, 4)}
    expected_results["shard 2 of 4"] = "failure"
    if (len(shards) != 4 or {job["name"]: job["conclusion"] for job in shards} != expected_results
            or any((job["status"], job["head_sha"], job["run_attempt"]) != ("completed", EXPECTED, 1) for job in shards)
            or not any(job["id"] == REVIEWED_CONTACT_JOB and job["name"] == "shard 2 of 4" for job in shards)):
        raise RuntimeError("The shard results no longer match the approved failed job.")
    verify_base(env=env, cwd=cwd)
    if existing_release_pr(env=env) != f"https://github.com/{TARGET}/pull/{REVIEWED_CONTACT_PR}":
        raise RuntimeError("The reviewed pull request changed before requesting the shard retry.")
    # The jobs endpoint reruns this job and its dependent Tests aggregate.
    command(["gh", "api", "--method", "POST", f"repos/{TARGET}/actions/jobs/{REVIEWED_CONTACT_JOB}/rerun"], env=env)


def publish(env, progress, work):
    progress.update("Verifying source", f"Authorised. Verifying the tested commit `{EXPECTED}`.")
    merged = json.loads(command(
        ["gh", "pr", "list", "--repo", TARGET, "--head", BRANCH, "--base", "main",
         "--state", "merged", "--json", "url,headRefOid,mergeCommit"], env=env,
    ))
    resume_url = f"https://github.com/{TARGET}/pull/{REVIEWED_CONTACT_PR}"
    already = next((pr for pr in merged if pr["headRefOid"] == EXPECTED
                    and (REVIEWED_CONTACT_PR is None or pr["url"] == resume_url)), None)
    if already:
        verify_live_release(already["mergeCommit"]["oid"], already["url"], progress, work)
        return
    url = existing_release_pr(env=env)
    if REVIEWED_CONTACT_PR is not None and url != resume_url:
        raise RuntimeError("The reviewed retail Contact pull request is no longer open.")
    source = work / "StrangersRepo"
    command(["git", "clone", "--no-checkout", f"https://github.com/{TARGET}.git", str(source)], env=env)
    bundle = str(ROOT / "wholesale-staff-integration.bundle")
    command(["git", "bundle", "verify", bundle], env=env, cwd=source)
    command(["git", "fetch", bundle, f"{BUNDLE_REF}:refs/heads/{BRANCH}"], env=env, cwd=source)
    actual = command(["git", "rev-parse", BRANCH], env=env, cwd=source)
    if actual != EXPECTED:
        raise RuntimeError("Source commit verification failed; no branch was pushed.")
    command(["git", "merge-base", "--is-ancestor", BASE, EXPECTED], env=env, cwd=source)
    verify_base(env=env, cwd=source)
    if url == resume_url:
        existing = command(["git", "ls-remote", "--heads", "origin", BRANCH], env=env, cwd=source)
        if existing.split() != [EXPECTED, f"refs/heads/{BRANCH}"]:
            raise RuntimeError("The published retail Contact branch changed.")
        progress.update("Resuming the verified retail Contact release",
                        f"[{url}]({url})\n\nThe published head matches the source previously tested by this publisher.", url=url)
    else:
        # Mount the source archive and test script. Repository credentials stay on the host.
        progress.update("Testing the retail Contact release",
                        "Building the Worker and running the retail storefront and preview browser suites.")
        archive = work / "retail-contact-source.tar"
        command(["git", "archive", "--format=tar", "--output", str(archive), EXPECTED], env=env, cwd=source)
        runner = {key: os.environ[key] for key in ("PATH", "HOME", "TMPDIR") if key in os.environ}
        preflight = ROOT / "release-preflight.sh"
        command([
            "docker", "run", "--rm", "--init", "--cap-drop=ALL", "--security-opt=no-new-privileges",
            "--shm-size=1g", "--mount", f"type=bind,source={archive},target=/tmp/source.tar,readonly",
            "--mount", f"type=bind,source={preflight},target=/tmp/release-preflight.sh,readonly",
            "--env", "CI=1", "--env", f"WORKERS_CI_COMMIT_SHA={EXPECTED}", "mcr.microsoft.com/playwright:v1.63.0-noble",
            "bash", "/tmp/release-preflight.sh",
        ], env=runner)
        progress.update("Retail Contact preflight passed",
                        "The Worker and retail preview built. The retail browser suites passed. GitHub will now run all four application test shards.")
        verify_base(env=env, cwd=source)
        existing = command(["git", "ls-remote", "--heads", "origin", BRANCH], env=env, cwd=source)
        verify_destination(existing)
        existing_release_pr(env=env)
        command(
            ["git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential",
             "push", "origin", f"refs/heads/{BRANCH}:refs/heads/{BRANCH}"],
            env=env, cwd=source,
        )
        url = existing_release_pr(env=env)
        if url is None:
            url = command(
                ["gh", "pr", "create", "--repo", TARGET, "--head", BRANCH, "--base", "main",
                 "--title", TITLE, "--body-file", str(ROOT / "pull-request.txt")], env=env,
            ).splitlines()[-1]
    review = json.loads(command(
        ["gh", "pr", "view", url, "--repo", TARGET,
         "--json", "url,state,baseRefName,headRefName,headRefOid,isDraft,isCrossRepository"], env=env,
    ))
    if verify_release_pr(review) != url:
        raise RuntimeError("The pull request URL changed during publication.")
    progress.update("Waiting for protected Tests", f"[{url}]({url})\n\nWaiting for the existing Tests workflow before squash merge.", url=url)
    print(f"Pull request: {url}", flush=True)
    # Allow the required Tests job its 30-minute budget and time for GitHub to report the result.
    deadline = time.monotonic() + 2220
    merge_busy_since = None
    retried_test = None
    retried_at = 0

    def read_pr():
        return json.loads(command(
            ["gh", "pr", "view", url, "--repo", TARGET, "--json", "state,headRefOid,mergeCommit,autoMergeRequest"], env=env,
        ))

    def finished(pr):
        if pr["headRefOid"] != EXPECTED:
            raise RuntimeError("The PR head changed; no merge was requested by this publisher.")
        if pr["state"] == "MERGED":
            verify_live_release(pr["mergeCommit"]["oid"], url, progress, work)
            return True
        if pr["state"] != "OPEN":
            raise RuntimeError("The PR closed without merging; no merge was requested by this publisher.")
        return False

    while time.monotonic() < deadline:
        pr = read_pr()
        if finished(pr):
            return
        use_saved_merge_identity(pr, url, env)
        runs = json.loads(command(
            ["gh", "api", f"repos/{TARGET}/actions/runs?head_sha={EXPECTED}&event=pull_request&per_page=100"], env=env,
        ))["workflow_runs"]
        tests = sorted((r for r in runs if r["name"] == "Tests"), key=lambda r: r["id"], reverse=True)
        if url == resume_url:
            tests = [run for run in tests if reviewed_contact_run(run)]
        if tests and tests[0]["status"] == "completed":
            if tests[0]["conclusion"] != "success":
                run = tests[0]
                identity = (run["id"], run.get("run_attempt", 1))
                if retried_test == identity and time.monotonic() - retried_at < 60:
                    time.sleep(5)
                    continue
                if url == resume_url:
                    if retried_test is not None or identity != (REVIEWED_CONTACT_RUN, 1):
                        raise RuntimeError(f"Tests concluded {run['conclusion']}; the PR has been left for review: {url}")
                    retry_contact_shard(run, env=env, cwd=source)
                    retried_test, retried_at = identity, time.monotonic()
                    progress.update("Retrying Tests shard 2 of 4",
                                    f"[{url}]({url})\n\nThe identity browser test recovered both queued writes and timed out waiting for the local journal to clear after reconnecting. The other three shards passed. GitHub is retrying the failed shard and its required aggregate on the same reviewed commit.", url=url)
                    time.sleep(5)
                    continue
                if retried_test is None and identity == (REVIEWED_QUICKBOOKS_RETRY, 1) and run["conclusion"] == "failure":
                    command(["gh", "run", "rerun", str(run["id"]), "--repo", TARGET, "--failed"], env=env)
                    retried_test, retried_at = identity, time.monotonic()
                    progress.update("Retrying the QuickBooks test shard",
                                    f"[{url}]({url})\n\nThe local QuickBooks fixture hit its fetch timeout in one shard. The other three passed. The failed shard is running again on the same tracking commit.", url=url)
                    time.sleep(5)
                    continue
                if retried_test is None and identity == (REVIEWED_BROWSER_RETRY, 1) and run["conclusion"] == "failure":
                    command(["gh", "run", "rerun", str(run["id"]), "--repo", TARGET, "--failed"], env=env)
                    retried_test, retried_at = identity, time.monotonic()
                    progress.update("Retrying the employee-contact browser test shard",
                                    f"[{url}]({url})\n\nThe phone employee-contact test timed out waiting for its row. The iPad case and the other three shards passed. Rerunning the failed shard on the same wholesale tracking commit.", url=url)
                    time.sleep(5)
                    continue
                if retried_test is None and identity == (TIMED_OUT_TEST_RUN, 1) and run["conclusion"] == "cancelled":
                    # This exact verified Tests attempt ran until its 25-minute job limit.
                    command(["gh", "api", "--method", "POST", f"repos/{TARGET}/actions/runs/{run['id']}/rerun"], env=env)
                    retried_test, retried_at = identity, time.monotonic()
                    progress.update("Retrying the timed-out Tests job", f"[{url}]({url})\n\nTests reached its runner time limit. The existing suite is running again on the same reviewed commit.", url=url)
                    time.sleep(5)
                    continue
                if retried_test is None and run["conclusion"] == "failure" and run.get("run_attempt", 1) == 1:
                    log = command(["gh", "run", "view", str(run["id"]), "--repo", TARGET, "--log-failed"], env=env)
                    if transient_database_lock(log) or transient_schema_read_lock(log) or transient_invoice_fixture_port(log):
                        command(["gh", "run", "rerun", str(run["id"]), "--repo", TARGET, "--failed"], env=env)
                        retried_test, retried_at = identity, time.monotonic()
                        progress.update("Retrying a temporary test fixture startup failure", f"[{url}]({url})\n\nA test fixture hit the verified SQLite lock or invoice-server port collision. Rerunning its normal Tests job once; a successful test run is still required before merge.", url=url)
                        time.sleep(5)
                        continue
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
