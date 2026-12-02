import {configuredChecklistStage,CHECKLIST_STAGE_HOST} from "@/lib/pap2451-checklist-stage-route";
import {authorizeTosChecklistStage} from "@/lib/pap2451-tos-checklist-admission.server";
import {TosChecklistStageReview} from "@/app/components/tos-vnext/TosChecklistStageReview";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {headers} from "next/headers";
import {notFound,redirect,forbidden} from "next/navigation";
import {authorizeTosV4Staging,TosV4GateError,type TosV4GateEnv} from "@/lib/tos-v4-staging-gate";
import {TeamAuthError} from "@/lib/team-auth";
import {configuredTosShiftCameraReview,CAMERA_STAGE_HOST,type CameraStageEnv} from "@/lib/pap1612-camera-stage-route";
import {authorizeTosCameraStageReview} from "@/lib/pap1612-camera-stage-admission.server";
import {TosCameraStageReview} from "@/app/components/tos-vnext/TosCameraStageReview";
import {authorizeStaffTrainingCandidate} from "@/lib/tos-staff-training-admission-candidate.server";
import {authorizeShiftRuntime,type ShiftServerEnv} from "@/lib/pap1431-shift-runtime-admission.server";
import {resolveTosVNextHomeShiftEntry,isTosVNextCenterAuthorized,tosVNextScopedHref} from "@/lib/tos-vnext-canonical-entry";
import TosVNextIntegrationClient from "@/app/prototype/tos-vnext-integration/TosVNextIntegrationClient";
import {TOS_STAGING_RETURN_HOST,tosStagingAuthPath} from "@/lib/tos-staging-return-to";

export const dynamic="force-dynamic";
/** PAP-2450 first canonical entry; the existing Core gate remains authoritative. */
export default async function TosCanonicalPage({params,searchParams}:{
 params:Promise<{segments?:string[]}>;searchParams:Promise<Record<string,string|string[]|undefined>>;
}){
 const {segments}=await params;
 const pathname="/tos"+(segments?.length?"/"+segments.join("/"):"");
 const entry=resolveTosVNextHomeShiftEntry(pathname,await searchParams);
 if(!entry)notFound();
 const incoming=new Headers(await headers());
 const returnTo=incoming.get("host")===TOS_STAGING_RETURN_HOST?tosVNextScopedHref(entry.route.path,entry.centerId):null;
 let checklistProof:Awaited<ReturnType<typeof authorizeTosChecklistStage>>|null=null;
 let cameraProof:Awaited<ReturnType<typeof authorizeTosCameraStageReview>>|null=null;
 let shiftProof:Awaited<ReturnType<typeof authorizeShiftRuntime>>=null;
 let trainingProof:Awaited<ReturnType<typeof authorizeStaffTrainingCandidate>>=null;
 try{
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:TosV4GateEnv&CameraStageEnv&ShiftServerEnv&Parameters<typeof authorizeTosChecklistStage>[2]&Parameters<typeof authorizeStaffTrainingCandidate>[2]};

  const actor=await authorizeTosV4Staging(incoming,env);
  if(!isTosVNextCenterAuthorized(entry.centerId,actor.centers))forbidden();
  if("view" in entry.route&&(actor.founderMode===true||typeof actor.staffMemberId!=="string"||!actor.staffMemberId||typeof actor.userId!=="string"||!actor.userId))forbidden();
  // PAP-946: launcher proof is scoped to the currently authorized Home Center.
  // The canonical page and BFF independently repeat server-side admission.
  if(entry.route.app==="home"&&env.TOS_TRAINING_RUNTIME_ADMISSION==="enabled"&&incoming.get("host")===TOS_STAGING_RETURN_HOST&&actor.founderMode===false){
   const effective=entry.centerId??(Array.isArray(actor.centers)&&typeof actor.centers[0]?.id==="string"?actor.centers[0].id:null);
   if(effective&&isTosVNextCenterAuthorized(effective,actor.centers)){
    trainingProof=await authorizeStaffTrainingCandidate(new URL(tosVNextScopedHref("/tos/training/progress",effective),"https://"+TOS_STAGING_RETURN_HOST),incoming,env);
   }
  }
  const checklist=configuredChecklistStage(env);
  if(checklist&&entry.route.app==="classroom"&&"view" in entry.route&&entry.route.view==="opening"&&entry.centerId===checklist.centerId&&actor.userId===checklist.tosActorId&&incoming.get("host")===CHECKLIST_STAGE_HOST.TOS){
   checklistProof=await authorizeTosChecklistStage({centerId:entry.centerId,runningClassId:entry.route.runningClassId,localDate:entry.route.localDate},incoming,env);
  }
  if(entry.route.app==="shift"&&pathname===entry.route.path&&incoming.get("host")===CAMERA_STAGE_HOST.TOS&&actor.founderMode!==true&&typeof actor.staffMemberId==="string"&&actor.staffMemberId&&typeof actor.userId==="string"){
   const effective=entry.centerId??(Array.isArray(actor.centers)&&typeof actor.centers[0]?.id==="string"?actor.centers[0].id:null);
   if(effective&&isTosVNextCenterAuthorized(effective,actor.centers)){
    const url=new URL(tosVNextScopedHref(entry.route.path,entry.centerId),"https://"+CAMERA_STAGE_HOST.TOS);
    const review=configuredTosShiftCameraReview(url,env,actor.userId,effective);
    if(review)cameraProof=await authorizeTosCameraStageReview(review.reviewUrl,incoming,env,review.actorId);
    if(!cameraProof&&entry.route.tab==="today"&&entry.centerId)shiftProof=await authorizeShiftRuntime(url,incoming,env,entry);
   }
  }
 }catch(error){
  if(error instanceof TosV4GateError&&error.status===404)notFound();
  if((error instanceof TeamAuthError||error instanceof TosV4GateError)&&error.status===401)redirect(tosStagingAuthPath("/staff-login",returnTo));
  if(error instanceof TosV4GateError&&error.code==="ACCESS_STAFF_PASSWORD_CHANGE_REQUIRED")redirect(tosStagingAuthPath("/staff-password/change",returnTo));
  forbidden();
 }
 if(pathname!==entry.route.path)redirect(tosVNextScopedHref(entry.route.path,entry.centerId));
 if(checklistProof)return <TosChecklistStageReview key={checklistProof.actorId+":"+checklistProof.centerId+":"+pathname} proof={checklistProof}/>;
 if(cameraProof)return <TosCameraStageReview key={cameraProof.actorId+":"+cameraProof.centerId+":"+pathname} proof={{...cameraProof,canonical:true,canonicalPath:pathname}}/>;
 return <TosVNextIntegrationClient progressiveHome canonicalEntry={entry} runtimeProof={shiftProof} trainingProof={trainingProof}/>;
}
