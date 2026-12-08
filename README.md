# Strangers protected publisher

This release refreshes Wholesale My orders on reopening and prevents a late invoice-visibility response from interrupting a new buyer session. The publisher verifies the application commit, its tree, and its production parent, then runs an isolated preflight and opens a protected pull request in `strangerscoffee/StrangersRepo`. The required Tests workflow must succeed before squash merge.

The preflight verifies the buyer and shared session scripts served by the local Wholesale Worker and runs the browser regression suites for history, invoice access, and session verification. Production checks verify the Cloudflare revision, public Wholesale sign-in release marker, SHA-256 digests of the raw and immutable scripts, and signed-out order boundaries.
