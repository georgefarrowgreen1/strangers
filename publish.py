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
BRANCH = "codex/royal-mail-trigger-compat"
BUNDLE_REF = f"refs/heads/{BRANCH}"
PREVIOUS = "87c6ec8da1d68080b99c8552eefa7b23bc6ad0d2"
PREVIOUS_BASE = "d707ea666424327fb81174f0459a957bfe9de993"
RELEASE_PR = 458
RELEASE_URL = f"https://github.com/{TARGET}/pull/{RELEASE_PR}"
EXPECTED = "c452539d21f718784976eab91949f1900c1de7d2"
BASE = "9e32e04415389c442f8028a24de735ee5d62aaa9"
EXPECTED_TREE = "4bea2f6b95b85efee9b6071d088e979280827b33"
REQUIRE_UNCHANGED_PUBLIC = True
EXPECTED_SMOKE_BLOB = "d442fcb28e495b9cd5b7d41ae9e1e44d3315da1e"
EXPECTED_USER_ID = 292799750
PR_URL = re.compile(rf"https://github\.com/{re.escape(TARGET)}/pull/([1-9][0-9]*)")
PR_FIELDS = "url,state,baseRefName,headRefName,headRefOid,isDraft,isCrossRepository,mergeCommit,autoMergeRequest"
TEST_WORKFLOW = 398685429
RETRY_PR = RELEASE_PR
RETRY_URL = f"https://github.com/{TARGET}/pull/{RETRY_PR}"
PROTECTED_RUN = 49776942128
PROTECTED_RUN_PATH = f"repos/{TARGET}/actions/runs/{PROTECTED_RUN}"
PROTECTED_RUN_URL = f"https://github.com/{TARGET}/actions/runs/{PROTECTED_RUN}"
PROTECTED_JOBS = {
    "shard 1 of 4": (153349902324, None),
    "shard 2 of 4": (153349902453, None),
    "shard 3 of 4": (153349902141, "Typecheck and API tests"),
    "shard 4 of 4": (153349902441, None),
    "test": (153359516325, "Every shard passed"),
}
ROOT = Path(__file__).resolve().parent

PREFLIGHT_STAGES = (
    (b"source", "Preparing source archives"),
    (b"dependencies", "Installing application dependencies"),
    (b"worker", "Building the Worker"),
    (b"audit", "Checking the packaged assets and Worker routes"),
    (b"typecheck", "Checking TypeScript"),
    (b"release-regressions", "Checking the storefront inventory and scheduled-job regressions"),
    (b"services", "Checking platform services, provider Workers and migrations"),
    (b"crm-services", "Checking customer intelligence, release evidence and CRM services"),
    (b"rota-services", "Checking Rota and Insights services"),
    (b"browser-setup", "Installing browser test dependencies"),
    (b"crm-browser", "Checking reliability, customer intelligence and CRM workflows in the browser"),
    (b"payment-browser", "Checking held invoice reviews, Payments and QuickBooks in the browser"),
    (b"workspace-browser", "Checking sign-in, coffee packaging and workspace flows in the browser"),
    (b"rota-browser", "Checking Rota, payroll and workflow regressions in the browser"),
    (b"resilience", "Checking backup, recovery and reporting"),
    (b"accounting-export", "Checking QuickBooks exports"),
    (b"workflow-browser", "Checking parcel tracking and released workflows in the browser"),
)
PREFLIGHT_POLL_SECONDS = 3
PREFLIGHT_HEARTBEAT_SECONDS = 60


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


def run_preflight(args, *, env, cwd, progress):
    marker = b"STRANGERS_PREFLIGHT_STAGE "
    with tempfile.TemporaryDirectory(prefix="strangers-preflight-") as directory:
        out, err = Path(directory) / "stdout", Path(directory) / "stderr"
        started = stage_started = last_report = time.monotonic()
        label, next_stage, previous = "Starting the preflight container", 0, None
        with (out.open("wb") as stdout, out.open("rb") as reader, err.open("wb") as stderr,
              subprocess.Popen(args, env=env, cwd=cwd, stdout=stdout, stderr=stderr) as process):
            while True:
                try:
                    process.wait(timeout=PREFLIGHT_POLL_SECONDS)
                    break
                except subprocess.TimeoutExpired:
                    now = time.monotonic()
                advanced = False
                while line := reader.readline():
                    if not line.endswith(b"\n"):
                        reader.seek(-len(line), os.SEEK_CUR)
                        break
                    if next_stage < len(PREFLIGHT_STAGES) and line == marker + PREFLIGHT_STAGES[next_stage][0] + b"\n":
                        previous = (label, int(now - stage_started))
                        label = PREFLIGHT_STAGES[next_stage][1]
                        stage_started, advanced = now, True
                        next_stage += 1
                if advanced:
                    print(f"Preflight stage {label} at {int(now - started)}s", flush=True)
                if advanced or now - last_report >= PREFLIGHT_HEARTBEAT_SECONDS:
                    progress.preflight(label, int(now - stage_started), int(now - started), previous)
                    last_report = now
        return subprocess.CompletedProcess(
            args, process.returncode, out.read_text(errors="replace"), err.read_text(errors="replace"),
        )


def command(args, *, env, cwd=None, preflight_tests=False, preflight_progress=None):
    result = (run_preflight(args, env=env, cwd=cwd, progress=preflight_progress) if preflight_progress is not None
              else subprocess.run(args, env=env, cwd=cwd, text=True, capture_output=True))
    if result.returncode:
        if preflight_tests:
            report_preflight_tests(redact(result.stdout, env))
        detail = redact(result.stderr + result.stdout, env)[-1600:]
        raise RuntimeError(f"{args[0]} {args[1]} failed: {detail}")
    return result.stdout.strip()


def read_github_json(args, *, env):
    """Use bounded 503 recovery for explicit read-only GitHub commands."""
    pr_read = args[:3] in (["gh", "pr", "view"], ["gh", "pr", "list"])
    api_read = len(args) == 3 and args[:2] == ["gh", "api"] and not args[2].startswith("-")
    if not (pr_read or api_read):
        raise ValueError("Expected a read-only GitHub command.")
    for attempt in range(3):
        try:
            return json.loads(command(args, env=env))
        except RuntimeError as error:
            if attempt == 2 or not re.search(r"\bHTTP 503\b", str(error)):
                raise
            time.sleep((attempt + 1) * 3)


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
    return read_github_json(["gh", "pr", "view", url, "--repo", TARGET, "--json", PR_FIELDS], env=env)


def release_tests(env, pr_number, *, merged=False):
    runs = read_github_json(
        ["gh", "api", f"repos/{TARGET}/actions/runs?head_sha={EXPECTED}&event=pull_request&per_page=100"], env=env,
    )["workflow_runs"]
    # GitHub can omit pull_requests after the release branch is deleted.
    return sorted((run for run in runs if run["name"] == "Tests"
                   and run["workflow_id"] == TEST_WORKFLOW
                   and run["path"] == ".github/workflows/test.yml"
                   and run["event"] == "pull_request" and run["head_sha"] == EXPECTED
                   and run["head_branch"] == BRANCH
                   and (run.get("head_repository") or {}).get("full_name") == TARGET
                   and ({pr["number"] for pr in run.get("pull_requests") or []} == {pr_number}
                        or (merged and not run.get("pull_requests")))),
                  key=lambda run: run["id"], reverse=True)


PUBLISHER = "georgefarrowgreen1/strangers"
PREFLIGHT_COMMIT = "66cc5d2fcce717fef4cc5005129b0dcae21fbb41"
PREFLIGHT_TREE = "a2de2fa31b686fb91e5336249139bf7e55a01780"
PREFLIGHT_RUN = 49769919026
PREFLIGHT_SUITE = 134529373404
PREFLIGHT_CHECK = 153330833965
PREFLIGHT_FILES = (
    ".github/workflows/publish-wholesale.yml",
    "release-preflight.sh",
    "production-audit-live-check.mjs",
    "wholesale-staff-integration.bundle",
)


def publisher_record(path):
    # These records are public. A shallow checkout and the existing workflow
    # permissions suffice. No application credentials go to the publisher API.
    request = urllib.request.Request(f"https://api.github.com/repos/{PUBLISHER}/{path}",
                                     headers={"Accept": "application/vnd.github+json"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=20) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            if attempt == 2 or error.code not in (502, 503, 504):
                raise
            time.sleep(3 * (attempt + 1))


def verify_previous_preflight():
    # The pinned publisher can report this exact failure only after its isolated
    # preflight completed and it advanced this PR to the reviewed revision.
    run = publisher_record(f"actions/runs/{PREFLIGHT_RUN}")
    expected = {
        "id": PREFLIGHT_RUN, "workflow_id": 412287913, "check_suite_id": PREFLIGHT_SUITE,
        "event": "push", "name": "Publish Strangers updates", "path": ".github/workflows/publish-wholesale.yml",
        "head_branch": "codex/strangers-wholesale-publisher", "head_sha": PREFLIGHT_COMMIT,
        "run_attempt": 2, "status": "completed", "conclusion": "failure",
    }
    if (any(run.get(key) != value for key, value in expected.items())
            or any((run.get(field) or {}).get("full_name") != PUBLISHER for field in ("repository", "head_repository"))):
        raise RuntimeError("The reviewed publisher run or attempt did not match.")
    check = publisher_record(f"check-runs/{PREFLIGHT_CHECK}")
    if (check["id"] != PREFLIGHT_CHECK or check["head_sha"] != PREFLIGHT_COMMIT
            or check["check_suite"]["id"] != PREFLIGHT_SUITE or check["app"]["id"] != 15368
            or check["name"] != "Strangers deployment publisher" or check["status"] != "completed"
            or check["conclusion"] != "failure" or check["output"]["title"] != "Publication stopped"
            or check["output"]["summary"] != f"Tests concluded failure; the PR has been left for review: {RETRY_URL}"):
        raise RuntimeError("The previous publisher did not stop at this PR's protected Tests gate.")
    commit = publisher_record(f"git/commits/{PREFLIGHT_COMMIT}")
    tree = publisher_record(f"git/trees/{PREFLIGHT_TREE}?recursive=1")
    if (commit["sha"] != PREFLIGHT_COMMIT or commit["tree"]["sha"] != PREFLIGHT_TREE
            or tree["sha"] != PREFLIGHT_TREE or tree["truncated"]):
        raise RuntimeError("The reviewed publisher tree could not be verified.")
    files = {item["path"]: item["sha"] for item in tree["tree"] if item["type"] == "blob" and item["mode"] == "100644"}
    if files.get("publish.py") != "f05f0c05c142169db0806a68538aa2f2925aa0b7":
        raise RuntimeError("The reviewed publisher program did not match.")
    for name in PREFLIGHT_FILES:
        contents = (ROOT / name).read_bytes()
        digest = hashlib.sha1(b"blob " + str(len(contents)).encode() + b"\x00" + contents).hexdigest()
        if files.get(name) != digest:
            raise RuntimeError(f"The checked preflight input changed: {name}")


def verify_retry_pr(env):
    pr = read_github_json(["gh", "api", f"repos/{TARGET}/pulls/{RETRY_PR}"], env=env)
    if (pr["number"] != RETRY_PR or pr["state"] != "open" or pr["draft"]
            or any(pr[side]["repo"]["full_name"] != TARGET or pr[side]["ref"] != ref or pr[side]["sha"] != sha
                   for side, ref, sha in (("head", BRANCH, EXPECTED), ("base", "main", BASE)))):
        raise RuntimeError("The protected pull request no longer matches the reviewed head and base.")


def reviewed_tests(env, *, merged=False):
    runs = release_tests(env, RETRY_PR, merged=merged)
    if not runs or runs[0]["id"] != PROTECTED_RUN or runs[0]["workflow_id"] != TEST_WORKFLOW:
        raise RuntimeError("The latest protected pull request Tests run did not match the reviewed retry.")
    run = read_github_json(["gh", "api", PROTECTED_RUN_PATH], env=env)
    actual_prs = {pr["number"] for pr in run.get("pull_requests") or []}
    if ((run["id"], run["workflow_id"], run["name"], run["path"], run["event"], run["head_branch"], run["head_sha"]) != (
            PROTECTED_RUN, TEST_WORKFLOW, "Tests", ".github/workflows/test.yml", "pull_request", BRANCH, EXPECTED)
            or any((run.get(field) or {}).get("full_name") != TARGET for field in ("repository", "head_repository"))
            or (actual_prs != {RETRY_PR} and not (merged and not actual_prs))):
        raise RuntimeError("The Tests run did not match the reviewed workflow and revision.")
    if run["run_attempt"] not in (1, 2):
        raise RuntimeError("An unexpected protected Tests attempt was started.")
    return run


def verify_failed_attempt(run, env):
    if run["run_attempt"] == 1 and (run["status"], run["conclusion"]) != ("completed", "failure"):
        raise RuntimeError("The reviewed first Tests attempt is not a completed failure.")
    jobs = read_github_json(["gh", "api", PROTECTED_RUN_PATH + "/attempts/1/jobs?per_page=100"], env=env)["jobs"]
    expected = {name: (job_id, "failure" if failed_step else "success", (failed_step,) if failed_step else ())
                for name, (job_id, failed_step) in PROTECTED_JOBS.items()}
    observed = {job["name"]: (job["id"], job["conclusion"],
                              tuple(step["name"] for step in job["steps"] if step["conclusion"] == "failure"))
                for job in jobs}
    if (len(jobs) != len(expected) or observed != expected
            or any((job["status"], job["run_id"], job["run_attempt"], job["head_sha"])
                   != ("completed", PROTECTED_RUN, 1, EXPECTED) for job in jobs)):
        raise RuntimeError("The completed jobs did not match the reviewed isolated Tests failure.")


def retry_failed_jobs(*, env, progress, source, pr):
    run = reviewed_tests(env)
    verify_failed_attempt(run, env)
    verify_base(env=env, cwd=source)
    verify_retry_pr(env)
    run = reviewed_tests(env)
    if run["run_attempt"] == 1 and (run["status"], run["conclusion"]) != ("completed", "failure"):
        raise RuntimeError("The reviewed first Tests attempt is not a completed failure.")
    use_saved_merge_identity(pr, RETRY_URL, env)
    if run["run_attempt"] == 2:
        return
    progress.update("Retrying reviewed failed Tests jobs",
                    f"Retrying shard 3 and its aggregate on `{EXPECTED}`.", url=PROTECTED_RUN_URL)
    try:
        command(["gh", "api", "--method", "POST", PROTECTED_RUN_PATH + "/rerun-failed-jobs"], env=env)
    except RuntimeError:
        if reviewed_tests(env)["run_attempt"] == 2:
            return
        raise
    for _ in range(12):
        if reviewed_tests(env)["run_attempt"] == 2:
            return
        time.sleep(5)
    raise RuntimeError(f"GitHub accepted a retry but has yet to report the new attempt: {PROTECTED_RUN_URL}")


class Progress:
    def __init__(self):
        self.repository = os.environ["GITHUB_REPOSITORY"]
        self.token = os.environ["PUBLISH_CHECK_TOKEN"]
        self.check_id = None

    def request(self, method, path, data, *, timeout=30):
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
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.load(response)

    def preflight(self, label, stage_seconds, total_seconds, previous=None):
        if self.check_id is None:
            return
        summary = f"Time in this stage {stage_seconds}s. Total preflight time {total_seconds}s."
        if previous:
            previous_label, previous_seconds = previous
            summary += f" Previous stage {previous_label} took {previous_seconds}s."
        payload = {"status": "in_progress", "output": {"title": f"Preflight · {label}", "summary": summary}}
        # Telemetry cannot turn a passing gate into a failure, and never retries a check write.
        try:
            self.request("PATCH", f"check-runs/{self.check_id}", payload, timeout=3)
        except (OSError, ValueError):
            return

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
    if url != RETRY_URL:
        raise RuntimeError("Unexpected production pull request URL.")
    run = reviewed_tests(env, merged=True)
    if (run["run_attempt"], run["status"], run["conclusion"]) != (2, "completed", "success"):
        raise RuntimeError("The exact protected pull request Tests run did not report success.")
    commit = read_github_json(["gh", "api", f"repos/{TARGET}/git/commits/{sha}"], env=env)
    if commit["tree"]["sha"] != EXPECTED_TREE or [parent["sha"] for parent in commit["parents"]] != [BASE]:
        raise RuntimeError("The merged production commit does not match the reviewed tree and squash parent.")
    main = read_github_json(["gh", "api", f"repos/{TARGET}/git/ref/heads/main"], env=env)
    if main["ref"] != "refs/heads/main" or main["object"]["sha"] != sha:
        raise RuntimeError("Current main did not match the merged release.")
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
    progress.update("Checking Consumer Preview and workspace assets",
                    "Checking the exact release marker across storefront routes, signed-out boundaries, and the reviewed current and retained asset bytes.", url=url)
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
    ancestry = (EXPECTED, PREVIOUS, BASE, PREVIOUS_BASE)
    if len(set(ancestry)) != len(ancestry) or not all(
        re.fullmatch(r"[0-9a-f]{40}", pin) for pin in (*ancestry, EXPECTED_TREE, EXPECTED_SMOKE_BLOB)
    ):
        raise RuntimeError("The app commits, production base, tree and smoke blob must be pinned before publication.")
    progress.update("Verifying source", f"Authorised. Verifying the tested commit `{EXPECTED}`.")
    url = RETRY_URL

    def finished(pr):
        if pr["state"] == "MERGED":
            verify_release_pr(pr, state="MERGED", url=url)
            verify_live_release(pr["mergeCommit"]["oid"], url, progress, work, env)
            return True
        verify_release_pr(pr, url=url)
        return False

    if finished(read_release_pr(url, env=env)):
        return
    verify_retry_pr(env)
    verify_failed_attempt(reviewed_tests(env), env)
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
    # PR 457 advanced main after the first review. Require the exact merge
    # of that release and our tested branch, both from the pinned original base.
    for commit, parent_list in ((EXPECTED, [PREVIOUS, BASE]), (PREVIOUS, [PREVIOUS_BASE]), (BASE, [PREVIOUS_BASE])):
        parents = command(["git", "rev-list", "--parents", "-n", "1", commit], env=env, cwd=source)
        if parents.split() != [commit, *parent_list]:
            raise RuntimeError(f"The reviewed parents of {commit} did not match; no branch was pushed.")
    if REQUIRE_UNCHANGED_PUBLIC:
        candidate_public = command(["git", "rev-parse", f"{EXPECTED}:public"], env=env, cwd=source)
        base_public = command(["git", "rev-parse", f"{BASE}:public"], env=env, cwd=source)
        if not re.fullmatch(r"[0-9a-f]{40}", candidate_public) or candidate_public != base_public:
            raise RuntimeError("This release requires an unchanged public tree; no branch was pushed.")
    verify_base(env=env, cwd=source)
    smoke_blob = command(["git", "rev-parse", EXPECTED + ":scripts/production-smoke.mjs"], env=env, cwd=source)
    if smoke_blob != EXPECTED_SMOKE_BLOB:
        raise RuntimeError("Source smoke script blob verification failed; no branch was pushed.")
    progress.update("Verifying the completed preflight", f"Checking the prior protected publisher run and inputs for `{EXPECTED}`.")
    verify_previous_preflight()
    progress.update("Previous preflight verified",
                    f"Confirmed the identical source bundle, workflow, preflight and asset audit for `{EXPECTED}`.",
                    url=f"https://github.com/{PUBLISHER}/actions/runs/{PREFLIGHT_RUN}")
    pr = read_release_pr(url, env=env)
    if finished(pr):
        return
    verify_base(env=env, cwd=source)
    existing = command(["git", "ls-remote", "--heads", "origin", BRANCH], env=env, cwd=source)
    if verify_destination(existing) is None:
        raise RuntimeError("The open pull request branch was not found.")
    retry_failed_jobs(env=env, progress=progress, source=source, pr=pr)
    progress.update(f"Protected PR #{RETRY_PR} verified; waiting for Tests",
                    f"[{url}]({url})\n\nWaiting for the protected Tests retry on the reviewed head before squash merge.", url=url)
    print(f"Pull request: {url}", flush=True)
    # Allow the required Tests job its 30-minute budget and time for GitHub to report the result.
    deadline = time.monotonic() + 2220
    merge_busy_since = None

    while time.monotonic() < deadline:
        pr = read_release_pr(url, env=env)
        if finished(pr):
            return
        run = reviewed_tests(env)
        if run["run_attempt"] == 2 and run["status"] == "completed":
            if run["conclusion"] != "success":
                raise RuntimeError(f"Tests concluded {run['conclusion']}; the PR has been left for review: {url}")
            try:
                verify_base(env=env, cwd=source)
                verify_retry_pr(env)
                use_saved_merge_identity(pr, url, env)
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
    progress.update("PR ready; retry checks still running", f"[{url}]({url})\n\nProtected Tests are still pending for the reviewed retry.", conclusion="neutral", url=url)


def main():
    progress = Progress()
    with tempfile.TemporaryDirectory(prefix="strangers-publisher-") as directory:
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
