# Strangers protected publisher

This release adds Prepare week to Staff Rota, including recurring shifts, holiday cover and recorded-hours review. The publisher verifies the reviewed application commit, source tree, production parent and smoke script, runs an isolated preflight, and opens a protected pull request in `strangerscoffee/StrangersRepo`. The protected Tests run must pass on the reviewed head before squash merge.

The preflight checks Staff Rota preparation, migration and browser fixtures alongside the existing QuickBooks regressions. It checks TypeScript, the Worker build, public routes and reviewed bytes for the current and retained Staff Rota and Admin invoice assets. After Cloudflare Workers Builds completes, public GET requests verify the merged release marker, signed-out access boundaries and the asset digests.

For a future release, check both repositories for work in progress. Start from the most recent successful fresh pull request publisher, and pin the tested application commit, its current production parent, its tree and the smoke blob. Use a new release branch and the protected publisher workflow.
