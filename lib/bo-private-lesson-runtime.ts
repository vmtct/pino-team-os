/** PAP-2524: exact native BO field-only API; no general Mission CRUD admission. */
import {boMissionLessonMappingCandidate} from "./bo-mission-lesson-mapping-bridge-candidate";
import type {teamCredential,TeamAccessEnv} from "./team-auth";
import type {BoAccessCoreBinding} from "./bo-core";
import type {LessonReviewEnv} from "./pap2524-lesson-review-adapter";
import {privateLessonRuntimeMode} from "./pap2524-lesson-runtime-guard";
export type BoPrivateLessonEnv=TeamAccessEnv&LessonReviewEnv&{PINO_BO_CORE:BoAccessCoreBinding};
const host="bo.staging.pinohouse.art";
const id=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const pilotPaths = new Set([
 "/api/bo/learning/missions/01a29290-ac79-7b5c-8515-b03336b59b57/lesson-source",
 "/api/bo/learning/missions/01a29290-aa48-7f99-8880-5fec047644df/lesson-source",
]);
const denied=(status:number)=>Response.json({error:{code:"LESSON_MAPPING_UNAVAILABLE"}},{status,headers:{"cache-control":"private, no-store"}});
export async function handleBoPrivateLessonMapping(request:Request,env:BoPrivateLessonEnv,credentialReader:typeof teamCredential):Promise<Response>{
 const url=new URL(request.url),mission=env.LESSON_M1_REVIEW_MISSION_ID,center=env.LESSON_M1_REVIEW_CENTER_ID;
 const allowedPath=pilotPaths.has(url.pathname)
  ? center==="01a2724a-8c36-7c8f-ad95-d9e3521fff6d"
  : url.pathname==="/api/bo/learning/missions/"+mission+"/lesson-source";
 if(privateLessonRuntimeMode(env)!=="qa-private"||!mission||!id.test(mission)||!center||!id.test(center)||url.origin!=="https://"+host||request.headers.get("host")!==host||!allowedPath)return denied(404);
 if(request.method!=="GET"&&request.method!=="PATCH")return denied(405);
 if(request.method==="GET"&&(url.searchParams.size!==1||url.searchParams.get("centerId")!==center))return denied(404);
 // PATCH center/mission/actor is rechecked by Core before any write.
 try{
  const credential=await credentialReader(request,env,"BO");
  if(credential.kind==="support")return denied(403);
  return boMissionLessonMappingCandidate(request,env,credential);
 }catch(e){return denied(e instanceof Error && "status" in e && e.status===401 ? 401 : 503);}
}
