# Strangers protected publisher

This release preserves edits made in Admin Customers → Campaigns → Segments while a new segment is being saved and prevents a retry from creating a duplicate after an interrupted response. The publisher verifies the reviewed source commit and tree against the production base, runs an isolated preflight, then opens a protected pull request in `strangerscoffee/StrangersRepo`. The required Tests workflow must succeed before squash merge.

The preflight checks the built CRM script and stylesheet and the graph served by a signed-in local Admin fixture. Production checks use GET requests to verify the Cloudflare revision, the public staff sign-in release marker, the raw and immutable CRM script and stylesheet URLs, and the signed-out page and API boundaries.
