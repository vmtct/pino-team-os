# PAP-2624 / PAP-2733 / PAP-3153 - Team OS Quote transition

Founder architecture decision 2026-12-28. Native TOS/BO operator use in pino-team-os;
HO oversight stays in pino-founder under PAP-2995. Core owns authenticated per-action
ACL, staff/shift/Center/CRM and domain truth. Public IAP viewer remains narrow bearer
link. Do not restart PAP-2823 for this feature. Existing Founder operator path remains
until separately qualified cutover. No duplicate writable store or pricing engine.

Source audit (Team main 56b9ec0af58fd3271c72fc4fc0716d2ff504b744):
- Actual canonical app/tos/[[...segments]]/page.tsx imports TosVNextIntegrationClient.
- Existing TosVNextShiftLead.tsx uses real duty context and current leader handoff;
  lib/tos-vnext-shift-lead.ts has SHIFT_LEAD_STATION_WIDE_WRITES_ADMITTED=false.
- Existing native frame is phone-oriented. Desktop expansion is a new native M1A
  revision; cannot count the previous IAP 510px wizard as native Team Gate1A.
- Do not toggle the station-wide admission constant or reuse handoff permission
  as quote permission. Preserve mobile and checkout.
- Core source ba6d4f003828c744827e8939dbda16b5fc825be0 registry query quote found no
  selected contract. Inspect actual dispatch and reuse existing CRM/workforce
  contracts before designing new quote endpoints.
- Founder pinned policy 793289687904e539ed8661c9b71f72eb2dac722c; qualification
  script extracts exact Git objects into temporary isolated storage, verifies 6
  policy hashes and runs original policy/lifecycle tests. No production bundle
  includes this script or a second copy of policy. No pricing logic rewritten.
- Prior isolated Founder contract 485bf41abf8b48d739b6da6cb2d736b1a9c137e8 remains
  reference for Core scope/recipient negative cases; not a runtime admission.

Delivery sequence:
1. Native desktop TOS M1A (actual serving pin, reuse TOS shell/DS + 510px conditional
   wizard, read-only fixtures and video; separate BO TDD review). Real Core not called
   by synthetic review. No new production route or bypass.
2. Core-backed action contract, using authoritative active Shift Leader/open session
   or BO Manager center assignment and HO Founder privileges. Atomic center filters,
   idempotency, actor audit, recipient association; no automatic CRM creation.
3. Decide migration mechanics for the versioned quote domain/service and sole
   canonical policy artifact; re-use exact original policy and existing snapshots.
   No duplicate live stores, no changes to parent link/token/expiry; preserve existing
   Founder quotes, rollback and recovery. Keep gates for retention, PII, finance,
   consent, AC-first and MyTime/PH/LP consultation-only.
4. Staging native integrated G4: two synthetic Centers, denial across Centers,
   shift change/checkout/offboarding, same-Center handoff, retry, public viewer
   expiry/revoke and snapshot parity. Explicit Gate1A/1B and commercial gates.

## 2026-12-28 - isolated i3 native Quote review
- Dev-only route http://127.0.0.1:13147/prototype/tos-vnext-integration?review=shift-lead-quote, explicit local flag and loopback-only middleware gate. Canonical authenticated TOS untouched; native shared frame/header/cards/buttons/fields; no fake Core grants.
- Four recipient cases, 510px drawer, draft reopen in current browser session, AC first course fixture snapshots (258 combinations from original familyQuote; checked source files had no diff against 793289687904e539ed8661c9b71f72eb2dac722c), PH/LP/MyTime consultation-only. No public link or real CRM writes. Duty overview is a synthetic placeholder, not real runtime; not Gate 1A approval.
- Playwright Chrome 1280x800 PASS four cases, width, quote snapshot, MyTime, invalid input, draft resume; recording/screenshots D:\pino-private-evidence\PAP2733-Team-Quote-M1A. Typecheck pre-final polish PASS; rerun in progress.
- NEXT: inspect recording; tighten identity per Core contract, actual native ShiftLead integration on serving pin and full catalogue/recipient cases; submit M1A for Founder. No shared deployment, no CD.
## 2026-12-28 - PAP-944 Shift Lead Workspace expansion (M1A pending)
- Founder az to complete local workspace; native route `/tos/shift-lead` at http://127.0.0.1:13147/tos/shift-lead with explicit server-side local development fixture and exact loopback boundary. Old quote query route retired (404); unexpected query 404; actual authenticated runtime still renders LiveDutyBoard unchanged. No authority or production route admission added.
- Staging base 56b9ec0af58fd3271c72fc4fc0716d2ff504b744 verified latest guarded Team CD 52283825299 PASS. Native frame/header/D S cards/fields/buttons/status shared, actual Trưởng Ca component extended. Synthetic sample data only; ten areas: overview, staff, classes, reception, contacts, requests, checklists, incidents, quotes, handoff. Search, detail, notes/assignment, intake, local audit, contact quote prefill, quote lifecycle sample, handoff blocker + note. No actual check-in/open class or Core mutation, no real quote send, no public link, no fake grant. Data stays in browser session; AC snapshot only, PH/LP/MyTime consultation; all draft and operational writes are sample-only. Blocking requests/checks/incidents is a proposed UX rule, not Core contract; real Core gate remains authoritative. No station-wide authority inferred.
- QA Chrome 1280x800 visual reviewed overview/contact/quote drawer; two reruns PASS workspace and four quote cases; 53/53 targeted regression, typecheck PASS; zero network writes in workspace journey. On local route canonical 200, previous selector 404, unexpected query 404. Private i3 recording verified playback 1280x800 16s SHA256 01A3E5C68C963F8102940383CC51D80128EBCDFD6C2AAFD61EC1EB56D852958A, D:\pino-private-evidence\PAP944-ShiftLead-Workspace-M1A\ShiftLead-Workspace-M1A.webm. Gate1A pending exact revision; no push, merge, CD or shared QA lock.
- NEXT exact Founder Gate1A; then M1B native canonical ACL and desktop entrance, contract registry + authoritative shift/Center/recipient contracts (PAP-2733/PAP-3153), real Core quote lifecycle/minimum permissions and integrated negative ACL. No Production.