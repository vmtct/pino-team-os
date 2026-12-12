import {getCloudflareContext} from "@opennextjs/cloudflare";
import {headers} from "next/headers";
import {forbidden,notFound} from "next/navigation";
import {authorizeHoProductionCentersForRender} from "@/lib/ho-production-render-auth.server";
import {HO_PRODUCTION_HOSTNAME,hoProductionNativeBeEnabled,hoProductionAccessReadsEnabled} from "@/lib/ho-production-admission";
import {M11_HO_MISSIONS_PAGE,m11HoLearningPage,m11HoLearningPermissions} from "@/lib/ho-m11-learning-contract";
import {authorizeHoShell,type HoEnv} from "@/lib/ho-auth";
import {HO_STAGING_HOSTNAME,normalizeHostname} from "@/lib/host-boundary";
import {MissionMediaStageReview} from "./MissionMediaStageReview";
import {isMissionMediaReviewQuery,isMissionMediaReviewLocation,missionMediaReviewAllowed} from "./mission-media-stage-admission";
import {HoMissionsTdd} from "./HoMissionsTdd";
import {parseMissionIntegratedQuery,hasMissionM1Permissions} from "./mission-m1-query";
export const dynamic="force-dynamic";
/** PAP-2394 M3 — authenticated canonical HO route, real Core transport only. */
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const params=new URLSearchParams();
 for(const [key,value] of Object.entries(await searchParams)){
  if(typeof value==="string")params.append(key,value);
  else if(Array.isArray(value))for(const item of value)params.append(key,item);
 }
 const mediaReview=isMissionMediaReviewQuery(params);
 if(!mediaReview&&!parseMissionIntegratedQuery(params))notFound();
 const incoming=new Headers(await headers());
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoEnv&{HO_MISSION_MEDIA_STAGE_REVIEW?:string}};
 if(incoming.get("host")===HO_PRODUCTION_HOSTNAME){
  if(!hoProductionNativeBeEnabled(env)||!m11HoLearningPage(M11_HO_MISSIONS_PAGE,params)||env.HO_MISSION_MEDIA_STAGE_REVIEW==="1")notFound();
  const actor=await authorizeHoProductionCentersForRender();if(!m11HoLearningPermissions("missions",actor.permissionKeys))forbidden();
  return <HoMissionsTdd key={actor.userId} productionActor={actor.userId} productionAccessReadOnly={hoProductionAccessReadsEnabled(env)}/>;
 }
 if(env.APP_ENV!=="staging"||normalizeHostname(incoming.get("host")||"")!==HO_STAGING_HOSTNAME)notFound();
 const actor=await authorizeHoShell(incoming,env);
 if(!actor.entitled||!hasMissionM1Permissions(actor.permissionKeys))forbidden();
 // PAP-2532: trusted Staging config selects the isolated native module fixture.
 // Compatibility link opens the same fixture Detail; real UUIDv7 links stay live.
 if(mediaReview||(env.HO_MISSION_MEDIA_STAGE_REVIEW==="1"&&isMissionMediaReviewLocation(params))){
  if(!missionMediaReviewAllowed(env.APP_ENV,normalizeHostname(incoming.get("host")||""),env.HO_MISSION_MEDIA_STAGE_REVIEW,params,actor))notFound();
  return <MissionMediaStageReview key={actor.userId+(mediaReview?":detail":":table")} actorId={actor.userId} openDetail={mediaReview}/>;
 }
 return <HoMissionsTdd key={actor.userId}/>;
}
