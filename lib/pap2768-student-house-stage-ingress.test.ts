import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decideHostBoundary,requiresTosStaffSession} from "./host-boundary";
import {handleHoStagingRequest} from "./ho-worker-routing";
import {safeTosStagingReturnTo} from "./tos-staging-return-to";
import {STUDENT_HOUSE_PROOF_PATH,studentHouseStageUrl} from "./pap2768-student-house-stage-ingress";
import {studentHouseStageRoute,configuredStudentHouseStage} from "./pap2768-student-house-stage-contract";
import {PAP2768_STATION_ROUTE as S,PAP2768_TV_ROUTE as T} from "./pap2768-student-house-native-route";
import {handleStudentHouseStageProof,type StudentHouseAdmissionEnv} from "./pap2768-student-house-stage-admission.server";
const H="tos.staging.pinohouse.art",O="https://"+H,C="12345678-abcd-7000-8000-123456789abc",A="12345678-abcd-7000-8000-123456789abd",M="12345678-abcd-7000-8000-123456789abe",P="tvp2-house-ambient-"+C;
test("only exact synthetic routes and one read-only proof ingress reach the staging app",async()=>{
 for(const p of [S,T,STUDENT_HOUSE_PROOF_PATH]){
  for(const h of [H,"tos.pinohouse.art","bo.staging.pinohouse.art","ho.staging.pinohouse.art","pino-team-os-staging.minhtri-van42.workers.dev"]){
   for(const m of ["GET","HEAD","POST","PATCH","DELETE"]){
    const allowed=h===H&&(m==="GET"||(m==="HEAD"&&p!==STUDENT_HOUSE_PROOF_PATH));
    assert.equal(decideHostBoundary(h,p,m).action,allowed?"next":"not_found");
    let called=0;
    const r=await handleHoStagingRequest(new Request("https://"+h+p,{method:m,headers:{host:h}}),{APP_ENV:"staging",ASSETS:{fetch:async()=>{assert.fail("asset")}}},async()=>{called++;return new Response("app")});
    assert.equal(called,allowed?1:0);assert.equal(r.status,allowed?200:404);
   }
  }
  for(const x of [p+"/",p+"/extra",p.toUpperCase(),p.replace(/a/,"%61")])if(x!==p)assert.equal(decideHostBoundary(H,x,"GET").action,"not_found",x);
 }
 assert(requiresTosStaffSession(H,S));assert(requiresTosStaffSession(H,T));
 for(const p of ["/tos/station/tv","/tos/reception/arrivals","/tos/training/certificates"])assert.equal(decideHostBoundary(H,p,"GET").action,"not_found");
 for(const p of ["/tos","/tos/shift/today","/tos/classroom","/tv/house-ambient/"+P])assert.equal(decideHostBoundary(H,p,"GET").action,"next");
});
test("canonical returnTo and route proof keep exact scope and reject preview switches",()=>{
 assert.equal(safeTosStagingReturnTo(S),S);
 assert.equal(safeTosStagingReturnTo(S+"?centerId="+C),S+"?centerId="+C);
 assert.equal(safeTosStagingReturnTo(T),T);
 for(const p of [S+"?m1Preview=1",S+"?centerId="+C+"&centerId="+C,S+"?centerId=bad",S+"/",T+"?centerId="+C,T+"/","//evil.example"+S])assert.equal(safeTosStagingReturnTo(p),null);
 const config=configuredStudentHouseStage({APP_ENV:"staging",STUDENT_HOUSE_M1_REVIEW:"enabled",STUDENT_HOUSE_M1_REVIEW_ACTOR_ID:A,STUDENT_HOUSE_M1_REVIEW_CENTER_ID:C})!;
 assert.equal(studentHouseStageRoute(studentHouseStageUrl(S,{centerId:[C,C]}),config),null);
 assert.equal(studentHouseStageRoute(studentHouseStageUrl(S,{centerId:C}),config),"STATION");
});
const ok=(body:unknown)=>({status:200,body,requestId:"mock-request"});
const ctx={data:{userId:A,staffMemberId:M,founderMode:false,centers:[{id:C}]}};
const policy={data:{policyRef:P,selectedCenterId:C,type:"Ambient Welcome",aspectRatio:"16:9",scope:"CENTER",effectiveScope:"CENTER",inherited:false,appliedRevision:1,configuration:{schemaVersion:1,quietMode:false,events:Object.fromEntries(["ARRIVAL","QUICK_CHOICE","DEPARTURE","WISH_REVEAL","EGG_HATCH","COMPANION_RITUAL","ONBOARDING_CEREMONY"].map(k=>[k,{enabled:true,priority:1,maxAgeSeconds:60,suppressInQuietMode:false}])),visibleContext:Object.fromEntries(["name","path","room","companion","pls","fruit","highlight"].map(k=>[k,false]))}}};
function fixture(deny:"none"|"station"|"viewer"|"actor"|"stale"="none"){
 const calls:string[]=[];let n=0;
 const env={APP_ENV:"staging",STUDENT_HOUSE_M1_REVIEW:"enabled",STUDENT_HOUSE_M1_REVIEW_ACTOR_ID:A,STUDENT_HOUSE_M1_REVIEW_CENTER_ID:C,
 PINO_WORKFORCE_CORE:{executeWithStaffPassword:async(req:any,token:string)=>{assert.equal(token,"mock-session");assert.equal(req.method,"GET");assert.equal(req.path,"/context");calls.push(req.path);n++;return ok(deny==="actor"||deny==="stale"&&n>1?{data:{...ctx.data,userId:C}}:ctx)}},
 PINO_TOS_LEARNING_CORE:{executeWithStaffPassword:async(req:any,token:string)=>{assert.equal(token,"mock-session");assert.equal(req.method,"GET");calls.push(req.path);if(req.path==="/pinoria/tv-policies/visible"){assert.deepEqual(req.body,{centerId:C});return deny==="station"?{status:403,body:{},requestId:"mock"}:ok({data:{centerId:C,policies:[{id:P,name:"Mock",scope:"CENTER"}]}})}assert.equal(req.path,"/pinoria/tv-policies/published");assert.deepEqual(req.body,{centerId:C,policyRef:P});return deny==="viewer"?{status:403,body:{},requestId:"mock"}:ok(policy)}}} as unknown as StudentHouseAdmissionEnv;
 return {env,calls};
}
const req=(surface="STATION",method="GET",host=H,cookie="pino_staff_password_session=mock-session")=>new Request("https://"+host+STUDENT_HOUSE_PROOF_PATH+"?surface="+surface,{method,headers:{host,cookie}});
test("server proof independently checks real scope, existing Station and Viewer reads and actor again",async()=>{
 for(const surface of ["STATION","TV"]){const f=fixture();const r=await handleStudentHouseStageProof(req(surface),async()=>f.env);assert.equal(r.status,200);assert.deepEqual(await r.json(),{data:{actorId:A,staffMemberId:M,centerId:C,surface}});assert.equal(r.headers.get("cache-control"),"no-store");assert.deepEqual(f.calls,["/context","/pinoria/tv-policies/visible","/context","/pinoria/tv-policies/published","/context"]);}
});
test("server proof cannot bypass disabled/wrong actor, missing permission, support or prior scope change",async()=>{
 for(const denied of ["station","viewer","actor","stale"] as const){const f=fixture(denied);const r=await handleStudentHouseStageProof(req(),async()=>f.env);assert.equal(r.status,403);}
 for(const r of [req("STATION","POST"),req("STATION","GET","bo.staging.pinohouse.art"),req("TV&centerId="+C),req("STATION&surface=STATION")]){const out=await handleStudentHouseStageProof(r,async()=>{assert.fail("env read")});assert([404,405].includes(out.status));}
 for(const cookie of ["","pino_support_session=mock-support","pino_support_session=mock-support; pino_staff_password_session=mock-session"]){const f=fixture();assert.equal((await handleStudentHouseStageProof(req("STATION","GET",H,cookie),async()=>f.env)).status,403);assert.deepEqual(f.calls,[]);}
 const f=fixture();assert.equal((await handleStudentHouseStageProof(req(),async()=>({...f.env,STUDENT_HOUSE_M1_REVIEW:""}))).status,403);assert.deepEqual(f.calls,[]);
});
test("shared host and guarded deploy preserve separate existing runtime branches",()=>{
 const tos=readFileSync("app/tos/[[...segments]]/page.tsx","utf8"),tv=readFileSync("app/tv/house-ambient/[policyRef]/page.tsx","utf8"),cd=readFileSync(".github/workflows/candidate-staging-deploy.yml","utf8"),config=readFileSync("wrangler.ho-staging.json","utf8");
 for(const s of ["authorizeTosCameraStageReview","authorizeTosChecklistStage","authorizeShiftRuntime","TosVNextIntegrationClient","authorizeStudentHouseStage"])assert(tos.includes(s));
 assert(tv.includes("readStaffPublishedViewer(request, env, policyRef)"));assert(tv.includes("PAP2768_TV_ROUTE"));
 assert(cd.includes("resolveStudentHouseReviewBindings(resolveGuestHouseBindings("));assert(cd.includes("scripts/pap2768-student-house-guarded-inputs.test.mjs"));assert(!config.includes("STUDENT_HOUSE_M1_REVIEW"));
});
