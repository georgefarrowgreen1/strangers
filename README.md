# Strangers protected publisher

This release refreshes Wholesale My orders on reopening, protects a new buyer session from a late invoice-visibility response, and stabilizes the phone editor after SEO updates. The publisher verifies the two application commits and the production base, runs an isolated preflight, and updates protected PR #398 in `strangerscoffee/StrangersRepo`. The required Tests workflow must succeed on the revised head before squash merge.

The preflight checks the reviewed buyer and editor assets and runs the browser regression suites for Wholesale history, invoice access, session verification, and Consumer SEO. Production checks verify the Cloudflare revision, public Wholesale sign-in release marker, SHA-256 digests of the raw and immutable assets, and signed-out boundaries.
