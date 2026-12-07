# Strangers protected publisher

This publisher carries the consumer registration and password recovery focus update for 7 December 2026. The source bundle identifies the reviewed commit and its production base. The workflow builds and tests the storefront and Worker with local fixtures before opening a protected pull request in `strangerscoffee/StrangersRepo`. After merging, it checks the Cloudflare build, the consumer account, registration and recovery release markers, the changed raw and immutable account assets, and the signed-out route boundaries.
