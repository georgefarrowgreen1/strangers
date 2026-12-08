# Strangers protected publisher

This release keeps a Wholesale buyer basket review attached to the visit that started it and asks the buyer to review the remaining basket if a coffee has become unavailable. The publisher verifies the reviewed application commit, source tree and production parent, runs an isolated preflight, and opens a protected pull request in `strangerscoffee/StrangersRepo`. The protected Tests run must pass on the reviewed head before squash merge.

The preflight covers the packaged basket review, neighboring checkout flows, and the authenticated page and read-only catalogue routes with local fixtures. After the native Cloudflare Workers Build completes, public GET requests verify the Wholesale sign-in release marker, current and retained buyer assets, and signed-out ordering boundaries.
