# Strangers protected publisher

This release preserves edits made in Admin Customers → Campaigns → Segments while a new segment is being saved and prevents a retry from creating a duplicate after an interrupted response. Rota keeps keyboard focus on the offer action and holds incoming suggestions until a pointer press ends. The publisher verifies the reviewed source commit and tree against the production base, runs an isolated preflight, then resumes protected pull request #397 at the reviewed head in `strangerscoffee/StrangersRepo`. The required Tests workflow must succeed before squash merge.

The preflight checks the built CRM script and stylesheet, the Rota planner module graph, and both loaders served by a signed-in local Worker fixture. Production checks use GET requests to verify the Cloudflare revision, the public staff sign-in release marker, the raw and immutable CRM and Rota asset URLs, and the signed-out page and API boundaries.
