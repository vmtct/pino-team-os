/** PAP-2451: server-only read adapter for the future canonical Classroom ingress.
 * Call with scope obtained from the validated server route, not request-supplied identity.
 * Existing Core authorization remains authoritative; never write or return live records.
 */
import {configuredChecklistStage,CHECKLIST_STAGE_HOST,type ChecklistStageEnv} from "./pap2451-checklist-stage-route";
import {authorizeTosV4Staging,type TosV4GateEnv} from "./tos-v4-staging-gate";
import {teamCredentialFromHeaders} from "./team-auth";
import {callWorkforceCoreWithCredential} from "./workforce-core";
import {callTosLearningCoreWithCredential,type TosLearningCoreBinding} from "./tos-learning-core";
import {assignmentActiveNow,resolveTosAppAccess} from "./tos-app-access";
import type {Assignment} from "./workforce-api";
import {parseClassOpening,type ClassOpeningScope} from "./tos-class-opening-client";
import {verifyTosChecklistReviewProof} from "./pap2451-tos-checklist-proof";
import {checklistTosProofRequest} from "./pap2451-tos-checklist-stage-client";
type Env=TosV4GateEnv&ChecklistStageEnv&{PINO_TOS_LEARNING_CORE:TosLearningCoreBinding};
const fail=():never=>{throw Error("Checklist TOS stage admission denied");};
function object(v:unknown):Record<string,unknown>{if(!v||typeof v!=="object"||Array.isArray(v))return fail();return v as Record<string,unknown>;}
function checked(response:{status:number;body:unknown}){if(response.status!==200)return fail();return object(response.body).data;}
function localMinute(now:Date,zone:string){const parts=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now);const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day+"T"+p.hour+":"+p.minute;}
export async function authorizeTosChecklistStage(scope:ClassOpeningScope,headers:Headers,env:Env,clock:()=>Date=()=>new Date()){
 if(typeof window!=="undefined"||headers.get("host")!==CHECKLIST_STAGE_HOST.TOS)return fail();
 const config=configuredChecklistStage(env);if(!config||scope.centerId!==config.centerId)return fail();
 const credential=await teamCredentialFromHeaders(headers,env,"TOS");if(credential.kind!=="password")return fail();
 const workforce=async(path:string,body?:object)=>checked(await callWorkforceCoreWithCredential(env.PINO_WORKFORCE_CORE,{method:"GET",path,body},credential));
 const learning=async(path:string,body:object)=>checked(await callTosLearningCoreWithCredential(env.PINO_TOS_LEARNING_CORE,{method:"GET",path,body},credential));
 const checkActor=async()=>{
  const actor=await authorizeTosV4Staging(headers,env);
  if(actor.userId!==config.tosActorId||actor.founderMode===true||typeof actor.staffMemberId!=="string"||!actor.staffMemberId||!Array.isArray(actor.centers))return fail();
  const centers=actor.centers.map(object),matches=centers.filter(c=>c.id===scope.centerId);
  if(matches.length!==1||typeof matches[0].timeZone!=="string"||!matches[0].timeZone)return fail();
  return {actor,zone:matches[0].timeZone,staffMemberId:actor.staffMemberId,centerIds:centers.map(c=>c.id).filter((id):id is string=>typeof id==="string")};
 };
 const initial=await checkActor(),zone=initial.zone;
 const currentLocalDate=()=>localMinute(clock(),zone).slice(0,10);
 const previousDate=new Date(scope.localDate+"T00:00:00Z");previousDate.setUTCDate(previousDate.getUTCDate()-1);
 return verifyTosChecklistReviewProof(config,scope,{
  currentLocalDate,
  actor:async()=>{
   const current=await checkActor();if(current.zone!==zone||current.staffMemberId!==initial.staffMemberId)return fail();
   const rows=await workforce("/schedule",{centerId:scope.centerId,startDate:previousDate.toISOString().slice(0,10),endDate:scope.localDate});
   if(!Array.isArray(rows)||rows.some(r=>object(r).centerId!==scope.centerId))return fail();
   const assignments=rows as Assignment[],nowLocal=localMinute(clock(),zone);
   // Canonical operational planning now projects Teacher responsibilities as RUNNING_CLASS.
   // Admit only the requested class on an active Center assignment; legacy SESSION still
   // requires both existing exact Core occurrence checks below.
   const exactClassTeacher=assignments.some(row=>row.centerId===scope.centerId&&assignmentActiveNow(row,nowLocal)&&
    row.roleAssignments?.some(role=>role.roleType==="TEACHER"&&role.targetType==="RUNNING_CLASS"&&role.targetId===scope.runningClassId));
   const classroomAllowed=exactClassTeacher||resolveTosAppAccess({assignments,centerId:scope.centerId,nowLocal,desktop:false,scheduleReady:true}).classroom;
   return {userId:config.tosActorId,staffMemberId:current.staffMemberId,founderMode:false,credentialKind:"password",centerIds:current.centerIds,classroomAllowed};
  },
  day:async()=>{
   const day=object(await learning("/classroom/day",{centerId:scope.centerId,localDate:scope.localDate}));
   if(day.centerId!==scope.centerId||day.localDate!==scope.localDate||!Array.isArray(day.occurrences))return fail();
   const classes=day.occurrences.map(value=>{const row=object(value);if(typeof row.teachingContextKey!=="string"||typeof row.runningClassId!=="string"||object(row.occurrence).localDate!==scope.localDate)return fail();return {id:row.teachingContextKey,runningClassId:row.runningClassId};});
   return {centerId:scope.centerId,today:scope.localDate,classes};
  },
  opening:async s=>parseClassOpening(await workforce("/class-opening",{...s}),s),
 });
}

/** Same read-only handler used by the route and isolated Core binding tests. */
export async function handleTosChecklistStageProof(request:Request,loadEnv:()=>Promise<Env>,clock:()=>Date=()=>new Date()){
 const opts={headers:{"cache-control":"no-store"}};
 if(request.method!=="GET")return Response.json({error:{code:"METHOD_NOT_ALLOWED"}},{...opts,status:405,headers:{...opts.headers,allow:"GET"}});
 const scope=checklistTosProofRequest(new URL(request.url));
 if(!scope||request.headers.get("host")!==CHECKLIST_STAGE_HOST.TOS)return Response.json({error:{code:"NOT_FOUND"}},{...opts,status:404});
 try{
  const data=await authorizeTosChecklistStage(scope,request.headers,await loadEnv(),clock);
  return Response.json({data},opts);
 }catch{return Response.json({error:{code:"REVIEW_DENIED"}},{...opts,status:403});}
}
