import {readFileSync} from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import {BILLS_REVIEW_HOST,BILLS_REVIEW_ACTOR,REVIEW_BILL_IDS,REVIEW_SUB_ID,reviewActor,reviewRoute,reviewPermissions,reviewRequested,subscriptionReviewQuery,reviewLocation} from "../app/bo/bills/bills-review-admission";
import {reviewRows,reviewOrigins,reviewRelations,reviewTarget,reviewSummary,reviewSubscription} from "../app/bo/bills/bills-review-fixture";
import {subscriptionBillItem} from "./bo-subscription-bill-match";
import {billDefinition,billQuery} from "../app/bo/bills/schema";
const BILLS_REVIEW_CENTER="01900000-0000-7000-8000-000000000001",second="01900000-0000-7000-8000-000000000002";
const env={APP_ENV:"staging",PAP2942_BILLS_M1_REVIEW:"enabled"},q={centerId:BILLS_REVIEW_CENTER,billReview:"pap2942"};
test("PAP-2942 strict M1B stage-only exact routes, actor and Center",()=>{
 assert.equal(reviewRequested({centerId:BILLS_REVIEW_CENTER}),false);
 assert.ok(reviewRoute("/bo/bills",BILLS_REVIEW_HOST,q,env));
 assert.ok(reviewRoute("/bo/bills",BILLS_REVIEW_HOST,{...q,record:REVIEW_BILL_IDS[0]},env));
 assert.ok(reviewRoute("/bo/bills",BILLS_REVIEW_HOST,{...q,record:REVIEW_BILL_IDS[0],view:"detail"},env));
 assert.equal(reviewRoute("/bo/bills",BILLS_REVIEW_HOST,{...q,view:"detail"},env),false);
 assert.ok(reviewRoute("/bo/subscriptions",BILLS_REVIEW_HOST,{...q,record:REVIEW_SUB_ID},env));
 for(const v of [{...q,record:"bad"},{...q,billReview:["pap2942","pap2942"]},{...q,centerId:"other"},{...q,unknown:"1"}])assert.equal(reviewRoute("/bo/bills",BILLS_REVIEW_HOST,v,env),false);
 assert.equal(reviewRoute("/bo/subscriptions",BILLS_REVIEW_HOST,q,env),false);
 assert.equal(reviewRoute("/bo/bills","ho.staging.pinohouse.art",q,env),false);
 assert.equal(reviewRoute("/bo/bills",BILLS_REVIEW_HOST,q,{...env,APP_ENV:"production"}),false);
 assert.equal(reviewRoute("/bo/bills",BILLS_REVIEW_HOST,q,{...env,PAP2942_BILLS_M1_REVIEW:"disabled"}),false);
 const actor={entitled:true,userId:BILLS_REVIEW_ACTOR,permissionKeys:reviewPermissions};
 assert.ok(reviewActor(actor));assert.equal(reviewActor({...actor,userId:"other"}),false);assert.equal(reviewActor({...actor,permissionKeys:["billing.view"]}),false);assert.equal(reviewActor({...actor,entitled:false}),false);
});
test("PAP-2942 typed fictional Bill states, exact reverse and nonlink masked targets, four audit properties",()=>{
 assert.deepEqual(reviewRows.map(r=>r.status),["OPEN","PARTIALLY_PAID","PAID","VOID"]);
 assert.equal(new Set(reviewRows.map(r=>r.id)).size,reviewRows.length);assert.deepEqual(new Set(Object.values(reviewOrigins)),new Set(["INDEPENDENT_SALE","ISSUED_DRAFT"]));assert.ok(reviewRows.every(r=>reviewOrigins[r.id]));
 const relations=reviewRelations(reviewSummary.bill.id)!;for(const cell of Object.values(relations).flat()){assert.ok(cell.target);assert.equal(reviewTarget(cell.target!)?.id,cell.target!.id)}
 assert.equal(reviewRelations(REVIEW_BILL_IDS[1]!),undefined);
 assert.equal(subscriptionBillItem(reviewSummary,reviewSubscription)?.id,reviewSummary.items[0]!.id);
 for(const f of ["createdAt","createdBy","updatedAt","updatedBy"]) {assert.ok(billDefinition.fields.some(x=>x.key===f&&x.readOnly));assert.ok(billQuery.visible.includes(f as never));assert.ok(billDefinition.drawer.sections.flatMap(x=>[...x.fields]).includes(f as never))}
 assert.deepEqual(billDefinition.capabilities,{read:"billing.view"});assert.deepEqual(billDefinition.actions,[]);
});

test("PAP-2942 School Bills review uses the same dedicated table handler as the native GET",()=>{
 const review=readFileSync("app/bo/bills/bills-review-admission.server.ts","utf8");
 const native=readFileSync("app/api/bo/billing/bill-table/center/[centerId]/route.ts","utf8");
 assert.ok(native.includes("handleBoBillTableRequest(request,"));
 const table=review.indexOf("if(url.pathname===billTable)return handleBoBillTableRequest(request,env)");
 assert.ok(table>=0 && table<review.indexOf("return handleBoOperationalReadRequest("));
});

test("PAP-2942 School Bills retains the review after canonical subscription redirect",()=>{
 const redirected={...q,module:"subscriptions",record:REVIEW_SUB_ID};
 const admitted=subscriptionReviewQuery(redirected);
 assert.ok(admitted && reviewRoute("/bo/subscriptions",BILLS_REVIEW_HOST,admitted,env));
 assert.equal(subscriptionReviewQuery({module:"subscriptions"}),null);
 assert.equal(subscriptionReviewQuery({...redirected,module:"students"}),null);
 assert.equal(subscriptionReviewQuery({...redirected,module:["subscriptions","subscriptions"]}),null);
 const extra=subscriptionReviewQuery({...redirected,unexpected:"1"});
 assert.ok(extra && !reviewRoute("/bo/subscriptions",BILLS_REVIEW_HOST,extra,env));
});

test("PAP-2942 BO School Bills client accepts the canonical Subscription redirect only for the exact review",()=>{
 const path="/bo/subscriptions";
 const u=new URL("https://"+BILLS_REVIEW_HOST+"/bo");
 u.search=new URLSearchParams({...q,record:REVIEW_SUB_ID,module:"subscriptions"}).toString();
 assert.ok(reviewLocation(path,u,BILLS_REVIEW_CENTER));
 assert.equal(reviewLocation(path,u,second),false);
 const alternate=new URL(u.href);
 alternate.searchParams.set("centerId",second);
 assert.ok(reviewLocation(path,alternate,second));
 assert.equal(reviewLocation(path,alternate,BILLS_REVIEW_CENTER),false);
 assert.equal(reviewLocation("/bo/bills",u,BILLS_REVIEW_CENTER),false);
 for(const [key,value] of [["module","students"],["record",REVIEW_BILL_IDS[0]!],["centerId","other"],["extra","1"]] as const){
  const invalid=new URL(u.href);
  invalid.searchParams.set(key,value);
  assert.equal(reviewLocation(path,invalid,BILLS_REVIEW_CENTER),false);
 }
 assert.equal(reviewLocation(path,new URL(u.href+"#other"),BILLS_REVIEW_CENTER),false);
 u.searchParams.append("module","subscriptions");
 assert.equal(reviewLocation(path,u,BILLS_REVIEW_CENTER),false);
});
