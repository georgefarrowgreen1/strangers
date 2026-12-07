# Strangers release publisher

This publisher carries the 7 December 2026 consumer storefront fix for cart focus after a stock refresh. The source bundle identifies the reviewed commit and its production base. The workflow verifies the commit and tree, runs the storefront preflight in an isolated container with local fixtures, and opens a protected pull request in `strangerscoffee/StrangersRepo`. It waits for the required Tests workflow before requesting a squash merge, then verifies the merged tree, the Cloudflare build, the coffee catalogue and Tasting Flight release markers, and the raw and versioned storefront assets at `preview.staffstrangerscoffee.com`.

The separate Retail dev preview workflow manages the standalone shop demo on `workers.dev`.
