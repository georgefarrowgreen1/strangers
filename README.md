# Strangers protected publisher

This release gives Admin a way to check and resolve unconfirmed QuickBooks invoice postings. The publisher verifies the reviewed application commit, source tree, production parent and smoke script, runs an isolated preflight, and opens a protected pull request in `strangerscoffee/StrangersRepo`. The protected Tests run must pass on the reviewed head before squash merge.

The preflight builds the reviewed browser assets, checks the Admin startup and invoice assets and the retained graph, then runs the QuickBooks export, automatic invoicing, browser and smoke tests, TypeScript and a Wrangler deployment dry run. After Cloudflare Workers Builds completes, public GET requests verify the merged release marker, signed-out access boundaries and reviewed bytes for the current and retained Admin invoice assets.

For a future release, check both repositories for work in progress. Start from the most recent successful fresh pull request publisher, and pin the tested application commit, its current production parent, its tree and the smoke blob. Use a new release branch and the protected publisher workflow.
