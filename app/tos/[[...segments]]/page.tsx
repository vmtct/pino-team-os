import {configuredChecklistStage,CHECKLIST_STAGE_HOST} from "@/lib/pap2451-checklist-stage-route";
import {authorizeTosChecklistStage} from "@/lib/pap2451-tos-checklist-admission.server";
import {TosChecklistStageReview} from "@/app/components/tos-vnext/TosChecklistStageReview";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {headers} from "next/headers";
import type {ComponentProps} from "react";
import {notFound,redirect,forbidden} from "next/navigation";
import {authorizeTosV4Staging,authorizeTosV4Production,TosV4GateError,type TosV4GateEnv} from "@/lib/tos-v4-staging-gate";
import {TeamAuthError} from "@/lib/team-auth";
import {configuredTosShiftCameraReview,CAMERA_STAGE_HOST,type CameraStageEnv} from "@/lib/pap1612-camera-stage-route";
import {authorizeTosCameraStageReview} from "@/lib/pap1612-camera-stage-admission.server";
import {TosCameraStageReview} from "@/app/components/tos-vnext/TosCameraStageReview";
import {authorizeShiftRuntime,type ShiftServerEnv} from "@/lib/pap1431-shift-runtime-admission.server";
import {resolveTosVNextHomeShiftEntry,isTosVNextCenterAuthorized,tosVNextScopedHref} from "@/lib/tos-vnext-canonical-entry";
import TosVNextIntegrationClient from "@/app/prototype/tos-vnext-integration/TosVNextIntegrationClient";
import {TosM11Shell} from "@/app/components/tos-vnext/TosM11Shell";
import {nativeTosShiftEnabled,nativeTosContextReadsEnabled,nativeTosStationReadsEnabled,nativeTosClassroomReadsEnabled,m11TosShiftScope} from "@/lib/tos-m11-native-shift";
import {nativeTosReceptionEnabled,nativeTosPassWriteEnabled} from "@/lib/tos-m11-native-reception";
import {m11TosShellEnabled,validateM11ShellCenters,m11SelectCenter,M11_TOS_ROUTE_HEADER} from "@/lib/team-m11-shell-admission";
import {resolveTosVNextStaticPath} from "@/lib/tos-vnext-pathnames";
import {TOS_STAGING_RETURN_HOST,tosStagingAuthPath} from "@/lib/tos-staging-return-to";

export const dynamic="force-dynamic";
/** PAP-2450 canonical six-app navigation; existing Core authorization remains authoritative. */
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
 // A gate rejection terminates the request; JSX is constructed only after admission.
 function rejectGate(error:unknown):never{
  if(error instanceof TosV4GateError&&error.status===404)notFound();
  if((error instanceof TeamAuthError||error instanceof TosV4GateError)&&error.status===401)redirect(tosStagingAuthPath("/staff-login",returnTo));
  if(error instanceof TosV4GateError&&error.code==="ACCESS_STAFF_PASSWORD_CHANGE_REQUIRED")redirect(tosStagingAuthPath("/staff-password/change",returnTo));
  forbidden();
 }
 type GateEnv=TosV4GateEnv&CameraStageEnv&ShiftServerEnv&Parameters<typeof authorizeTosChecklistStage>[2];
 let env:GateEnv;
 try{
  const context=await getCloudflareContext({async:true}) as unknown as {env:GateEnv};
  env=context.env;
 }catch(error){return rejectGate(error);}
 if(incoming.get("host")==="tos.pinohouse.art"){
  let productionView:{kind:"native";key:string;props:NonNullable<ComponentProps<typeof TosVNextIntegrationClient>>}|{kind:"shell";props:ComponentProps<typeof TosM11Shell>};
  try{
   const route=resolveTosVNextStaticPath(pathname);
   if(!m11TosShellEnabled(env,"tos.pinohouse.art")||!route||"view" in entry.route||incoming.get(M11_TOS_ROUTE_HEADER)!==route.path)throw new TosV4GateError(404,"PRODUCTION_NOT_ADMITTED");
   const actor=await authorizeTosV4Production(incoming,env);
   const centers=validateM11ShellCenters(actor.centers);
   const center=centers?m11SelectCenter(centers,entry.centerId):null;
   if(!centers||!center)throw new TosV4GateError(403,"CENTER_SCOPE_DENIED");
   if(nativeTosShiftEnabled(env,"tos.pinohouse.art")&&(route.app==="home"||route.app==="shift")){
    const scope=m11TosShiftScope(actor,center.id);if(!scope)throw new TosV4GateError(403,"STAFF_SCOPE_INVALID");
    productionView={kind:"native",key:scope.actorId+":"+scope.centerId+":"+route.path,props:{progressiveHome:true,canonicalEntry:{route,centerId:center.id},nativeShiftScope:scope}};
   }
   else if(route.app==="reception"&&nativeTosReceptionEnabled(env,"tos.pinohouse.art")){
    const scope=m11TosShiftScope(actor,center.id);if(!scope)throw new TosV4GateError(403,"STAFF_SCOPE_INVALID");
    productionView={kind:"native",key:scope.actorId+":"+scope.centerId+":"+route.path,props:{progressiveHome:true,canonicalEntry:{route,centerId:center.id},nativeShiftScope:scope,nativeReception:{passWrites:nativeTosPassWriteEnabled(env,"tos.pinohouse.art")}}};
   }
   else if((route.app==="shift-lead"||route.app==="training")&&nativeTosContextReadsEnabled(env,"tos.pinohouse.art")){
    const scope=m11TosShiftScope(actor,center.id);if(!scope)throw new TosV4GateError(403,"STAFF_SCOPE_INVALID");
    productionView={kind:"native",key:scope.actorId+":"+scope.centerId+":"+route.path,props:{progressiveHome:true,canonicalEntry:{route,centerId:center.id},nativeShiftScope:scope,nativeContextReads:true}};
   }
   else if(route.app==="station"&&nativeTosStationReadsEnabled(env,"tos.pinohouse.art")){
    const scope=m11TosShiftScope(actor,center.id);if(!scope)throw new TosV4GateError(403,"STAFF_SCOPE_INVALID");
    productionView={kind:"native",key:scope.actorId+":"+scope.centerId+":"+route.path,props:{progressiveHome:true,canonicalEntry:{route,centerId:center.id},nativeShiftScope:scope,nativeStationReads:true}};
   }
   else if(route.app==="classroom"&&nativeTosClassroomReadsEnabled(env,"tos.pinohouse.art")){
    const scope=m11TosShiftScope(actor,center.id);if(!scope)throw new TosV4GateError(403,"STAFF_SCOPE_INVALID");
    productionView={kind:"native",key:scope.actorId+":"+scope.centerId+":"+route.path,props:{progressiveHome:true,canonicalEntry:{route,centerId:center.id},nativeShiftScope:scope,nativeClassroomReads:true}};
   }
   // Unqualified other app integrations remain locked until their scoped contracts are ready.
   else productionView={kind:"shell",props:{path:route.path,center,centers}};
  }catch(error){return rejectGate(error);}
  if(productionView.kind==="shell")return <TosM11Shell {...productionView.props}/>;
  const {nativeShiftScope:scope,...props}=productionView.props;
  return <TosVNextIntegrationClient key={productionView.key} {...props} nativeShiftScope={scope}/>;
 }
 try{
  const actor=await authorizeTosV4Staging(incoming,env);
  if(!isTosVNextCenterAuthorized(entry.centerId,actor.centers))forbidden();
  const newStaffEntry=entry.route.app!=="home"&&entry.route.app!=="shift"&&entry.route.app!=="classroom";
  if(("view" in entry.route||newStaffEntry)&&(actor.founderMode===true||typeof actor.staffMemberId!=="string"||!actor.staffMemberId||typeof actor.userId!=="string"||!actor.userId))forbidden();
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
 }catch(error){return rejectGate(error);}
 if(pathname!==entry.route.path)redirect(tosVNextScopedHref(entry.route.path,entry.centerId));
 if(checklistProof)return <TosChecklistStageReview key={checklistProof.actorId+":"+checklistProof.centerId+":"+pathname} proof={checklistProof}/>;
 if(cameraProof)return <TosCameraStageReview key={cameraProof.actorId+":"+cameraProof.centerId+":"+pathname} proof={{...cameraProof,canonical:true,canonicalPath:pathname}}/>;
 return <TosVNextIntegrationClient progressiveHome canonicalEntry={entry} runtimeProof={shiftProof}/>;
}
