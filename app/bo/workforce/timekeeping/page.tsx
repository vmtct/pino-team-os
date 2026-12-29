import {TimekeepingView} from "./TimekeepingView";
import {unscheduledReviewUrl,unscheduledReviewEnabled,type UnscheduledReviewEnv} from "@/lib/pap2906-unscheduled-stage";
import {TimekeepingCameraStageReview,UnscheduledTimekeepingStageReview} from "./TimekeepingCameraStageReview";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {headers} from "next/headers";
import {forbidden,notFound,redirect} from "next/navigation";
import type {BoReadEnv} from "@/lib/bo-read-handler";
import {authorizeBoEvidenceRuntime,type BoEvidenceRuntimeEnv} from "@/lib/pap1432-bo-evidence-admission.server";
import {authorizeBoCameraStageReview} from "@/lib/pap1612-camera-stage-admission.server";
import {CAMERA_STAGE_HOST,CAMERA_STAGE_PATH,configuredCameraReview,parseCameraStageReview,type CameraStageEnv} from "@/lib/pap1612-camera-stage-route";
export const dynamic="force-dynamic";
function canonicalTimekeepingRedirect(query:Record<string,string|string[]|undefined>):string{
 const params=new URLSearchParams({module:"timekeeping"});
 const centerId=typeof query.centerId==="string"?query.centerId.trim():"";
 if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(centerId))params.set("centerId",centerId);
 return "/bo?"+params.toString();
}
export default async function TimekeepingPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const query=await searchParams;
 const explicit="cameraReview" in query;
 const incoming=new Headers(await headers());
 if(incoming.get("host")!==CAMERA_STAGE_HOST.BO){
  if(explicit)notFound();
  redirect(canonicalTimekeepingRedirect(query));
 }
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoReadEnv&CameraStageEnv&BoEvidenceRuntimeEnv&UnscheduledReviewEnv};
 const url=new URL("https://"+CAMERA_STAGE_HOST.BO+CAMERA_STAGE_PATH.BO);
 for(const [key,value] of Object.entries(query)){if(typeof value==="string")url.searchParams.append(key,value);else if(Array.isArray(value))for(const item of value)url.searchParams.append(key,item);}
 if(!explicit){
  if(env.BO_TIMEKEEPING_EVIDENCE_RUNTIME==="enabled"){
   const reviewUrl=unscheduledReviewUrl(url);
   const runtime=await authorizeBoEvidenceRuntime(reviewUrl??url,incoming,env).catch(()=>null);
   if(reviewUrl&&runtime&&url.searchParams.get("centerId")===runtime.centerId&&unscheduledReviewEnabled(env,runtime.centerId))return <UnscheduledTimekeepingStageReview key={runtime.actorId+":"+runtime.centerId} proof={runtime}/>;
   if(runtime)return <TimekeepingView runtimeEvidence={runtime}/>;
  }
  const review=configuredCameraReview("BO",url,env);
  if(!review)redirect(canonicalTimekeepingRedirect(query));
  const proof=await authorizeBoCameraStageReview(review.reviewUrl,incoming,env,review.actorId).catch(()=>null);
  return proof?<TimekeepingCameraStageReview key={proof.actorId+":"+proof.centerId} proof={{...proof,canonical:true}}/>:redirect(canonicalTimekeepingRedirect(query));
 }
 if(!parseCameraStageReview("BO",url,env))notFound();
 const proof=await authorizeBoCameraStageReview(url,incoming,env).catch(()=>forbidden());
 return <TimekeepingCameraStageReview key={proof.actorId+":"+proof.centerId} proof={proof}/>;
}
