# Strangers protected publisher

This release keeps Rota absence reviews attached to the request the manager chose. The publisher verifies the reviewed application commit, source tree and production parent, runs an isolated preflight, and opens a protected pull request in `strangerscoffee/StrangersRepo`. The protected Tests run must pass on the reviewed head before squash merge.

The preflight checks the packaged Rota modules, the signed-in loader and signed-out boundaries using local fixtures. After the native Cloudflare Workers Build completes, the production check uses GET requests to verify the Staff release marker, current and retained Rota assets, and absence request access boundaries.
