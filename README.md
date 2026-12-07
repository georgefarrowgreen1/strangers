# Strangers release publisher

This publisher carries the 7 December 2026 Staff Kitchen Diary history and cleaning fixes. The source bundle identifies the reviewed commit and its production base. The workflow checks the bundle and runs the diary records preflight in an isolated container with local fixtures before opening a protected pull request in `strangerscoffee/StrangersRepo`.

The workflow waits for the required Tests workflow before requesting a squash merge. It verifies that Cloudflare built the merged revision and checks the Staff sign-in release marker, the changed raw and versioned diary assets, and the signed-out diary and API boundaries using GET requests.
