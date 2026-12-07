# Strangers release publisher

This publisher carries the 7 December 2026 Admin Insights fix for QuickBooks report selection. The source bundle identifies the reviewed commit and its production base. The workflow verifies the commit and tree, runs the Insights preflight in an isolated container with local fixtures, and opens a protected pull request in `strangerscoffee/StrangersRepo`. It waits for the required Tests workflow before requesting a squash merge, then verifies the merged tree, Cloudflare build, Staff sign-in release marker, released Insights assets and Admin sign-in boundary.

The separate Retail dev preview workflow manages the standalone shop preview.
