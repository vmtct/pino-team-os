import test from "node:test";
import assert from "node:assert/strict";
import {handleBoTimekeepingEvidenceList} from "./bo-timekeeping-evidence-list-handler";
import {BO_STAGING_HOSTNAME} from "./host-boundary";
import type {BoAccessRequest,BoAccessCoreBinding} from "./bo-core";
const center="01912345-6789-7abc-8def-0123456789ad",session="01912345-6789-7abc-8def-0123456789ab",staff="01912345-6789-7abc-8def-0123456789ac",at="2026-11-30T01:00:00.000Z";
const row={session:{id:session,staff:{id:staff,displayLabel:"Synthetic staff"},centerId:center,workDate:"2026-11-30",assignmentId:null,assignment:null,status:"OPEN",recorded:{checkInAt:at,checkOutAt:null},effective:{checkInAt:at,checkOutAt:null}},evidenceReceiptState:"MISSING_EVIDENCE",missingReason:"CAMERA_DENIED",createdAt:at,createdBy:null,updatedAt:at,updatedBy:null,objectKey:"never expose"};
const body={data:{data:[row],nextCursor:null,summary:{totalSessions:1,openSessions:1,closedSessions:0}}};
const url="https://"+BO_STAGING_HOSTNAME+"/api/bo/workforce/timekeeping/photo-evidence?centerId="+center+"&workDate=2026-11-30";
const req=(target=url,headers:Record<string,string>={cookie:"pino_staff_password_session=synthetic","sec-fetch-site":"same-origin"},method="GET")=>new Request(target,{headers,method});
function fixture(value:unknown=body,status=200){const calls:BoAccessRequest[]=[];const binding:BoAccessCoreBinding={async executeWithStaffPassword(request,token){assert.equal(token,"synthetic");calls.push(request);return {status,body:value,requestId:"test"};}};return {calls,env:{APP_ENV:"staging",PINO_BO_CORE:binding}};}
test("exact bounded list uses canonical Center resource and sanitized projection",async()=>{const f=fixture();const r=await handleBoTimekeepingEvidenceList(req(),f.env);assert.equal(r.status,200);assert.equal(r.headers.get("cache-control"),"private, no-store, no-transform");assert.deepEqual(f.calls,[{method:"GET",path:"workforce/timekeeping/photo-evidence?workDate=2026-11-30&limit=25",resource:{centerId:center}}]);const data=await r.json() as {data:{rows:{id:string;mediaPath:null}[];total:number}};assert.equal(data.data.rows[0]?.id,session);assert.equal(data.data.rows[0]?.mediaPath,null);assert.equal(data.data.total,1);assert(!JSON.stringify(data).includes("never expose"));});
test("duplicate, unknown, invalid date or pagination, support and foreign origins deny before Core",async()=>{const f=fixture();for(const suffix of ["&centerId="+center,"&limit=26","&unknown=x","&offset=0&cursor=abc","&startDate=2026-11-30","&workDate=2026-12-01"])assert.equal((await handleBoTimekeepingEvidenceList(req(url+suffix),f.env)).status,400);assert.equal((await handleBoTimekeepingEvidenceList(req(url.replace("2026-11-30","2026-02-30")),f.env)).status,400);assert.equal((await handleBoTimekeepingEvidenceList(req(url,{cookie:"pino_staff_password_session=synthetic; pino_support_session=x"}),f.env)).status,403);assert.equal((await handleBoTimekeepingEvidenceList(req(url,{cookie:"pino_staff_password_session=synthetic","sec-fetch-site":"cross-site"}),f.env)).status,403);assert.equal((await handleBoTimekeepingEvidenceList(req(url,{}),f.env)).status,401);assert.equal((await handleBoTimekeepingEvidenceList(req(),{...f.env,APP_ENV:"production"})).status,404);assert.equal(f.calls.length,0);});
test("malformed or wrong-filter results never appear in response",async()=>{for(const suffix of ["&staffMemberId="+session,"&status=CLOSED"]){const f=fixture();assert.equal((await handleBoTimekeepingEvidenceList(req(url+suffix),f.env)).status,502);}const f=fixture({error:{message:"private upstream"}},403);const r=await handleBoTimekeepingEvidenceList(req(),f.env);assert.equal(r.status,403);assert(!(await r.text()).includes("private upstream"));});

test("PAP-2495 list BFF returns two phase states without storage identifiers",async()=>{
 const outAt="2026-11-30T05:00:00.000Z",bound="2026-11-30T05:01:00.000Z";
 const closed={...row,session:{...row.session,status:"CLOSED",recorded:{checkInAt:at,checkOutAt:outAt},effective:{checkInAt:at,checkOutAt:outAt}},checkInBoundAt:null,checkoutEvidence:{evidenceReceiptState:"BOUND_RECEIPT",missingReason:null,boundAt:bound,objectKey:"private-checkout-object"}};
 const f=fixture({data:{data:[closed],nextCursor:null,summary:{totalSessions:1,openSessions:0,closedSessions:1}}});
 const response=await handleBoTimekeepingEvidenceList(req(),f.env);
 assert.equal(response.status,200);
 const result=await response.json() as {data:{rows:{checkoutEvidence:{state:string;boundAt:string;mediaPath:string};mediaPath:null}[]}};
 assert.equal(result.data.rows[0]?.mediaPath,null);
 assert.equal(result.data.rows[0]?.checkoutEvidence.state,"BOUND_RECEIPT");
 assert.equal(result.data.rows[0]?.checkoutEvidence.boundAt,bound);
 assert.equal(result.data.rows[0]?.checkoutEvidence.mediaPath,"/api/bo/workforce/timekeeping/"+session+"/photo/"+staff+"/media?centerId="+center+"&phase=CHECK_OUT");
 assert(!JSON.stringify(result).includes("private-checkout-object"));
});
