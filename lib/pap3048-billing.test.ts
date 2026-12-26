import test from "node:test";
import assert from "node:assert/strict";
import { billingHostAllowed } from "./bo-billing-host";
import { decideHostBoundary } from "./host-boundary";
test("PAP-3048 Billing binds the exact environment and denies writes outside Staging", () => {
  const path = "/api/bo/billing/bill-table/center/00000000-0000-7000-8000-000000003048";
  const stage = new Request("https://bo.staging.pinohouse.art"+path);
  const prod = new Request("https://bo.pinohouse.art"+path);
  const env = { APP_ENV:"production", RELEASE_PROFILE:"team-production", CORE_PROFILE:"pino-core-production",
    RELEASE_ADMISSION:"enabled", BILLING_READ_ADMISSION:"enabled" };
  assert.ok(billingHostAllowed(stage,{APP_ENV:"staging"}));
  assert.ok(!billingHostAllowed(prod,{APP_ENV:"staging"}));
  assert.ok(!billingHostAllowed(stage,env));
  assert.ok(!billingHostAllowed(prod,{}));
  assert.ok(!billingHostAllowed(new Request(prod.url,{method:"POST"}),env));
  for (const key of Object.keys(env)) assert.ok(!billingHostAllowed(prod,{...env,[key]:""}));
  assert.ok(billingHostAllowed(prod,env));
  assert.equal(decideHostBoundary("bo.pinohouse.art",path).action,"not_found");
  assert.equal(decideHostBoundary("bo.pinohouse.art",path,"GET",true).action,"next");
});
