import assert from "node:assert/strict";
import test from "node:test";
import {configuredChecklistStage,checklistStageRoute,CHECKLIST_STAGE_PATH,checklistBoPermissions,type ChecklistStageEnv} from "./pap2451-checklist-stage-route";
import {safeBoStagingReturnTo} from "./bo-staging-return-to";
import {verifyChecklistBoProof} from "./pap2451-checklist-stage-admission.server";
const center="11111111-1111-7111-8111-111111111111",bo="22222222-2222-7222-8222-222222222222",tos="33333333-3333-7333-8333-333333333333";
const env:ChecklistStageEnv={APP_ENV:"staging",BO_UI_ONLY:"enabled",CHECKLIST_M1_REVIEW:"enabled",CHECKLIST_M1_REVIEW_CENTER_ID:center,BO_CHECKLIST_M1_REVIEW_ACTOR_ID:bo,TOS_CHECKLIST_M1_REVIEW_ACTOR_ID:tos};
const config=configuredChecklistStage(env)!;
const parse=(path:string,host="bo.staging.pinohouse.art")=>checklistStageRoute(new URL("https://"+host+path),config);
test("PAP-2451 fixture config fails closed on disabled, production, partial, malformed, synthetic or aliased scope",()=>{
 assert.deepEqual(config,{centerId:center,boActorId:bo,tosActorId:tos});
 for(const change of [{APP_ENV:"production"},{BO_UI_ONLY:"disabled"},{CHECKLIST_M1_REVIEW:undefined},{CHECKLIST_M1_REVIEW_CENTER_ID:undefined},{BO_CHECKLIST_M1_REVIEW_ACTOR_ID:"bad"},{TOS_CHECKLIST_M1_REVIEW_ACTOR_ID:undefined},{CHECKLIST_M1_REVIEW_CENTER_ID:"00000000-0000-7000-8000-000000000002"},{TOS_CHECKLIST_M1_REVIEW_ACTOR_ID:bo}]){
  assert.equal(configuredChecklistStage({...env,...change}),null);
 }
});
test("PAP-2451 exact routes, no URL opt-in, no real or foreign fixture IDs",()=>{
 assert.deepEqual(parse("/ho/checklist","ho.staging.pinohouse.art"),{surface:"HO",record:false});
 assert.deepEqual(parse("/ho/checklist?record=CHECKLIST-MOCK-001","ho.staging.pinohouse.art"),{surface:"HO",record:true});
 assert.deepEqual(parse("/bo/running-classes"),{surface:"BO",module:"class",centerId:center,record:false,detail:false,tab:"detail"});
 assert.deepEqual(parse("/bo/running-classes?centerId="+center+"&record=RUNNING-CLASS-MOCK-001&surface=detail&tab=checklist"),{surface:"BO",module:"class",centerId:center,record:true,detail:true,tab:"checklist"});
 assert.deepEqual(parse(CHECKLIST_STAGE_PATH.receipt+"?centerId="+center+"&tab=evidence"),{surface:"BO",module:"evidence",centerId:center,detail:true,tab:"checklist"});
 for(const path of ["/bo/running-classes?m1Preview=1","/bo/running-classes?centerId="+tos,"/bo/running-classes?centerId="+center+"&centerId="+center,"/bo/running-classes?record="+bo,"/bo/running-classes?surface=detail","/bo/running-classes?tab=checklist","/bo/running-classes?record=RUNNING-CLASS-MOCK-001&surface=detail&tab=wrong","/bo/opening-evidence?tab=checklist",CHECKLIST_STAGE_PATH.receipt+"?centerId="+tos,"/bo/opening-evidence/class/"+bo,"/bo/opening-evidence/reception/"+CHECKLIST_STAGE_PATH.receipt.split("/").at(-1),"/tos","/tos/classroom","/bo/running-classes#x"]){assert.equal(parse(path),null,path);}
 assert.equal(parse("/bo/running-classes","bo.pinohouse.art"),null);
 assert.equal(parse("/ho/checklist?record="+center,"ho.staging.pinohouse.art"),null);
 assert.equal(parse("/ho/checklist","bo.staging.pinohouse.art"),null);
});
test("PAP-2451 BO fixture only after exact actor, scoped permission, Center and GET proof, rechecked after read",async()=>{
 const route=parse("/bo/running-classes");
 assert.ok(route&&route.surface==="BO");
 const permissionKeys=["team.bo.access","delivery.schedule.manage"];
 const valid={userId:bo,surface:"BO",entitled:true,permissionKeys};
 const calls:string[]=[];
 const ports={context:async()=>{calls.push("context");return valid;},centers:async()=>{calls.push("centers");return [center];},scope:async()=>{calls.push("scope");return true;}};
 assert.deepEqual(await verifyChecklistBoProof(route,config,ports),{surface:"BO",actorId:bo,centerId:center,module:"class"});
 assert.deepEqual(calls,["context","centers","scope","context","centers"]);
 for(const altered of [{context:async()=>({...valid,userId:tos})},{context:async()=>({...valid,surface:"TOS"})},{context:async()=>({...valid,entitled:false})},{context:async()=>({...valid,permissionKeys:["team.bo.access"]})},{centers:async()=>[tos]},{scope:async()=>false}]){
  await assert.rejects(verifyChecklistBoProof(route,config,{...ports,...altered}));
 }
 let n=0;
 await assert.rejects(verifyChecklistBoProof(route,config,{...ports,context:async()=>++n===1?valid:{...valid,userId:tos}}));
 const evidence=parse("/bo/opening-evidence");
 assert.ok(evidence&&evidence.surface==="BO");
 assert.equal(checklistBoPermissions("evidence",["team.bo.access","delivery.opening_evidence.view"]),false);
 await assert.rejects(verifyChecklistBoProof(evidence,config,ports));
 const result=await verifyChecklistBoProof(evidence,config,{...ports,context:async()=>({...valid,permissionKeys:["team.bo.access","delivery.opening_evidence.view","delivery.opening_evidence.review"]})});
 assert.equal(result.module,"evidence");
});

test("exact bypass subject staging route and auth return stay Center-bound",()=>{
 const p=CHECKLIST_STAGE_PATH.bypass;
 assert.deepEqual(parse(p+"?centerId="+center),{surface:"BO",module:"evidence",centerId:center,detail:true,tab:"overview"});
 assert.equal(safeBoStagingReturnTo(p+"?centerId="+center+"&tab=history",true),p+"?centerId="+center+"&tab=history");
 assert.equal(safeBoStagingReturnTo(p+"?centerId="+center,false),null);
 for(const bad of [p,p+"?centerId="+tos,p+"?centerId="+center+"&centerId="+center,p+"?centerId="+center+"&tab=evidence",p+"?centerId="+center+"&tab=review",p.replace("000006","000007")+"?centerId="+center,p.replace("/class/","/reception/")+"?centerId="+center])assert.equal(parse(bad),null,bad);
 assert.equal(parse(p+"?centerId="+center,"bo.pinohouse.art"),null);
});
