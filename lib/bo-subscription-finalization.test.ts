import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validateRegistrationDates,existingRegistrationPlacements} from "./bo-subscription-finalization";
test("PAP-1100 placement must match contractual range",()=>{
 assert.equal(validateRegistrationDates("2026-10-28","2026-10-28","2027-01-24"),null);
 assert.notEqual(validateRegistrationDates("2026-11-01","2026-10-28","2027-01-24"),null);
 assert.notEqual(validateRegistrationDates("2026-10-28","2027-01-25","2027-01-24"),null);
});
test("PAP-1100 resume uses active Core enrollment facts",()=>{
 const rows=[{runningClassId:"A",effectiveFromLocalDate:"2026-10-01",effectiveUntilExclusiveLocalDate:"2026-11-01"},{runningClassId:"B",effectiveFromLocalDate:"2026-11-01",effectiveUntilExclusiveLocalDate:null}];
 assert.deepEqual(existingRegistrationPlacements(rows,"2026-11-01",new Set(["A","B"])),["B"]);
});
test("PAP-1100 no manual activation in Enrollment or independent Sale",()=>{
 const tab=readFileSync("app/bo/subscriptions/BoSubscriptionEnrollmentTab.tsx","utf8");
 const billing=readFileSync("app/bo/subscriptions/BillingWorkspace.tsx","utf8");
 assert.doesNotMatch(tab,/activateSubscription|Kích hoạt|action==="activate"/);
 const drawer=readFileSync("app/bo/subscriptions/SubscriptionCreateDrawer.tsx","utf8");
 assert.doesNotMatch(billing,/deferActivation|subscriptionPlacement|finalizeRegistration|activateSubscription/);
 assert.match(drawer,/boApi\.createBillingSale\(attempt\.body,attempt\.key\)/);
 assert.doesNotMatch(drawer,/deferActivation:\s*true|activateSubscription|placeBulkEnrollments/);
});

test("PAP-2793 retired renewal Draft cannot be completed through the legacy UI",()=>{
 const view=readFileSync("app/bo/subscriptions/BoSubscriptionsView.tsx","utf8");
 const api=readFileSync("lib/bo-api.ts","utf8");
 const billing=readFileSync("app/bo/subscriptions/BillingWorkspace.tsx","utf8");
 assert.doesNotMatch(view,/finishRenewal|predecessorSubscriptionId|boApi\.(?:renewSubscription|activateSubscription)|Hoàn tất gia hạn/);
 assert.match(api,/renewSubscription:/); // Legacy API retained until M2 coordinated cutover.
 assert.doesNotMatch(billing,/ensureActivation|resumePendingRegistration|createOnly|finalizeRegistration/); // Legacy writer removed, original Core receipts remain.
});
