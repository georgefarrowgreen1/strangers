# Strangers protected publisher

This release enforces invoice ownership in buyer history and CRM billing, checks current Staff and Admin permissions at protected writes, and scopes QuickBooks webhook and accounting work to the current connection. The publisher verifies the fixture amendment and its parent, the source tree, production base and smoke script, runs an isolated preflight, and updates the reviewed branch for PR #407 in `strangerscoffee/StrangersRepo`. The protected Tests run must pass on the amended head before squash merge.

The preflight runs local invoice, CRM, dispatch, Staff session and QuickBooks fixtures, builds the browser assets, checks public routes against a local Worker fixture, and runs smoke regressions, TypeScript and a Wrangler deployment dry run. After Cloudflare Workers Builds completes, public GET requests verify the new release marker and route boundaries, linked assets, and reviewed bytes from the current and retained asset graphs.

For a future release, check both repositories for work in progress. Start from the most recent successful fresh pull request publisher, and pin the tested application commit, its current production parent, its tree and the smoke blob. Use a new release branch and the protected publisher workflow.
