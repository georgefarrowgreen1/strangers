# Strangers protected publisher

This release lets an admin confirm the next available invoice number for an eligible Live QuickBooks conflict. The publisher verifies the reviewed application tree and its production parent, runs an isolated preflight, and opens a protected pull request in `strangerscoffee/StrangersRepo`. The required Tests workflow must pass before squash merge.

The preflight uses simulated QuickBooks data to check number allocation, invoice totals, customer ownership, and the original invoice reference. The production check uses GET requests for the release marker, reviewed current and retained assets, and the signed-out correction review route.
