# Strangers release publisher

This publisher carries the 7 December 2026 interface review for Staff, Admin, Rota, Trade and branded retail. The source bundle identifies the reviewed commit and its production base. The workflow verifies both, runs the browser preflight in an isolated container, and opens a protected pull request in `strangerscoffee/StrangersRepo`. It waits for the required Tests workflow before requesting a squash merge, then checks the Cloudflare build and public routes.

The separate Retail dev preview workflow manages the standalone shop preview. The branded retail app in this release ships with the main Worker.
