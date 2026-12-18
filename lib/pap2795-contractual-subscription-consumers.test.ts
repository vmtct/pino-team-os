import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { boApi } from "./bo-api";
import type { BoSaleResult, BoSubscriptionContractualCompletion } from "./bo-model";

test("PAP-2795 Core contract keeps authoritative Sale snapshot separate from live catalog", async()=>{
  const original=globalThis.fetch;
  const contract={cadence:2,termWeeks:12 as const,plannedSessions:24,contractualStartsOn:"2026-12-14",contractualEndsOn:"2027-03-07"};
  const fresh={subscriptionId:"subscription-a",productPlan:{cadence:3,termWeeks:24,purchasedUnits:72},purchasedUnits:null,saleContract:contract,contractualStartsOn:contract.contractualStartsOn,contractualEndsOn:contract.contractualEndsOn,bill:{},billItem:{}};
  const {saleContract: originalContract, ...legacyFields}=fresh;
  assert.deepEqual(originalContract,contract);
  const old={...legacyFields,purchasedUnits:24};
  const payloads=[fresh,old];
  const calls:string[]=[];
  globalThis.fetch=async(input,init)=>{calls.push(String(input));assert.equal(new Headers(init?.headers).get("idempotency-key"),"sale-key");return Response.json({data:payloads.shift()});};
  try{
    const body={payerParentUserId:"parent",studentProfileId:"student",pathProgramId:"path",centerId:"center",productPlanId:"plan",contractualStartsOn:"2026-12-14"};
    const actual:BoSaleResult=await boApi.createBillingSale(body,"sale-key");
    assert.equal(actual.purchasedUnits,null);assert.deepEqual(actual.saleContract,contract);assert.equal(actual.productPlan.cadence,3);
    const legacy=await boApi.createBillingSale(body,"sale-key");assert.equal(legacy.purchasedUnits,24);assert.equal(legacy.saleContract,undefined);
    assert.deepEqual(calls,["/api/bo/billing/sales","/api/bo/billing/sales"]);
  }finally{globalThis.fetch=original;}
});

test("PAP-2795 completion read retains contractual provenance without inventing balance",async()=>{
  const contractual:BoSubscriptionContractualCompletion={status:"CONTRACTUAL",subscriptionId:"sub",contractualEndsOn:"2027-03-07",calculatedAt:"2026-12-14T00:00:00.000Z",provenance:"SUBSCRIPTION_CONTRACTUAL_END"};
  const missing:BoSubscriptionContractualCompletion={status:"UNAVAILABLE",subscriptionId:"sub",reason:"CONTRACTUAL_END_UNKNOWN",calculatedAt:"2026-12-14T00:00:00.000Z"};
  const original=globalThis.fetch,payloads=[contractual,missing];
  globalThis.fetch=async()=>Response.json({data:payloads.shift()});
  try{for(const expected of [contractual,missing]){const result=await boApi.subscriptionProjectedCompletion("sub","2026-12-14T00:00:00.000Z");assert.deepEqual(result,expected);assert.equal(Object.hasOwn(result,"remainingUnits"),false);}}finally{globalThis.fetch=original;}
});

test("PAP-2795 legacy Specialty display does not expose regular unit balances or alter independent allocation guard",async()=>{
  const workspace=await readFile("app/bo/subscriptions/SpecialtyWorkspace.tsx","utf8"),billing=await readFile("app/bo/subscriptions/BillingWorkspace.tsx","utf8");
  assert.doesNotMatch(workspace,/effectiveAvailableUnits|sourceAvailableUnits/);
  assert.match(workspace,/allocation\.remainingUnits<=0/);
  assert.match(workspace,/decision\.allowed/);
  assert.doesNotMatch(billing,/purchasedUnits:\s*plan\.purchasedUnits/);
  assert.doesNotMatch(billing,/purchasedUnits|resumePendingRegistration|createBillingSale|deferActivation/);
});
