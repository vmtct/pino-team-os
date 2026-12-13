# PAP-1017 — Greenfield OPEN / Team release bridge (source only)

The existing Team release authority expects the retired Core release workflow. The
live Core is now the exact greenfield OPEN recovery #2412/run 48017446480. This
bridge is deliberately pinned to that immutable release and the live provider
readback. It does not infer a new release approval from the Core archive, nor
assert end-user postflight from the protected provider integrity receipt.

Do not use it to publish HO or to promote a different Team candidate. The
existing Team candidate db65bbf1 is 2,906 changed files from the live Team
83a5c09. Its HO admission is disabled and its Founder cohort is empty.
A separate exact Team release gate, risk-scoped regression and rollback plan
are required before promotion; HO remains disabled. A separate Founder-only
HO ingress admission must pin the actual Founder identity, route allowlist
and approved access perimeter. Never copy a Staging fixture or expose Core.
