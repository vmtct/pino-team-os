import {TosVNextShiftLead} from "@/app/components/tos-vnext/TosVNextShiftLead";
import {loadShiftLeadWorkspace,type ShiftLeadServerEnv} from "@/lib/tos-shift-lead-entry.server";
import {guestSessionAvailable} from "@/lib/tos-entry-reads";
import {selectLessonReviewProof,type LessonReviewEnv} from "@/lib/pap2524-lesson-review-adapter";
import {privatePilot} from "@/lib/pap2524-lesson-runtime-guard";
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
import type {UnscheduledReviewEnv} from "@/lib/pap2906-unscheduled-stage";
import {shiftRuntimeRoute} from "@/lib/pap1431-shift-runtime-admission";
import {authorizeShiftRuntime,type ShiftServerEnv} from "@/lib/pap1431-shift-runtime-admission.server";
import {resolveTosVNextHomeShiftEntry,isTosVNextCenterAuthorized,tosVNextScopedHref} from "@/lib/tos-vnext-canonical-entry";
import TosVNextIntegrationClient from "@/app/prototype/tos-vnext-integration/TosVNextIntegrationClient";
import {TOS_STAGING_RETURN_HOST,tosStagingAuthPath} from "@/lib/tos-staging-return-to";
import {PAP2768_STATION_ROUTE} from "@/lib/pap2768-student-house-native-route";
import {configuredStudentHouseStage,studentHouseStageRoute,STUDENT_HOUSE_STAGE_HOST} from "@/lib/pap2768-student-house-stage-contract";
import {studentHouseStageUrl} from "@/lib/pap2768-student-house-stage-ingress";
import {authorizeStudentHouseStage,type StudentHouseAdmissionEnv} from "@/lib/pap2768-student-house-stage-admission.server";
import {StudentHouseStageReview} from "@/app/components/tos-vnext/StudentHouseStageReview";
import {configuredNativeGiftStage,nativeGiftStageSurface,type NativeGiftStageProof} from "@/lib/pap2768-student-house-native-stage";
import {authorizeNativeGiftStage} from "@/lib/pap2768-student-house-stage-admission.server";
import {configuredPathwayReview,pathwayReviewCandidate} from "@/lib/pap2917-pathway-review-admission";
import {authorizePathwayReview,type PathwayReviewServerEnv} from "@/lib/pap2917-pathway-review-admission.server";
import {TosPathwayStageReview} from "@/app/components/tos-vnext/TosPathwayStageReview";

export const dynamic="force-dynamic";
/** PAP-2450 first canonical entry; the existing Core gate remains authoritative. */
export default async function TosCanonicalPage({params,searchParams}:{
 params:Promise<{segments?:string[]}>;searchParams:Promise<Record<string,string|string[]|undefined>>;
}){
 const {segments}=await params;
 const pathname="/tos"+(segments?.length?"/"+segments.join("/"):"");
 const query=await searchParams;
 const incoming=new Headers(await headers());
 // PAP-944 local synthetic-only M1A; exact canonical pathname, no query selector.
 if(process.env.NODE_ENV==="development" && process.env.PAP938_VNEXT_LOCAL_PREVIEW==="true" && incoming.get("host")==="127.0.0.1:13147" && pathname==="/tos/shift-lead" && Object.keys(query).length===0)return <TosVNextShiftLead centerId="fixture" workDate="2026-12-28" localFixture/>;
 // PAP-2768 exact synthetic Station only. Never activate another TOS app or business runtime.
 if(pathname===PAP2768_STATION_ROUTE&&incoming.get("host")===STUDENT_HOUSE_STAGE_HOST){
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:StudentHouseAdmissionEnv};
  const config=configuredStudentHouseStage(env);
  if(config){
   const url=studentHouseStageUrl(pathname,query);
   if(studentHouseStageRoute(url,config)!=="STATION")notFound();
   let proof:Awaited<ReturnType<typeof authorizeStudentHouseStage>>;
   try{proof=await authorizeStudentHouseStage(url,incoming,env)}catch{forbidden();}
   return <StudentHouseStageReview key={proof.actorId+":"+proof.staffMemberId+":"+proof.centerId+":STATION"} proof={proof}/>;
  }
 }
 // Existing resolver, route scope, Camera/Checklist and runtime branches remain unchanged.
 const entry=resolveTosVNextHomeShiftEntry(pathname,query);
 if(!entry)notFound();
 const returnTo=incoming.get("host")===TOS_STAGING_RETURN_HOST?tosVNextScopedHref(entry.route.path,entry.centerId):null;
 let checklistProof:Awaited<ReturnType<typeof authorizeTosChecklistStage>>|null=null;
 let cameraProof:Awaited<ReturnType<typeof authorizeTosCameraStageReview>>|null=null;
 let shiftActor:{userId:string;staffMemberId:string;centerId:string}|undefined;
 let classActor: {userId:string;staffMemberId:string;centerId:string}|undefined;
 let shiftProof:Awaited<ReturnType<typeof authorizeShiftRuntime>>=null;
 let giftProof:NativeGiftStageProof|undefined;
 let guestSessionEnabled=false;
 let shiftLeadWorkspaceEnabled=false;
 let unscheduledReview=false;
 let assignedLessons=false;
 let pathwayProof:Awaited<ReturnType<typeof authorizePathwayReview>>|null=null;
 try{
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:{APP_ENV?:string;TOS_GUEST_HOUSE_MODE?:string}&TosV4GateEnv&CameraStageEnv&ShiftServerEnv&Parameters<typeof authorizeTosChecklistStage>[2]&StudentHouseAdmissionEnv&UnscheduledReviewEnv&PathwayReviewServerEnv&LessonReviewEnv&ShiftLeadServerEnv};

  const actor=await authorizeTosV4Staging(incoming,env);
  guestSessionEnabled=guestSessionAvailable(env);
  shiftLeadWorkspaceEnabled=env.APP_ENV==="staging"&&incoming.get("host")===TOS_STAGING_RETURN_HOST&&env.TOS_SHIFT_LEAD_WORKSPACE_ADMISSION==="enabled";
  if(!isTosVNextCenterAuthorized(entry.centerId,actor.centers))forbidden();
  if(entry.route.app==="shift-lead"){
   if(!entry.centerId||env.TOS_SHIFT_LEAD_WORKSPACE_ADMISSION!=="enabled")forbidden();
   const model=await loadShiftLeadWorkspace(incoming,env,entry.centerId);
   if(!model)forbidden();
   return <TosVNextShiftLead centerId={entry.centerId} workDate={model.scope.workDate} runtimeModel={model}/>;
  }
  if(entry.route.app==="shift"&&pathname==="/tos/shift/today"&&entry.centerId&&actor.founderMode!==true&&typeof actor.userId==="string"&&actor.userId&&typeof actor.staffMemberId==="string"&&actor.staffMemberId){
   shiftActor={userId:actor.userId,staffMemberId:actor.staffMemberId,centerId:entry.centerId};
  }
  if(entry.route.app==="classroom"&&entry.route.path==="/tos/classroom"&&entry.centerId&&actor.founderMode!==true&&typeof actor.userId==="string"&&typeof actor.staffMemberId==="string"&&actor.staffMemberId){
   classActor={userId:actor.userId,staffMemberId:actor.staffMemberId,centerId:entry.centerId};
  }
  // Exact server-configured synthetic M1B review, no URL toggle or ordinary classroom change.
  if(pathwayReviewCandidate(configuredPathwayReview(env),pathname,incoming.get("host")??"",entry.centerId,actor)&&entry.centerId){
   pathwayProof=await authorizePathwayReview(incoming,env,entry.centerId,pathname);
   const reader=selectLessonReviewProof(env,actor,incoming.get("host")??"",entry.centerId);
   assignedLessons=!!reader&&reader.runningClassId===pathwayProof.classId&&reader.localDate===pathwayProof.date&&
    !!privatePilot(env,reader,"fixed")&&!!privatePilot(env,reader,"elective");
  }
  if("view" in entry.route&&(actor.founderMode===true||typeof actor.staffMemberId!=="string"||!actor.staffMemberId||typeof actor.userId!=="string"||!actor.userId))forbidden();
  const giftConfig=configuredNativeGiftStage(env);
  if(giftConfig&&pathname==="/tos"&&actor.userId===giftConfig.actorId&&entry.centerId===giftConfig.centerId&&incoming.get("host")===STUDENT_HOUSE_STAGE_HOST){
   const url=studentHouseStageUrl(pathname,query);
   if(nativeGiftStageSurface(url,giftConfig)==="STATION"){
    // An unavailable optional review must not take down ordinary TOS Home.
    try{giftProof=await authorizeNativeGiftStage(url,incoming,env);}catch{giftProof=undefined;}
   }
  }
  const checklist=configuredChecklistStage(env);
  if(!pathwayProof&&checklist&&entry.route.app==="classroom"&&"view" in entry.route&&entry.route.view==="opening"&&entry.centerId===checklist.centerId&&actor.userId===checklist.tosActorId&&incoming.get("host")===CHECKLIST_STAGE_HOST.TOS){
   checklistProof=await authorizeTosChecklistStage({centerId:entry.centerId,runningClassId:entry.route.runningClassId,localDate:entry.route.localDate},incoming,env);
  }
  if(entry.route.app==="shift"&&pathname===entry.route.path&&incoming.get("host")===CAMERA_STAGE_HOST.TOS&&actor.founderMode!==true&&typeof actor.staffMemberId==="string"&&actor.staffMemberId&&typeof actor.userId==="string"){
   const effective=entry.centerId??(Array.isArray(actor.centers)&&typeof actor.centers[0]?.id==="string"?actor.centers[0].id:null);
   if(effective&&isTosVNextCenterAuthorized(effective,actor.centers)){
    const url=new URL(tosVNextScopedHref(entry.route.path,entry.centerId),"https://"+CAMERA_STAGE_HOST.TOS);
    const review=configuredTosShiftCameraReview(url,env,actor.userId,effective);
    if(review)cameraProof=await authorizeTosCameraStageReview(review.reviewUrl,incoming,env,review.actorId);
    if(!cameraProof&&shiftRuntimeRoute(entry)&&entry.centerId)shiftProof=await authorizeShiftRuntime(url,incoming,env,entry);
    // Staging runtime purity: never hijack canonical /tos/shift/today?centerId=... with M1 mock overlays.
    // Real Core-backed UnscheduledCheckInSheet is live directly in TosVNextShift.
    unscheduledReview=false;
   }
  }
 }catch(error){
  if(error instanceof TosV4GateError&&error.status===404)notFound();
  if((error instanceof TeamAuthError||error instanceof TosV4GateError)&&error.status===401)redirect(tosStagingAuthPath("/staff-login",returnTo));
  if(error instanceof TosV4GateError&&error.code==="ACCESS_STAFF_PASSWORD_CHANGE_REQUIRED")redirect(tosStagingAuthPath("/staff-password/change",returnTo));
  forbidden();
 }
 if(pathname!==entry.route.path)redirect(tosVNextScopedHref(entry.route.path,entry.centerId));
 if(pathwayProof)return <TosPathwayStageReview key={pathname} classContext={pathwayProof} assignedLessons={assignedLessons}/>;
 if(checklistProof)return <TosChecklistStageReview key={checklistProof.actorId+":"+checklistProof.centerId+":"+pathname} proof={checklistProof}/>;
 if(cameraProof)return <TosCameraStageReview key={cameraProof.actorId+":"+cameraProof.centerId+":"+pathname} proof={{...cameraProof,canonical:true,canonicalPath:pathname}}/>;
 return <TosVNextIntegrationClient progressiveHome shiftLeadWorkspaceEnabled={shiftLeadWorkspaceEnabled} guestSessionEnabled={guestSessionEnabled} canonicalEntry={entry} classActor={classActor} shiftActor={shiftActor} runtimeProof={shiftProof} nativeGiftProof={giftProof} unscheduledReview={unscheduledReview} key={tosVNextScopedHref(entry.route.path,entry.centerId)}/>;
}