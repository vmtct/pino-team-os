/** PAP-2472 — canonical authenticated BO review admission, read only. */
import {authorizeBoShell} from "@/lib/bo-shell-gate";
import {handleBoOperationalReadRequest,type BoReadEnv} from "@/lib/bo-read-handler";
import {handleBoPostDraftRequest} from "@/lib/bo-post-draft-handler";
import {decideM1Preview} from "@/lib/m1-preview/admission.server";
import {loadAuthorizedDirectoryCenters} from "@/app/bo/pinoria-avatars/centers";
import {configuredPostStageReview,hasPostStagePermissions,isPostStageRead,verifyPostStageRead,POST_STAGE_ORIGIN,type DirectStageEnv} from "./direct-stage-review";
export async function authorizePostStageReview(headers:Headers,env:BoReadEnv&DirectStageEnv){
 if(typeof window!=="undefined")throw Error("Server review only");
 const host=headers.get("host")??"",config=configuredPostStageReview(env,host);
 if(!config)throw Error("Post review disabled");
 const actor=await authorizeBoShell(headers,env);
 if(actor.userId!==config.actorId)return null;
 if(!hasPostStagePermissions(actor.permissionKeys))throw Error("Post review denied");
 const ctl=new AbortController();
 const read:typeof fetch=async(resource,init)=>{
  const url=new URL(String(resource),POST_STAGE_ORIGIN);
  if(url.origin!==POST_STAGE_ORIGIN||!["/api/bo/centers","/api/bo/workforce/planning/bootstrap"].includes(url.pathname)||url.search||url.hash||init?.method!=="GET")throw Error("Unexpected Center read");
  return handleBoOperationalReadRequest(new Request(url,{method:"GET",headers,signal:ctl.signal}),env,url.pathname.slice("/api/bo/".length));
 };
 try{
  const choices=await loadAuthorizedDirectoryCenters(read,ctl.signal);
  if(!choices.centers.some(c=>c.id===config.centerId))throw Error("Post review denied");
  await verifyPostStageRead(actor.userId,config.centerId,ctl.signal,async(resource,init)=>{
   const url=new URL(String(resource));
   if(!isPostStageRead(url,config.centerId)||init?.method!=="GET")throw Error("Unexpected Post read");
   const scopedHeaders=new Headers(headers);scopedHeaders.set("x-pino-expected-actor",actor.userId);
   return handleBoPostDraftRequest(new Request(url,{method:"GET",headers:scopedHeaders,signal:ctl.signal}),env,"learning/piner-posts");
  });
  const current=await authorizeBoShell(headers,env);
  const latest=await loadAuthorizedDirectoryCenters(read,ctl.signal);
  const allowed=decideM1Preview({environment:env.APP_ENV,hostname:host,surface:"BO",requested:true,featureEnabled:true,authenticated:current.entitled,surfaceAuthorized:current.userId===actor.userId,featureReviewAuthorized:hasPostStagePermissions(current.permissionKeys),scopeAuthorized:choices.centers.some(c=>c.id===config.centerId)&&latest.centers.some(c=>c.id===config.centerId)&&latest.source===choices.source});
  if(!allowed.allowed)throw Error("Post review denied");
  return Object.freeze({...config,centerSource:latest.source});
 }finally{ctl.abort();}
}
