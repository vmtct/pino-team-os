import {getCloudflareContext} from "@opennextjs/cloudflare";
import {headers} from "next/headers";
import {forbidden,notFound} from "next/navigation";
import {authorizeHoShell,type HoEnv} from "@/lib/ho-auth";
import {HO_STAGING_HOSTNAME,normalizeHostname} from "@/lib/host-boundary";
import {MissionMediaStageReview} from "./MissionMediaStageReview";
import {isMissionMediaReviewQuery,missionMediaReviewAllowed} from "./mission-media-stage-admission";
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
 if(env.APP_ENV!=="staging"||normalizeHostname(incoming.get("host")||"")!==HO_STAGING_HOSTNAME)notFound();
 const actor=await authorizeHoShell(incoming,env);
 if(!actor.entitled||!hasMissionM1Permissions(actor.permissionKeys))forbidden();
 // PAP-2822 / PAP-2532: only explicit Media review navigation selects the fixture.
 // Preserve the existing Staging flag, actor checks and explicit review link.
 if(mediaReview){
  if(!missionMediaReviewAllowed(env.APP_ENV,normalizeHostname(incoming.get("host")||""),env.HO_MISSION_MEDIA_STAGE_REVIEW,params,actor))notFound();
  return <MissionMediaStageReview key={actor.userId+":detail"} actorId={actor.userId} openDetail={true}/>;
 }
 return <HoMissionsTdd key={actor.userId}/>;
}
