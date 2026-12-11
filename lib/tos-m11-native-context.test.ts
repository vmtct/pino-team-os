import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {M11_TOS_SHIFT_HEADER as marker,M11_TOS_SHIFT_FLAG,M11_TOS_CONTEXT_READ_FLAG,encodeM11TosShiftScope,createM11TosShiftFetch,decideM11TosShiftIngress} from "./tos-m11-native-shift";
import {guardM11TosShiftFacade,validNativeTosContextRead,type M11TosShiftFacadeEnv} from "./tos-m11-native-shift.server";
import {m11NativeShiftPorts} from "./tos-m11-native-shift-ports";
import {dutyContextReadModel,ownLegacyTrainingReadModel} from "../app/components/tos-vnext/core-adapters";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
const uuid=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={actorId:uuid(1),staffId:uuid(2),centerId:uuid(3)},other=uuid(4);
const host="tos.pinohouse.art",origin="https://"+host,base="/api/workforce",day="2026-12-11",duty=base+"/duty/board",training=base+"/training/self",q="?centerId="+scope.centerId+"&workDate="+day;
const baseEnv={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",TOS_PRODUCTION_ADMISSION:"m11-shell-only-v1",TOS_PRODUCTION_NATIVE_BE:M11_TOS_SHIFT_FLAG};
const env={...baseEnv,TOS_PRODUCTION_CONTEXT_READS:M11_TOS_CONTEXT_READ_FLAG};
const context={userId:scope.actorId,staffMemberId:scope.staffId,founderMode:false,centers:[{id:scope.centerId,displayName:"Synthetic",key:"QA",timeZone:"Asia/Ho_Chi_Minh"}],termWeeks:[]};
const board={staffMemberId:scope.staffId,centerId:scope.centerId,workDate:day,briefing:null,acknowledgement:null,checkoutException:null,gate:{action:"CHECK_IN",mode:"ADVISORY",allowed:true,obligations:[],blockers:[],unavailableSources:[]},duties:[]};
const cert={id:uuid(5),staffMemberId:scope.staffId,qualificationCode:"SYNTHETIC",sourceAssignmentId:uuid(6),status:"ACTIVE",grantedAt:day+"T00:00:00Z",expiresAt:null};
const projection={assignments:[{assignment:{staffMemberId:scope.staffId},qualification:cert}],qualifications:[cert]};
function req(path:string,method="GET",headers:Record<string,string>={}){return new Request(origin+path,{method,headers:{host,origin,"sec-fetch-site":"same-origin",[marker]:encodeM11TosShiftScope(scope),cookie:"pino_staff_password_session=synthetic",...headers}});}
test("PAP-2706 context reads explicitly default off and exact own-staff routes only",()=>{
 for(const p of [duty+q,training]){assert.equal(decideM11ShellRequest(req(p),baseEnv).kind,"deny");assert.equal(decideM11ShellRequest(req(p),env).kind,"tos-native-api");}
 for(const r of [req(training+"?staffMemberId="+other),req(training+"?centerId="+scope.centerId),req(duty+"?centerId="+other+"&workDate="+day),req(duty+q+"&action=CHECK_OUT"),req(duty+q+"&workDate="+day),req(duty+"?centerId="+scope.centerId+"&workDate=2026-02-31"),req(training,"POST"),req(base+"/training/v5/catalog"),req(base+"/duty/briefing/acknowledge","POST"),req(base+"/duty/checkout-exceptions","POST"),req(training,"GET",{host:"bo.pinohouse.art"}),req(training,"GET",{origin:"https://evil.invalid"})])assert.equal(decideM11TosShiftIngress(r,env)?.kind,"deny",r.url);
});
test("PAP-2706 context reads prove actual Staff/Center then reject wrong-scope Core output",async()=>{
 let actor:unknown=context,value:unknown=board,status=200;const calls:unknown[]=[];
 const e:M11TosShiftFacadeEnv={...env,PINO_WORKFORCE_CORE:{async executeWithStaffPassword(r,t){assert.equal(t,"synthetic");calls.push(r);return {status:r.path==="/context"?200:status,requestId:"synthetic",body:{data:r.path==="/context"?actor:value}};}}};
 const auth={kind:"password" as const,token:"synthetic"},body={centerId:scope.centerId,workDate:day};
 let res=await guardM11TosShiftFacade(req(duty+q),e,auth,body,duty);assert.equal(res?.status,200);assert.deepEqual((await res?.json()).data,board);assert.equal(res?.headers.get("cache-control"),"private, no-store");assert.deepEqual(calls,[{method:"GET",path:"/context"},{method:"GET",path:"/duty/board",body}]);
 value=projection;res=await guardM11TosShiftFacade(req(training),e,auth,{},training);assert.equal(res?.status,200);assert.deepEqual((await res?.json()).data,projection);
 for(const invalid of [{...projection,qualifications:[{...cert,staffMemberId:other}]},{...projection,assignments:[{assignment:{staffMemberId:other},qualification:null}]},{...projection,assignments:[{assignment:{staffMemberId:scope.staffId},qualification:{...cert,staffMemberId:other}}]}]){value=invalid;assert.equal((await guardM11TosShiftFacade(req(training),e,auth,{},training))?.status,503);}
 for(const invalid of [{...board,staffMemberId:other},{...board,centerId:other},{...board,workDate:"2026-12-10"},{...board,briefing:{staffMemberId:other,centerId:scope.centerId,workDate:day}},{...board,checkoutException:{staffMemberId:scope.staffId,centerId:other}}]){value=invalid;assert.equal((await guardM11TosShiftFacade(req(duty+q),e,auth,body,duty))?.status,503);}
 value=board;status=403;assert.equal((await guardM11TosShiftFacade(req(duty+q),e,auth,body,duty))?.status,403);
 status=200;actor={...context,staffMemberId:other};assert.equal((await guardM11TosShiftFacade(req(duty+q),e,auth,body,duty))?.status,401);
 const n=calls.length;
 assert.equal((await guardM11TosShiftFacade(req(training),e,{kind:"support",token:"synthetic"},{},training))?.status,401);
 assert.equal((await guardM11TosShiftFacade(req(training,"GET",{"idempotency-key":"synthetic"}),e,auth,{},training))?.status,400);assert.equal(calls.length,n);
 assert.equal(validNativeTosContextRead(training,{assignments:[],qualifications:[]},scope,null),true);
});
test("PAP-2706 existing native UI adapters read self duty and certificates, reprove identity, never send V5 or closeout",async()=>{
 const calls:string[]=[];let current=context;
 const fetcher:typeof fetch=async(input,init)=>{const u=new URL(String(input),origin);assert.equal(new Headers(init?.headers).get(marker),encodeM11TosShiftScope(scope));calls.push(u.pathname);if(u.pathname===base+"/context")return Response.json({data:current});if(u.pathname===duty)return Response.json({data:board});if(u.pathname===training)return Response.json({data:projection});throw Error("unexpected path");};
 const ports=m11NativeShiftPorts(scope,fetcher,true);
 assert.equal((await dutyContextReadModel(scope.centerId,day,ports)).staffMemberId,scope.staffId);
 assert.equal((await ownLegacyTrainingReadModel(ports)).qualifications[0]?.id,cert.id);
 assert.deepEqual(calls,[base+"/context",duty,base+"/context",base+"/context",training,base+"/context"]);
 const f=createM11TosShiftFetch(scope,fetcher,true);const n=calls.length;
 await assert.rejects(f(base+"/training/v5/catalog"));await assert.rejects(f(base+"/duty/checkout-exceptions",{method:"POST",body:"{}"}));await assert.rejects(f(training+"?staffMemberId="+other));assert.equal(calls.length,n);
 current={...context,staffMemberId:other};await assert.rejects(ownLegacyTrainingReadModel(ports));
});
test("PAP-2706 canonical pages keep native self-duty and certificate UI, never infer management authority",()=>{
 const page=readFileSync("app/tos/[[...segments]]/page.tsx","utf8"),client=readFileSync("app/prototype/tos-vnext-integration/TosVNextIntegrationClient.tsx","utf8"),train=readFileSync("app/components/tos-vnext/TosVNextTraining.tsx","utf8"),lead=readFileSync("app/components/tos-vnext/TosVNextShiftLead.tsx","utf8"),pres=readFileSync("app/components/tos-vnext/TrainingV4Presentation.tsx","utf8");
 assert.match(page,/route.app==="shift-lead"\|\|route.app==="training"/);assert.match(page,/nativeTosContextReadsEnabled\(env,"tos.pinohouse.art"\)/);assert.match(client,/nativePorts={nativeContextReads\?shiftPorts:undefined}/);assert.match(train,/if\(nativePorts\)\{setBusy\(false\);setError/);assert.match(train,/ownLegacyTrainingReadModel\(nativePorts\)/);assert.match(lead,/dutyContextReadModel\(centerId,workDate,nativePorts\)/);assert.match(lead,/<TosVNextButton disabled title=/);assert.match(pres,/disabled title="Ch/);
});
