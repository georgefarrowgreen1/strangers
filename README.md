# Strangers release publisher

This publisher carries the 7 December 2026 fix for delayed responses in the Wholesale announcement editor in Admin Settings. The source bundle identifies the reviewed commit and its production base. The workflow checks the bundle and runs the announcement API and browser tests in an isolated container with local fixtures before opening a protected pull request in `strangerscoffee/StrangersRepo`.

The workflow waits for the required Tests workflow before requesting a squash merge. It verifies that Cloudflare built the merged revision, then checks the Staff sign-in release marker, the changed raw and versioned Admin assets, and signed-out access to Admin and the announcement API.
