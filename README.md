# Strangers release publisher

This publisher carries the 7 December 2026 Wholesale Order again fix. The source bundle identifies the reviewed commit and its production base. The workflow verifies both, runs the Wholesale API and browser preflight in an isolated container, and opens a protected pull request in `strangerscoffee/StrangersRepo`. It waits for the required Tests workflow before requesting a squash merge, then checks the Cloudflare build, public routes and released buyer script.

The separate Retail dev preview workflow manages the standalone shop preview.
