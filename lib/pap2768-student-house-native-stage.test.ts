import test from "node:test";
import assert from "node:assert/strict";
import {configuredNativeGiftStage,nativeGiftStageSurface,nativeGiftStageProofUrl,verifyNativeGiftStageProof} from "./pap2768-student-house-native-stage";
import {PAP2768_TV_ROUTE} from "./pap2768-student-house-native-route";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const a=id(1),c=id(2),p=id(3),s=id(4),m=id(5),o="https://tos.staging.pinohouse.art";
const env={APP_ENV:"staging",STUDENT_HOUSE_M1_REVIEW:"native-async",STUDENT_HOUSE_M1_REVIEW_ACTOR_ID:a,STUDENT_HOUSE_M1_REVIEW_CENTER_ID:c,STUDENT_HOUSE_M1_REVIEW_STUDENT_PROFILE_ID:p,STUDENT_HOUSE_M1_REVIEW_SELF_ID:s};
const cfg=configuredNativeGiftStage(env)!;
const actor={userId:a,staffMemberId:m,founderMode:false,credentialKind:"password",centers:[{id:c}]};
const deps={actor:async()=>actor,canReadStation:async(x:string)=>x===c,canViewPublishedHouse:async(x:string,r:string)=>x===c&&r==="tvp2-house-ambient-"+c};
test("protected native config requires exact distinct real scope; old mock flag never activates",()=>{
 assert.deepEqual(cfg,{actorId:a,centerId:c,studentProfileId:p,selfId:s});
 for(const x of [{APP_ENV:"production"},{STUDENT_HOUSE_M1_REVIEW:"enabled"},{STUDENT_HOUSE_M1_REVIEW_STUDENT_PROFILE_ID:""},{STUDENT_HOUSE_M1_REVIEW_SELF_ID:p},{STUDENT_HOUSE_M1_REVIEW_ACTOR_ID:"00000000-0000-7000-8000-000000000081"}])assert.equal(configuredNativeGiftStage({...env,...x}),null);
});
test("only native Home/Station exact Center and real House Ambient, not mock or alternate switch",()=>{
 for(const path of ["/tos","/tos/station/overview"])assert.equal(nativeGiftStageSurface(new URL(o+path+"?centerId="+c),cfg),"STATION");
 assert.equal(nativeGiftStageSurface(nativeGiftStageProofUrl(cfg,"TV"),cfg),"TV");
 for(const path of [PAP2768_TV_ROUTE,"/tos","/tos?centerId="+a,"/tos?centerId="+c+"&mock=1","/tos/station/overview?centerId="+c+"&centerId="+c,"/tv/house-ambient/tvp2-house-ambient-"+a,"/tv/house-ambient/tvp2-house-ambient-"+c+"?review=1"])assert.equal(nativeGiftStageSurface(new URL(o+path),cfg),null,path);
 assert.equal(nativeGiftStageSurface(new URL("https://tos.pinohouse.art/tos?centerId="+c),cfg),null);
});
test("server authority verifies actual Staff, Center and both independent read permissions",async()=>{
 for(const surface of ["STATION","TV"] as const)assert.deepEqual(await verifyNativeGiftStageProof(nativeGiftStageProofUrl(cfg,surface),env,deps),{...cfg,staffMemberId:m,surface});
 for(const x of [{founderMode:true},{userId:id(9)},{credentialKind:"support"},{centers:[{id:a}]},{centers:[{id:c},{id:c}]}])await assert.rejects(verifyNativeGiftStageProof(nativeGiftStageProofUrl(cfg,"TV"),env,{...deps,actor:async()=>({...actor,...x})}));
 for(const x of [{canReadStation:async()=>false},{canViewPublishedHouse:async()=>false}])await assert.rejects(verifyNativeGiftStageProof(nativeGiftStageProofUrl(cfg,"STATION"),env,{...deps,...x}));
 let n=0;await assert.rejects(verifyNativeGiftStageProof(nativeGiftStageProofUrl(cfg,"TV"),env,{...deps,actor:async()=>({...actor,staffMemberId:++n===1?m:id(9)})}));
});
