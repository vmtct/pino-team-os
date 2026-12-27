# Team Staging batch release

PAP-2922 Linear Controller selects the batch under PAP-2964 Team Batch CD pilot.
PAP-3112 CD Team V2 adds a one-shot i5 command to use after the exact current main CI passes.
Keep the existing Team writer lease and Core stability coordination through serving readback.

    node scripts/team-linear-release.mjs <Team-main-SHA> <validation-run-id> <Core-CD-run-id> <previous-Team-CD-run-id> <active-lease-id>

Dry run by default. Use the same arguments with --dispatch only for the selected release.
The last argument must match the entire active i5 Team lease. Never run from a PR checkout for a live release.
The latest Core Staging receipt must prove 100% traffic. Both protected pin timestamps must postdate that run.
This is a freshness filter. Only the guarded workflow can compare the actual approved values with live Core.
The command waits up to three 10-second intervals for independent admission, then stops. If the Core run changes, reselect.
No credentials or supplier approvals are written. The job repeats admission before mutation.
A later pin update requires a new Controller check. A timed-out dispatch leaves a local marker.
Reconcile the actual GitHub runs against the previous run ID before any further action.

Report WAITING_CORE and BLOCKED separately, keeping both in the denominator for GitHub failure rate.
Track Controller holds separately from dispatched CD. A successful run still requires serving readback and separate acceptance.
