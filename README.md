# Strangers protected publisher

This release adds universal Admin search and refreshes the Admin and Staff workspaces. The publisher verifies the reviewed follow-up commit, the existing pull request head, the production parent, the source tree, and the smoke script. It runs an isolated preflight and fast-forwards protected pull request #436 in `strangerscoffee/StrangersRepo`. The protected Tests run must pass on the reviewed head before squash merge.

The preflight checks Admin search access and keyboard navigation, responsive Staff and Admin workflows, browser fixtures, and database migrations alongside the existing Payment Hub, Staff Rota, payroll and QuickBooks regressions. It checks TypeScript, the Worker build, public routes and reviewed bytes for current and retained assets. After Cloudflare Workers Builds completes, public GET requests verify the merged release marker, signed-out access boundaries and the asset digests.

For a future release, check both repositories for work in progress. Start from the most recent successful fresh pull request publisher, and pin the tested application commit, its current production parent, its tree and the smoke blob. Use a new release branch and the protected publisher workflow.
