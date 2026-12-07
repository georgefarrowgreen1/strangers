# Strangers release publisher

This publisher carries the 7 December 2026 Staff Rota fix for correcting holiday awarded for extra hours. The source bundle identifies the reviewed commit and its production base. The workflow verifies the commit and tree, runs the holiday and rota API and browser preflight in an isolated container, and opens a protected pull request in `strangerscoffee/StrangersRepo`. It waits for the required Tests workflow before requesting a squash merge, then confirms the merged tree, Cloudflare build, Staff sign-in release marker and released Rota assets.

The separate Retail dev preview workflow manages the standalone shop preview.
