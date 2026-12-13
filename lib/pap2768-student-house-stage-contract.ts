/** PAP-2768 M1B: synthetic review admission only. No feature permission, write or route registration. */
import {PAP2768_STATION_ROUTE,PAP2768_TV_ROUTE} from "./pap2768-student-house-native-route";
export const STUDENT_HOUSE_STAGE_HOST="tos.staging.pinohouse.art";
export type StudentHouseStageEnv={APP_ENV?:string;STUDENT_HOUSE_M1_REVIEW?:string;STUDENT_HOUSE_M1_REVIEW_ACTOR_ID?:string;STUDENT_HOUSE_M1_REVIEW_CENTER_ID?:string};
export type StudentHouseStageConfig=Readonly<{actorId:string;centerId:string}>;
export type StudentHouseStageSurface="STATION"|"TV";
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const mockPrefix="00000000-0000-7000-8000-000000000";
function realScope(x:unknown):x is string{return typeof x==="string"&&uuid7.test(x)&&!x.startsWith(mockPrefix);}
export function configuredStudentHouseStage(env:StudentHouseStageEnv):StudentHouseStageConfig|null{
 const actorId=env.STUDENT_HOUSE_M1_REVIEW_ACTOR_ID,centerId=env.STUDENT_HOUSE_M1_REVIEW_CENTER_ID;
 return env.APP_ENV==="staging"&&env.STUDENT_HOUSE_M1_REVIEW==="enabled"&&realScope(actorId)&&realScope(centerId)&&actorId!==centerId?Object.freeze({actorId,centerId}):null;
}
export function studentHouseStageRoute(url:URL,config:StudentHouseStageConfig):StudentHouseStageSurface|null{
 if(url.origin!=="https://"+STUDENT_HOUSE_STAGE_HOST||url.hash||url.username||url.password||!realScope(config.centerId)||!realScope(config.actorId)||config.centerId===config.actorId)return null;
 if(url.pathname===PAP2768_TV_ROUTE)return url.search?null:"TV";
 if(url.pathname!==PAP2768_STATION_ROUTE)return null;
 const q=url.searchParams;
 if(q.size!==0&&(q.size!==1||q.getAll("centerId").length!==1||q.get("centerId")!==config.centerId))return null;
 return "STATION";
}
export type StudentHouseStageActor=Readonly<{userId:unknown;staffMemberId:unknown;founderMode:unknown;centers:unknown;credentialKind:unknown}>;
export type StudentHouseStageProof=Readonly<{actorId:string;staffMemberId:string;centerId:string;surface:StudentHouseStageSurface}>;
export type StudentHouseStageDependencies={
 actor:()=>Promise<StudentHouseStageActor>;
 canReadStation:(centerId:string)=>Promise<boolean>;
 canViewPublishedHouse:(centerId:string,policyRef:string)=>Promise<boolean>;
};
function deny():never{throw Error("Student House review admission denied");}
/** Both capabilities are required because the approved Station fixture contains a TV mirror.
 * Independently authorize the actual Center and real Policy, never pass live payloads to the synthetic renderer.
 */
export async function verifyStudentHouseStageProof(url:URL,env:StudentHouseStageEnv,deps:StudentHouseStageDependencies):Promise<StudentHouseStageProof>{
 const config=configuredStudentHouseStage(env);if(!config)return deny();
 const surface=studentHouseStageRoute(url,config);if(!surface)return deny();
 const check=async()=>{
  const actor=await deps.actor();
  if(actor.credentialKind!=="password"||actor.userId!==config.actorId||actor.founderMode!==false||typeof actor.staffMemberId!=="string"||!realScope(actor.staffMemberId)||!Array.isArray(actor.centers)||actor.centers.filter(c=>c&&typeof c==="object"&&c.id===config.centerId).length!==1)return deny();
  return actor.staffMemberId;
 };
 const staffMemberId=await check();
 if(await deps.canReadStation(config.centerId)!==true||await deps.canViewPublishedHouse(config.centerId,"tvp2-house-ambient-"+config.centerId)!==true)return deny();
 if(await check()!==staffMemberId)return deny();
 return Object.freeze({actorId:config.actorId,staffMemberId,centerId:config.centerId,surface});
}
