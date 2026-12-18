import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isOperationalReadPath } from "./bo-read-handler";
import { isAllowedPostPath } from "./bo-write-handler";
import { BO_HOSTNAME, decideHostBoundary } from "./host-boundary";

const id = "01999999-9999-7999-8999-999999999999";
const read = (path: string) => readFile(path, "utf8");

test("Billing BO facade exposes only canonical Core billing paths", () => {
  assert.equal(isOperationalReadPath("billing/product-plans"), true);
  assert.equal(isOperationalReadPath(`billing/bills/${id}`), true);
  assert.equal(isOperationalReadPath("billing/bills/not-a-canonical-id"), false);
  assert.equal(isOperationalReadPath("policies/delivery/future_reservation.v1/stream"), true);
  assert.equal(isOperationalReadPath("policies/delivery/future_reservation.v1/effective"), true);
  for (const path of [
    "billing/sales",
    `billing/bills/${id}/transactions`,
    `billing/bills/${id}/void`,
    `billing/transactions/${id}/void`,
    "enrollments/bulk-preflight",
    "enrollments/bulk-place",
    "policies/delivery/future_reservation.v1/versions",
    "policies/delivery/future_reservation.v1/versions/" + id + "/publish",
  ]) assert.equal(isAllowedPostPath(path), true, path);
  assert.equal(isAllowedPostPath("billing/product-plans"), false);
  assert.equal(isAllowedPostPath("billing/product-plans/"+id+"/configure"), false);
  for (const method of ["GET","POST","PATCH"]) assert.deepEqual(decideHostBoundary(BO_HOSTNAME,"/api/bo/billing/product-plans/"+id+"/configure",method),{action:"not_found"});
  assert.equal(isAllowedPostPath(`billing/product-plans/${id}`), false);
  assert.equal(isAllowedPostPath(`billing/bills/${id}/delete`), false);
  for (const path of [
    "/api/bo/billing/product-plans",
    "/api/bo/billing/sales",
    `/api/bo/billing/bills/${id}`,
    `/api/bo/billing/bills/${id}/transactions`,
    `/api/bo/billing/bills/${id}/void`,
    `/api/bo/billing/transactions/${id}/void`,
  ]) assert.deepEqual(decideHostBoundary(BO_HOSTNAME, path), { action: "next" }, path);
  assert.deepEqual(decideHostBoundary(BO_HOSTNAME, "/api/bo/billing/bills/not-a-canonical-id"), { action: "not_found" });
});

test("Subscriptions mounts Product Plan, sale, Bill and Payment presentation", async () => {
  const [view, billing, api, model, writeHandler] = await Promise.all([
    read("app/bo/subscriptions/BoSubscriptionsView.tsx"),
    read("app/bo/subscriptions/BillingWorkspace.tsx"),
    read("lib/bo-api.ts"),
    read("lib/bo-model.ts"),
    read("lib/bo-write-handler.ts"),
  ]);
  assert.match(view, /import \{ BillingWorkspace, type BillingReplayState \}/);
  assert.match(view, /<BillingWorkspace lifecycle=\{data\} paths=\{props\.catalog\.paths\} classes=\{props\.catalog\.classes\} onChanged=\{props\.onChanged\}/);
  assert.match(view, /replayState=\{props\.billingReplay\} setReplayState=\{props\.setBillingReplay\}/);
  assert.ok(billing.includes("plans.map(plan => <article key={plan.id}"));
  assert.ok(billing.includes("productPlanLookupLabel(plan, plans)"));
  assert.doesNotMatch(billing, /boApi\.updateBillingProductPlan|void configure\(plan\)/);
  assert.doesNotMatch(billing, /boApi\.createBillingSale|createOnly|deferActivation|finalizeRegistration/);
  assert.match(billing, /boApi\.billingBill/);
  assert.match(billing, /boApi\.recordBillingTransaction/);
  assert.match(billing, /"PAYMENT"/);
  assert.match(billing, /"REFUND"/);
  assert.match(api, /billingProductPlans:/);
  // Shared legacy client declaration is inert: no BO UI caller, ingress or transport remains.
  assert.match(api, /billingProductPlans/);
  assert.doesNotMatch(writeHandler, /BILLING_PLAN_CONFIG_PATH/);
  assert.match(api, /createBillingSale: \(body: \{[^}]*centerId: string/);
  assert.match(api, /recordBillingTransaction:/);
  assert.match(api, /preflightBulkEnrollments:/);
  assert.match(api, /placeBulkEnrollments:/);
  assert.match(api, /deliveryTopology: item\.deliveryTopology/);
  assert.match(api, /defaultParticipationMinutes: item\.defaultParticipationMinutes/);
  assert.match(model, /deliveryTopology: "FIXED_COHORT" \| "FLEXIBLE_STUDIO" \| "OVERLAPPING_COHORT"/);
  assert.match(model, /contractualStartsOn: string \| null/);
  assert.match(model, /export interface BoBillSummary/);
  assert.match(view, /Contract starts <b>\{sub\.contractualStartsOn \?\? "—"\}<\/b>/);
  assert.match(writeHandler, /BILLING_SALE_PATH \|\| BILLING_TRANSACTION_PATH\.test\(path\)/);

  const drawer=await read("app/bo/subscriptions/SubscriptionCreateDrawer.tsx");
  assert.match(drawer,/boApi\.createBillingSale\(attempt\.body,attempt\.key\)/);
  assert.match(drawer,/buildIndependentSaleBody\(/);
  assert.doesNotMatch(drawer,/placeBulkEnrollments|activateSubscription|finalizeRegistration|deferActivation:\s*true/);
});

test("Billing presentation keeps financial truth in Core and retries exact sale/payment commands", async () => {
  const billing = await read("app/bo/subscriptions/BillingWorkspace.tsx");
  assert.match(billing, /idempotencyKey: crypto\.randomUUID\(\)/);
  assert.match(billing, /attempt\.action\(attempt\.idempotencyKey\)/);
  assert.match(billing, /Retry exact command/);
  assert.match(billing, /const transactionBody = \{/);
  assert.match(billing, /recordBillingTransaction\(billId, transactionBody, idempotencyKey\)/);
  const transactionCallback = billing.slice(billing.indexOf("await runReplay(`${kind}:${billId}`"), billing.indexOf("return <section", billing.indexOf("await runReplay(`${kind}:${billId}`")));
  assert.doesNotMatch(transactionCallback, /occurredAt: new Date/);
  const drawer=await read("app/bo/subscriptions/SubscriptionCreateDrawer.tsx");
  assert.match(drawer,/contractualStartsOn:startsOn,contractualEndsOn:contractEndsOn/);
  assert.match(drawer,/attempted\.current/);
  assert.match(drawer,/boApi\.createBillingSale\(attempt\.body,attempt\.key\)/);
  assert.doesNotMatch(billing,/purchasedUnits|createBillingSale|deferActivation|placeBulkEnrollments/);
  assert.match(billing, /summary\.paymentState/);
  assert.doesNotMatch(billing, /paymentState\s*=(?!=)|balanceMinor\s*=(?!=)|netAmountMinor\s*=(?!=)/);
});


test("Billing replay authority survives lifecycle remount and freezes payment fingerprints", async () => {
  const [view, billing, host] = await Promise.all([
    read("app/bo/subscriptions/BoSubscriptionsView.tsx"),
    read("app/bo/subscriptions/BillingWorkspace.tsx"),
    read("lib/host-boundary.ts"),
  ]);
  assert.match(view, /const \[billingReplay, setBillingReplay\] = useState<BillingReplayState>/);
  assert.match(view, /pendingAttempt \|\| billingReplay\.pending \|\| billingReplay\.busy/);
  assert.match(view, /blocked=\{Boolean\(commandState\.busy \|\| pendingAttempt \|\| billingReplay\.busy \|\| billingReplay\.pending\)\}/);
  assert.match(billing, /const transactionBody = \{/);
  assert.match(billing, /occurredAt: new Date\(\)\.toISOString\(\)/);
  assert.match(billing, /recordBillingTransaction\(billId, transactionBody, idempotencyKey\)/);
  assert.doesNotMatch(billing, /recordBillingTransaction\(billId, \{[\s\S]{0,180}occurredAt: new Date/);
  assert.match(host, /api\\\/bo\\\/billing\\\/product-plans/);
  assert.match(host, /api\\\/bo\\\/billing\\\/bills/);
});

test("PAP-2795 eliminates the placement-gated registration writer rather than hiding it", async () => {
  const [billing,drawer,native]=await Promise.all([read("app/bo/subscriptions/BillingWorkspace.tsx"),read("app/bo/subscriptions/SubscriptionCreateDrawer.tsx"),read("app/bo/subscriptions/SubscriptionDirectoryDsa.tsx")]);
  assert.doesNotMatch(billing,/createOnly|submitRegistration|finalizeRegistration|resumePendingRegistration|retryPlacement|deferActivation|createBillingSale|placeBulkEnrollments|activateSubscription/);
  assert.match(billing,/billingProductPlans\(/);
  assert.match(billing,/billingBill\(billId\)/);
  assert.match(billing,/recordBillingTransaction\(billId, transactionBody, idempotencyKey\)/);
  assert.match(drawer,/buildIndependentSaleBody\(/);
  assert.match(drawer,/boApi\.createBillingSale\(attempt\.body,attempt\.key\)/);
  assert.doesNotMatch(drawer,/deferActivation:\s*true|placeBulkEnrollments|activateSubscription/);
  assert.match(native,/<SubscriptionCreateDrawer/);
});

test("JCS-03 neutralization closes operational placement and preserves commercial history surfaces", async () => {
  const [view, api, writeHandler, host] = await Promise.all([
    read("app/bo/subscriptions/BoSubscriptionsView.tsx"),
    read("lib/bo-api.ts"),
    read("lib/bo-write-handler.ts"),
    read("lib/host-boundary.ts"),
  ]);
  assert.match(view, /async function neutralize/);
  assert.match(view, /releaseLocalDate = window\.prompt/);
  assert.match(view, /boApi\.neutralizeSubscription\(subscription\.id, body, idempotencyKey\)/);
  assert.match(view, /Huỷ & giải phóng placement/);
  assert.match(view, /lịch sử Bill\/Payment được giữ nguyên/);
  assert.match(view, /sub\.lifecycle === "ACTIVE" \? entry\.enrollments\.filter\(isCurrentEnrollment\) : \[\]/);
  assert.match(api, /neutralizeSubscription:/);
  assert.match(api, /subscriptions\/\$\{encodeURIComponent\(subscriptionId\)\}\/neutralize/);
  assert.match(writeHandler, /SUBSCRIPTION_NEUTRALIZE_PATH/);
  assert.match(writeHandler, /SUBSCRIPTION_NEUTRALIZE_PATH\.test\(path\).*&& !idempotencyKey/);
  assert.match(host, /cancel\|neutralize\|service-grants/);
  assert.equal(isAllowedPostPath(`subscriptions/${id}/neutralize`), true);
  assert.deepEqual(decideHostBoundary(BO_HOSTNAME, `/api/bo/subscriptions/${id}/neutralize`), { action: "next" });
});
