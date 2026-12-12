# Strangers deployment reporting

Every AI assistant deploying Strangers must include the verified live `Version YYYY.MM.DD.HHMM · Build abcdef12` in its final deployment update. Copy it from the protected publisher's verified success check or Actions summary after all production checks pass.

The version is the UTC committer date and minute of the merged revision served in production. The build is that revision's first eight lowercase hexadecimal digits. If production verification is pending or fails, report the current status and the relevant PR or run. Report the version when live verification succeeds.
