import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {M11_RECEPTION_HEADER as marker,M11_RECEPTION_FLAG,M11_PASS_WRITE_FLAG,createM11ReceptionFetch,validM11ReceptionCall,decideM11ReceptionIngress} from "./tos-m11-native-reception";
import {M11_TOS_SHIFT_HEADER,encodeM11TosShiftScope} from "./tos-m11-native-shift";
import {guardM11ReceptionFacade,type M11ReceptionFacadeEnv} from "./tos-m11-native-reception.server";
import {createM11ReceptionPorts} from "./tos-m11-native-reception-ports";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
import {handleHoProductionWorkerRequest} from "./ho-production-worker-routing";
const uuid=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={actorId:uuid(1),staffId:uuid(2),centerId:uuid(3)},other=uuid(4),student=uuid(5),visit=uuid(6),relationshipId=uuid(7),parentId=uuid(8),personId=uuid(9),passId=uuid(10),receiptId=uuid(11);
const origin="https://tos.pinohouse.art",host="tos.pinohouse.art",root="/api/tos-learning/",house=root+"pinoria/house/",learners=root+"pinoria/learners/",pass=root+"open-studio/walkin/",arrival=root+"arrival-desk",q="?centerId="+scope.centerId,date="2026-12-11",at=date+"T12:00:00.000Z";
const env={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",TOS_PRODUCTION_ADMISSION:"m11-shell-only-v1",TOS_PRODUCTION_NATIVE_BE:"m11-native-shift-v1",TOS_PRODUCTION_RECEPTION_BE:M11_RECEPTION_FLAG};
const context={userId:scope.actorId,staffMemberId:scope.staffId,founderMode:false,centers:[{id:scope.centerId,displayName:"Synthetic",key:"QA",timeZone:"Asia/Ho_Chi_Minh"}]};
const checkin={centerId:scope.centerId,studentProfileId:student,checkedInAt:at},pickup={centerId:scope.centerId,studentProfileId:student,expectedVisitId:visit,expectedVersion:1},proof={relationshipId,relationshipVersion:1,parentId,personId,personVersion:1,identityVerified:true as const},checkout={...pickup,checkedOutAt:at,reason:"Guardian handover",pickupProof:proof};
const lookup=pass+"lookup"+q+"&code=PINO-OS-001",evidence={centerId:scope.centerId,code:"PINO-OS-001",mimeType:"image/png",base64:"AAAA",capturedWithConsent:true},consume={centerId:scope.centerId,code:evidence.code,confirmedHolder:true,evidenceReceiptId:receiptId,studentId:student};
const pickupPath=house+"pickup-options?"+new URLSearchParams({...pickup,expectedVersion:"1"});
function req(p:string,m="GET",body?:unknown,h:Record<string,string>={}){return new Request(origin+p,{method:m,headers:{host,origin,"sec-fetch-site":"same-origin",[marker]:encodeM11TosShiftScope(scope),cookie:"pino_staff_password_session=synthetic","content-type":"application/json",...(m==="POST"?{"idempotency-key":"synthetic-qa-receipt"}:{}),...h},...(body===undefined?{}:{body:JSON.stringify(body)})});}
test("PAP-2706 Reception exact scoped admission, default off and no Guest/Wish/camera or unverified checkout",async()=>{
 for(const p of [arrival+q+"&localDate="+date,learners+"recent"+q,learners+"search"+q+"&query=An",pickupPath,lookup])assert.equal(decideM11ShellRequest(req(p),env).kind,"tos-native-api",p);
 for(const [p,b] of [[house+"check-in",checkin],[house+"verified-check-out",checkout]] as const){const r=req(p,"POST",b);assert.equal(decideM11ShellRequest(r,env).kind,"tos-native-api");assert.equal(validM11ReceptionCall(new URL(r.url),r.method,scope,b,r.headers,false),true);}
 for(const r of [req(arrival+q+"&localDate=2026-02-31"),req(arrival+"?centerId="+other+"&localDate="+date),req(learners+"search"+q+"&query=An&limit=10"),req(learners+"recent"+q+"&centerId="+scope.centerId),req(lookup,"GET",undefined,{[M11_TOS_SHIFT_HEADER]:encodeM11TosShiftScope(scope)}),req(house+"check-out","POST",checkout),req(house+"guests/recent"+q),req(root+"pinoria/pls-wish/quote"+q),req(house+"check-in","POST",checkin,{origin:"https://evil.invalid"}),req(house+"check-in","POST",checkin,{"idempotency-key":""}),req(pass+"evidence","POST",evidence),req(pass+"consume","POST",consume)])assert.equal(decideM11ShellRequest(r,env).kind,"deny",r.url);
 assert.equal(decideM11ReceptionIngress(req(lookup),{...env,TOS_PRODUCTION_RECEPTION_BE:"disabled"})?.kind,"deny");
 assert.equal(decideM11ReceptionIngress(new Request(origin+lookup),env),null);
 const e={...env,TOS_PRODUCTION_PASS_WRITE:M11_PASS_WRITE_FLAG};for(const [p,b] of [[pass+"evidence",evidence],[pass+"consume",consume]] as const){const r=req(p,"POST",b);assert.equal(decideM11ShellRequest(r,e).kind,"tos-native-api");assert.equal(validM11ReceptionCall(new URL(r.url),r.method,scope,b,r.headers,true),true);}
 let app=0,legacy=0,assets=0;const we={...env,ASSETS:{fetch:async()=>{assets++;return new Response("asset")}}};assert.equal(await (await handleHoProductionWorkerRequest(req(lookup),we,async()=>{app++;return new Response("app")},async()=>{legacy++;return new Response("legacy")})).text(),"app");assert.deepEqual({app,legacy,assets},{app:1,legacy:0,assets:0});
});
test("PAP-2706 Reception guard verifies Staff password, exact principal and Center before Core dispatch",async()=>{
 let actual:unknown=context,status=200;const calls:unknown[]=[];
 const e:M11ReceptionFacadeEnv={...env,PINO_WORKFORCE_CORE:{async executeWithStaffPassword(r,t){assert.equal(t,"synthetic");calls.push(r);return {status,requestId:"context",body:{data:actual}};}}};
 const auth={kind:"password" as const,token:"synthetic"};
 assert.equal(await guardM11ReceptionFacade(req(house+"check-in","POST",checkin),e,auth,checkin,house+"check-in"),null);
 assert.equal(await guardM11ReceptionFacade(req(pickupPath),e,auth,{...pickup,expectedVersion:"1"},house+"pickup-options"),null);
 assert.equal(await guardM11ReceptionFacade(req(house+"verified-check-out","POST",checkout),e,auth,checkout,house+"verified-check-out"),null);
 const n=calls.length;
 for(const b of [{...checkout,centerId:other},{...checkout,expectedVersion:0},{...checkout,pickupProof:{...proof,identityVerified:false}},{...checkout,actorId:other}])assert.equal((await guardM11ReceptionFacade(req(house+"verified-check-out","POST",b),e,auth,b,house+"verified-check-out"))?.status,400);
 assert.equal((await guardM11ReceptionFacade(req(house+"check-in","POST",checkin),e,auth,checkin,house+"verified-check-out"))?.status,400);
 assert.equal((await guardM11ReceptionFacade(req(house+"check-in","POST",checkin),e,{kind:"support",token:"synthetic"},checkin,house+"check-in"))?.status,401);
 assert.equal((await guardM11ReceptionFacade(req(pass+"consume","POST",consume),e,auth,consume,pass+"consume"))?.status,404);
 assert.equal(calls.length,n);
 for(const value of [{...context,userId:other},{...context,staffMemberId:other},{...context,centers:[]},{...context,founderMode:true}]){actual=value;assert.equal((await guardM11ReceptionFacade(req(house+"check-in","POST",checkin),e,auth,checkin,house+"check-in"))?.status,401);}
 actual=context;status=403;assert.equal((await guardM11ReceptionFacade(req(house+"check-in","POST",checkin),e,auth,checkin,house+"check-in"))?.status,403);
 assert.ok(calls.every(r=>JSON.stringify(r)===JSON.stringify({method:"GET",path:"/context"})));
});
test("PAP-2706 native ports reuse existing day/house/pass adapters and verify real scoped receipts",async()=>{
 const paths:string[]=[];
 const ports=createM11ReceptionPorts(scope,false,async(input,init)=>{
  const u=new URL(String(input),origin);paths.push(u.pathname);assert.equal(new Headers(init?.headers).get(marker),encodeM11TosShiftScope(scope));assert.equal(init?.credentials,"same-origin");assert.equal(init?.redirect,"error");
  if(u.pathname===arrival)return Response.json({data:{centerId:scope.centerId,localDate:date,timeZone:"Asia/Ho_Chi_Minh",window:{startsAt:date+"T00:00:00.000Z",endsAt:"2026-12-12T00:00:00.000Z"},dayVisitsComplete:true,dayVisits:[],sessions:[],learners:[]}});
  if(u.pathname===learners+"recent")return Response.json({data:[]});
  if(u.pathname===house+"check-in")return Response.json({data:{visit:{id:visit,centerId:scope.centerId,studentProfileId:student,version:1,checkedInAt:at},character:null}});
  if(u.pathname===house+"verified-check-out")return Response.json({data:{visit:{id:visit,centerId:scope.centerId,studentProfileId:student,version:2,checkedInAt:at,checkedOutAt:at},character:null,handover:{relationshipId,identityVerified:true}}});
  if(u.pathname===pass+"lookup")return Response.json({data:{pass:{id:passId,code:evidence.code,status:"ASSIGNED",path_code:"AC",parent_user_id:parentId},parentName:"Synthetic",students:[]}});
  throw Error("UNEXPECTED_PATH");
 });
 assert.deepEqual((await ports.day(scope.centerId,date)).guests,[]);
 assert.deepEqual(await ports.house.recent(scope.centerId),[]);
 assert.equal((await ports.house.checkIn(checkin,"synthetic-check-in")).visit.id,visit);
 assert.equal((await ports.house.checkOut(checkout,"synthetic-check-out")).visit.version,2);
 assert.equal((await ports.pass.lookup(scope.centerId,evidence.code)).pass.id,passId);
 const n=paths.length;
 await assert.rejects(ports.house.recent(other));await assert.rejects(ports.house.checkIn({...checkin,centerId:other},"synthetic-check-in"));await assert.rejects(ports.pass.storeEvidence({...evidence,capturedWithConsent:true}));await assert.rejects(ports.pass.consume({...consume,confirmedHolder:true}));assert.equal(paths.length,n);
 const raw=createM11ReceptionFetch(scope,false,async()=>{throw Error("must not dispatch")});
 await assert.rejects(raw(house+"guests/recent"+q));await assert.rejects(raw(root+"pinoria/pls-wish/quote"+q));
});
test("PAP-2706 native Reception keeps canonical UI, pass photo lock and existing Core-owned proof",()=>{
 const page=readFileSync("app/tos/[[...segments]]/page.tsx","utf8"),client=readFileSync("app/prototype/tos-vnext-integration/TosVNextIntegrationClient.tsx","utf8"),ui=readFileSync("app/components/tos-vnext/TosVNextReception.tsx","utf8"),passUi=readFileSync("app/components/tos-vnext/OpenStudioReceptionPanel.tsx","utf8"),route=readFileSync("app/api/tos-learning/[...path]/route.ts","utf8");
 assert.match(page,/route.app==="reception"&&nativeTosReceptionEnabled/);assert.match(client,/nativePorts={receptionPorts}/);assert.match(ui,/dayApi\(centerId,workDate,controller.signal\)/);assert.match(ui,/houseApi={houseApi}/);assert.match(ui,/!nativePorts&&stagingWishEnabled/);assert.match(passUi,/Boolean\(writesEnabled && lookup/);assert.match(route,/guardM11ReceptionFacade\(request,env,credential,body/);
});
