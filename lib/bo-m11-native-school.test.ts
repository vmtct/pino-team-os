import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
import {handleBoSchoolEnrollments} from "./bo-school-enrollments";
import {handleBoBillTableRequest} from "./bo-bill-table-handler";
import {handleBoBillsRequest} from "./bo-bills-handler";
import {handleBoOperationalReadRequest} from "./bo-read-handler";
import {boProductionSchoolSession} from "./workspace-adapters/session";
import {openRunningClassProvider} from "../app/bo/running-classes/running-class-provider";
import type {ClassCreate} from "../app/bo/running-classes/running-class-draft";
import type {BoAccessRequest} from "./bo-core";
const id=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),other=id(2),student=id(3),sub=id(4),klass=id(5),actor=id(6),staff=id(7),draft=id(8),bill=id(9),path=id(10),room=id(11);
const cfg={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",BO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
const host="bo.pinohouse.art",origin="https://"+host,enroll="/api/bo/school/enrollments",table="/api/bo/billing/bill-table/center/"+center,draftPath="/api/bo/billing/bill-drafts/"+draft,issued="/api/bo/billing/bills/"+bill,q="?centerId="+center,issuedQ=q+"&draftId="+draft;
const validDraft=()=>({id:draft,centerId:center,payerParentUserId:student,status:"ISSUED",currency:"VND",billDiscountMinor:0,dueOn:null,note:"",issuedBillId:bill,createdAt:"2026-12-11T00:00:00Z",updatedAt:"2026-12-11T00:00:00Z",version:1,items:[{id:id(13),subscriptionId:sub,studentProfileId:student,productPlanId:path,quantity:1,unitPriceMinor:100,discountAmountMinor:0,descriptionSnapshot:"Synthetic"}]});
const validSummary=()=>({bill:{id:bill,payerParentUserId:student,currency:"VND"},items:[{billId:bill,subscriptionId:sub,studentProfileId:student}],specialtyItems:[],transactions:[]});
function req(p:string,method="GET",extra:Record<string,string>={}){return new Request(origin+p,{method,headers:{host,cookie:"pino_staff_password_session=synthetic","sec-fetch-site":"same-origin",...extra}});}
test("PAP-2706 native School and Bills pages plus exact scoped readers; no new class/Bill writer",()=>{
 for(const p of ["/bo/running-classes"+q+"&record="+klass,"/bo/enrollments"+q+"&record="+sub,"/bo/bills"+q+"&record="+draft])assert.equal(decideM11ShellRequest(req(p),cfg).kind,"bo-native");
 for(const p of [enroll+q+"&limit=100",enroll+q+"&beforeCreatedAt=2026-12-11T00:00:00Z&beforeSubscriptionId="+sub,table+q+"&limit=50",draftPath+q,issued+issuedQ])assert.equal(decideM11ShellRequest(req(p),cfg).kind,"bo-native-api",p);
 for(const p of [enroll,enroll+q+"&limit=101",enroll+q+"&beforeSubscriptionId="+sub,enroll+q+"&beforeCreatedAt=bad&beforeSubscriptionId="+sub,table+q.replace(center,other),table+q+"&centerId="+center,table+q+"&after=bad",draftPath+q+"&limit=1",issued+q,issued+"?draftId="+draft,issued+issuedQ+"&draftId="+draft,issued+q+"&draftId=bad",issued+issuedQ+"&extra=1",draftPath+"/issue-preview"+q,draftPath+"/issue"+q,"/bo/running-classes"+q+"&fixture=1","/bo/bills"+q+"&record=bad"])assert.equal(decideM11ShellRequest(req(p),cfg).kind,"deny",p);
 for(const p of [enroll+q,table+q,draftPath+q])for(const method of ["POST","PATCH","DELETE","HEAD"])assert.equal(decideM11ShellRequest(req(p,method),cfg).kind,"deny");
 assert.equal(decideM11ShellRequest(req(enroll+q),{...cfg,BO_PRODUCTION_NATIVE_BE:"disabled"}).kind,"legacy");
 assert.equal(decideM11ShellRequest(req("/bo/bills"+q),{...cfg,BO_PRODUCTION_NATIVE_BE:"disabled"}).kind,"bo");
 assert.equal(decideM11ShellRequest(req(issued),cfg).kind,"legacy");
 assert.equal(decideM11ShellRequest(req("/api/bo/delivery/bootstrap-state"+q),cfg).kind,"legacy");
});
test("PAP-2706 native school projection and Bills facade reauthorize genuine Staff and selected Center",async()=>{
 const calls:BoAccessRequest[]=[];
 let principal={surface:"BO",entitled:true,userId:actor,email:"synthetic@example.invalid",staffMemberId:staff,displayName:"Synthetic",permissionKeys:["team.bo.access","membership.subscription.view","student.profile.view","billing.view"]};
 const env={...cfg,PINO_BO_CORE:{async executeWithStaffPassword(r:BoAccessRequest,t:string){assert.equal(t,"synthetic");calls.push(r);
  if(r.path==="context")return {status:200,requestId:"context",body:{data:principal}};
  if(r.path==="centers")return {status:200,requestId:"centers",body:{data:[{id:center,displayName:"Synthetic Center"}]}};
  assert.equal(r.method,"GET");assert.deepEqual(r.resource,{centerId:center});
  const data=r.path==="subscriptions/center-directory"?{items:[{id:sub,centerId:center,studentProfileId:student,studentDisplayName:"Synthetic Student",pathDisplayName:"Synthetic Path"}],limit:100,nextCursor:null}:r.path==="students/"+student+"/lifecycle"?{student:{id:student},guardians:[{secret:"NOT_EXPOSED"}],subscriptions:[{subscription:{id:sub},enrollments:[{id:id(12),subscriptionId:sub,runningClassId:klass,runningClassName:"Synthetic Class",effectiveFromLocalDate:"2026-12-11",effectiveUntilExclusiveLocalDate:null}]}]}:r.path.startsWith("billing/bill-table/")?{items:[],hasMore:false,nextCursor:null,scopeCenterId:center,coverage:"CENTER_BOUND_DRAFT_ORIGIN_ONLY",snapshot:"SINGLE_SQL_STATEMENT"}:r.path.startsWith("billing/bill-drafts/")?validDraft():validSummary();
  return {status:200,requestId:"read",body:{data}};
 }}};
 const a=await handleBoSchoolEnrollments(req(enroll+q),env);assert.equal(a.status,200);const body=await a.json();assert.equal(body.data.items[0].runningClassId,klass);assert.doesNotMatch(JSON.stringify(body),/NOT_EXPOSED|guardians/);assert.deepEqual(calls.slice(-2).map(r=>r.path),["subscriptions/center-directory","students/"+student+"/lifecycle"]);
 calls.length=0;assert.equal((await handleBoBillTableRequest(req(table+q),env)).status,200);assert.match(calls.at(-1)?.path??"",/^billing\/bill-table\/center\//);
 calls.length=0;assert.equal((await handleBoBillsRequest(req(draftPath+q),env,"billing/bill-drafts/"+draft)).status,200);assert.deepEqual(calls.at(-1)?.resource,{centerId:center});
 calls.length=0;assert.equal((await handleBoOperationalReadRequest(req(issued+issuedQ),env,"billing/bills/"+bill)).status,200);assert.deepEqual(calls.slice(-2).map(r=>r.path),["billing/bill-drafts/"+draft,"billing/bills/"+bill]);assert.deepEqual(calls.at(-1)?.resource,{centerId:center});
 calls.length=0;assert.equal((await handleBoSchoolEnrollments(req(enroll+q.replace(center,other)),env)).status,403);assert.deepEqual(calls.map(r=>r.path),["context","context","centers"]);
 calls.length=0;principal={...principal,permissionKeys:["team.bo.access","membership.subscription.view"]};assert.equal((await handleBoSchoolEnrollments(req(enroll+q),env)).status,403);assert.equal(calls.some(r=>r.path==="subscriptions/center-directory"),false);
 calls.length=0;assert.equal((await handleBoBillTableRequest(req(table+q),env)).status,403);assert.deepEqual(calls.map(r=>r.path),["context"]);
 calls.length=0;assert.equal((await handleBoBillsRequest(req(draftPath+q,"PATCH"),env,"billing/bill-drafts/"+draft)).status,404);assert.equal(calls.length,0);
});
test("PAP-2706 actual scoped client transport admits only own native feature and current Center",async()=>{
 const calls:string[]=[];
 const fetcher:typeof fetch=async(input,init)=>{const u=new URL(String(input));calls.push(u.pathname);assert.equal(init?.redirect,"error");if(u.pathname==="/api/bo/context")return Response.json({data:{userId:actor,surface:"BO",entitled:true,permissionKeys:["team.bo.access","billing.view","membership.subscription.view","student.profile.view"]}});if(u.pathname==="/api/bo/centers")return Response.json({data:[{id:center,displayName:"Synthetic"}]});return Response.json({data:{}});};
 const signal=new AbortController().signal;
 const s=boProductionSchoolSession("enrollments",origin,fetcher,{id:center,source:"centers"});
 await assert.rejects(s.transport(enroll+q));assert.equal(calls.length,0);
 await s.refresh(signal);await s.transport(enroll+q);assert.equal(calls.at(-1),enroll);
 const n=calls.length;
 for(const p of [table+q,enroll+q.replace(center,other),"/api/bo/identity/parents/directory"+q])await assert.rejects(s.transport(p));
 assert.equal(calls.length,n);s.dispose();
 const b=boProductionSchoolSession("bills",origin,fetcher,{id:center,source:"centers"});await b.refresh(signal);await b.transport(table+q);await b.transport(draftPath+q);await b.transport(issued+issuedQ);await assert.rejects(b.transport(issued+q));await assert.rejects(b.transport(draftPath+q,{method:"PATCH"}));await assert.rejects(b.transport(issued));await assert.rejects(b.transport(enroll+q));b.dispose();
});
test("PAP-2706 existing Running Class provider read-only mode denies command even for manager grant",async()=>{
 const command:ClassCreate={centerId:center,pathProgramId:path,learningSpaceId:room,operationalName:"Synthetic Class",weekdayIso:1,windowStartsLocal:"09:00",windowEndsLocal:"10:00",deliveryTopology:"FIXED_COHORT",optimalConcurrentCapacity:8,hardConcurrentCapacity:null,defaultParticipationMinutes:null,status:"INACTIVE"};
 const calls:string[]=[],map=new Map<string,string>();
 const p=await openRunningClassProvider({centerId:center,expectedActorId:actor,readOnly:true,context:async()=>({userId:actor,surface:"BO",entitled:true,permissionKeys:["membership.subscription.view","delivery.schedule.manage"]}),selectedCenter:()=>center,fetcher:async(input)=>{calls.push(String(input));return Response.json({data:{centers:[{id:center,status:"ACTIVE",displayName:"Synthetic",timeZone:"Asia/Ho_Chi_Minh"}],paths:[{id:path,status:"ACTIVE",displayName:"Synthetic"}],learningSpaces:[{id:room,centerId:center,status:"ACTIVE",displayName:"Synthetic"}],runningClasses:[{...command,id:klass,version:1}]}})},storage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>{map.set(k,v)},removeItem:k=>{map.delete(k)}}});
 assert.equal((await p.load())[0]?.id,klass);assert.equal(p.writable,false);await assert.rejects(p.create(command));await assert.rejects(p.edit({id:klass,expectedVersion:1,changes:{status:"ACTIVE"}}));await assert.rejects(p.retry());assert.deepEqual(calls,["/api/bo/delivery/bootstrap-state"+q]);assert.equal(map.size,0);p.dispose();
});
test("PAP-2706 actual native renderer source mounted with route-local read-only contracts",()=>{
 const read=(f:string)=>readFileSync(f,"utf8");
 assert.match(read("app/bo/running-classes/page.tsx"),/productionReadUser=\{\{displayName:actor.displayName\}\}/);
 assert.match(read("app/bo/running-classes/RunningClassNativeEntry.tsx"),/readOnly=\{!!productionReadUser\}/);
 assert.match(read("app/bo/enrollments/page.tsx"),/<BoEnrollmentTdd productionRead\/>/);
 assert.match(read("app/bo/enrollments/EnrollmentRuntime.tsx"),/boProductionSchoolSession\("enrollments"/);
 assert.match(read("app/bo/bills/page.tsx"),/<BoBillsTdd productionRead\/>/);
 assert.match(read("app/bo/bills/BoBillsTdd.tsx"),/onCreate=\{productionRead\?undefined/);
 assert.match(read("app/bo/bills/BoBillsTdd.tsx"),/!productionRead&&editor/);
});

test("PAP-2706 issued Bill is accessible in native detail only through exact verified Draft and selected Center",async()=>{
 const calls:BoAccessRequest[]=[];
 let proof:unknown=validDraft(),summary:unknown=validSummary(),proofStatus=200;
 const env={...cfg,PINO_BO_CORE:{async executeWithStaffPassword(r:BoAccessRequest,t:string){
  assert.equal(t,"synthetic");calls.push(r);
  if(r.path==="context")return {status:200,requestId:"context",body:{data:{surface:"BO",entitled:true,userId:actor,email:"synthetic@example.invalid",staffMemberId:staff,displayName:"Synthetic",permissionKeys:["billing.view"]}}};
  if(r.path==="centers")return {status:200,requestId:"centers",body:{data:[{id:center,displayName:"Selected"},{id:other,displayName:"Other authorized"}]}};
  assert.equal(r.method,"GET");
  if(r.path.startsWith("billing/bill-drafts/"))return {status:proofStatus,requestId:"proof",body:{data:proof,secret:"NEVER_ECHO_DENIED"}};
  assert.equal(r.path,"billing/bills/"+bill);
  return {status:200,requestId:"summary",body:{data:summary}};
 }}};
 const run=(p=issued+issuedQ)=>handleBoOperationalReadRequest(req(p),env,"billing/bills/"+bill);
 assert.equal((await run()).status,200);
 assert.deepEqual(calls.slice(-2),[{method:"GET",path:"billing/bill-drafts/"+draft,resource:{centerId:center}},{method:"GET",path:"billing/bills/"+bill,resource:{centerId:center}}]);
 for(const p of [issued+q,issued+"?draftId="+draft,issued+issuedQ+"&centerId="+center,issued+issuedQ+"&draftId="+draft]){
  calls.length=0;const r=await run(p);assert.equal(r.status,404,p);assert.equal(calls.some(c=>c.path.startsWith("billing/")),false);
 }
 for(const invalid of [{...validDraft(),centerId:other},{...validDraft(),id:other},{...validDraft(),status:"DRAFT",issuedBillId:null},{...validDraft(),issuedBillId:other},null]){
  proof=invalid;calls.length=0;const r=await run();assert.equal(r.status,403);assert.doesNotMatch(await r.text(),/NEVER_ECHO_DENIED/);assert.equal(calls.some(c=>c.path==="billing/bills/"+bill),false);
 }
 proof=validDraft();calls.length=0;const cross=await run(issued+issuedQ.replace(center,other));assert.equal(cross.status,403);assert.equal(calls.some(c=>c.path==="billing/bills/"+bill),false);
 calls.length=0;const wrong=await run(issued+q+"&draftId="+other);assert.equal(wrong.status,403);assert.equal(calls.some(c=>c.path==="billing/bills/"+bill),false);
 proofStatus=403;calls.length=0;const denied=await run();assert.equal(denied.status,403);assert.doesNotMatch(await denied.text(),/NEVER_ECHO_DENIED/);assert.equal(calls.some(c=>c.path==="billing/bills/"+bill),false);proofStatus=200;
 for(const invalid of [{...validSummary(),bill:{...validSummary().bill,id:other}},{...validSummary(),bill:{...validSummary().bill,payerParentUserId:other}},{...validSummary(),items:[{billId:bill,subscriptionId:other,studentProfileId:student}]},{...validSummary(),transactions:[{billId:other}]},{...validSummary(),items:[]}]){summary=invalid;const r=await run();assert.equal(r.status,502);assert.equal((await r.json()).data,undefined);}
 summary=validSummary();calls.length=0;const legacy=await run(issued);assert.equal(legacy.status,200);assert.deepEqual(calls,[{method:"GET",path:"billing/bills/"+bill}]);
});
