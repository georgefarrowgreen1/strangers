# Strangers protected publisher

This release adds About Strangers to Admin Settings. It displays the loaded version and short build ID and can be found from both Admin search boxes. The publisher verifies the reviewed source commit, its production parent, source tree and smoke script. It runs an isolated preflight and opens a protected pull request in `strangerscoffee/StrangersRepo`. The protected Tests run must pass on the reviewed head before squash merge.

The preflight checks Admin Settings and release markers, search access and keyboard navigation, responsive Staff and Admin workflows, browser fixtures, and database migrations alongside the existing Payment Hub, Staff Rota, payroll and QuickBooks regressions. It checks TypeScript, the Worker build, public routes and reviewed bytes for current and retained assets. After Cloudflare Workers Builds completes, public GET requests verify the merged release marker, signed-out access boundaries and the asset digests.

For a future release, check both repositories for work in progress. Start from the most recent successful fresh pull request publisher, and pin the tested application commit, its current production parent, its tree and the smoke blob. Use a new release branch and the protected publisher workflow.
