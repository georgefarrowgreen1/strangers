# Strangers protected publisher

This release updates the shared production smoke check to follow propagation of a verified Cloudflare deployment. The publisher verifies the reviewed application commit, source tree, production parent and smoke script, runs an isolated preflight, and opens a protected pull request in `strangerscoffee/StrangersRepo`. The protected Tests run must pass on the reviewed head before squash merge.

The preflight builds the unchanged browser asset graph, checks the public routes against a local Worker fixture, and runs smoke regressions, TypeScript and a Wrangler deployment dry run. After Cloudflare Workers Builds completes, public GET requests verify the new release marker and route boundaries, linked assets, and reviewed bytes from the current and retained asset graphs.

This publisher revision is scoped to the post-merge Tests run for #405. It can retry only the reviewed browser shard and its dependent gate on attempt 1. It follows an existing attempt 2 through completion and repeats the normal live checks after Tests pass.
