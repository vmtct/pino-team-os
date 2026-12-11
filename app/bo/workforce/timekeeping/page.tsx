import {TimekeepingView} from "./TimekeepingView";
import {TimekeepingCameraStageReview} from "./TimekeepingCameraStageReview";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {headers} from "next/headers";
import {forbidden,notFound,redirect} from "next/navigation";
import {m11BoNativeBeEnabled} from "@/lib/bo-m11-native-be";
import {M11_TIMEKEEPING_PAGE,m11TimekeepingPage,m11TimekeepingHref} from "@/lib/bo-m11-timekeeping-contract";
import {M11_BO_ROUTE_HEADER,M11_BO_CENTER_HEADER} from "@/lib/team-m11-shell-admission";
import {authorizeM11BoOperations} from "@/lib/bo-m11-workforce-auth";
import {authorizeBoShell} from "@/lib/bo-shell-gate";
import type {BoReadEnv} from "@/lib/bo-read-handler";
import {authorizeBoEvidenceRuntime,type BoEvidenceRuntimeEnv} from "@/lib/pap1432-bo-evidence-admission.server";
import {authorizeBoCameraStageReview} from "@/lib/pap1612-camera-stage-admission.server";
import {CAMERA_STAGE_HOST,CAMERA_STAGE_PATH,configuredCameraReview,parseCameraStageReview,type CameraStageEnv} from "@/lib/pap1612-camera-stage-route";
export const dynamic="force-dynamic";
export default async function TimekeepingPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const query=await searchParams;
 const explicit="cameraReview" in query;
 const incoming=new Headers(await headers());
 if(incoming.get("host")==="bo.pinohouse.art"){
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoReadEnv};
  if(m11BoNativeBeEnabled(env,"bo.pinohouse.art")){
   const q=new URLSearchParams();for(const [k,v] of Object.entries(query)){if(v===undefined)continue;if(typeof v!=="string")notFound();q.set(k,v);}
   const parsed=m11TimekeepingPage(M11_TIMEKEEPING_PAGE,q),selected=incoming.get(M11_BO_CENTER_HEADER);
   if(!parsed||incoming.get(M11_BO_ROUTE_HEADER)!==M11_TIMEKEEPING_PAGE||selected===null||parsed.centerId!==(selected==="none"?null:selected))notFound();
   const proof=await authorizeM11BoOperations(incoming,env,parsed.path,parsed.centerId).catch(()=>forbidden());
   const actor=await authorizeBoShell(incoming,env).catch(()=>forbidden());
   if(!actor.staffMemberId||!actor.permissionKeys.includes("staff.timekeeping.view"))forbidden();
   if(q.get("centerId")!==proof.selected.id||q.has("f_center"))redirect(m11TimekeepingHref(q,proof.selected.id));
   return <TimekeepingView productionScope={{actorId:actor.userId,centerId:proof.selected.id,canCorrect:actor.permissionKeys.includes("staff.timekeeping.correct")}}/>;
  }
 }
 if(incoming.get("host")!==CAMERA_STAGE_HOST.BO){
  if(explicit)notFound();
  return <TimekeepingView/>;
 }
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoReadEnv&CameraStageEnv&BoEvidenceRuntimeEnv};
 const url=new URL("https://"+CAMERA_STAGE_HOST.BO+CAMERA_STAGE_PATH.BO);
 for(const [key,value] of Object.entries(query)){if(typeof value==="string")url.searchParams.append(key,value);else if(Array.isArray(value))for(const item of value)url.searchParams.append(key,item);}
 if(!explicit){
  if(env.BO_TIMEKEEPING_EVIDENCE_RUNTIME==="enabled"){
   const runtime=await authorizeBoEvidenceRuntime(url,incoming,env).catch(()=>null);
   return <TimekeepingView runtimeEvidence={runtime??undefined}/>;
  }
  const review=configuredCameraReview("BO",url,env);
  if(!review)return <TimekeepingView/>;
  const proof=await authorizeBoCameraStageReview(review.reviewUrl,incoming,env,review.actorId).catch(()=>null);
  return proof?<TimekeepingCameraStageReview key={proof.actorId+":"+proof.centerId} proof={{...proof,canonical:true}}/>:<TimekeepingView/>;
 }
 if(!parseCameraStageReview("BO",url,env))notFound();
 const proof=await authorizeBoCameraStageReview(url,incoming,env).catch(()=>forbidden());
 return <TimekeepingCameraStageReview key={proof.actorId+":"+proof.centerId} proof={proof}/>;
}
