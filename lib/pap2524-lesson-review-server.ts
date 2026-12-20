/** PAP-2524 M1B QA-only server boundary. Existing Core reads stay authoritative. */
import type {LessonDocument,LessonRef} from "../app/components/tos-vnext/LessonReader";
import {selectLessonReviewProof,type LessonReviewEnv,type LessonReviewProof} from "./pap2524-lesson-review-adapter";
import {approvedLessonReviewDocument} from "./pap2524-lesson-review-document";
import {assignmentScopeForCandidate,type AssignmentV18bToday} from "./tos-mission-assignment-workflow";
import type {TosMissionAssignmentScope,TosMissionAssignmentRecord} from "./tos-mission-assignment-api";
import type {TosScopedMissionChoice} from "./tos-specialty-mission-availability";
import {privateLessonRuntimeMode,privatePilot} from './pap2524-lesson-runtime-guard';
type Actor=Parameters<typeof selectLessonReviewProof>[1];
export type LessonReviewPorts={assigned?:(scope:TosMissionAssignmentScope)=>Promise<TosMissionAssignmentRecord[]>;actor:()=>Promise<Actor>;day:(centerId:string,date:string)=>Promise<AssignmentV18bToday>;assignment:(scope:TosMissionAssignmentScope,id:string)=>Promise<TosMissionAssignmentRecord>;choices:(scope:TosMissionAssignmentScope&{pathProgramId:string})=>Promise<readonly TosScopedMissionChoice[]>;privateDocument?:(scope:TosMissionAssignmentScope,assignment:TosMissionAssignmentRecord)=>Promise<LessonDocument|null>};
const host="tos.staging.pinohouse.art",path="/api/workforce/lesson-review";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
type Query={pilot?:string;mode:"admission"|"document"|"fixture";centerId:string;runningClassId:string;localDate:string;studentId?:string;missionId?:string;assignmentId?:string};
export function parseLessonReviewQuery(url:URL):Query|null{
 if(url.origin!=="https://"+host||url.pathname!==path||url.username||url.password||url.hash)return null;
 const mode=url.searchParams.get("mode"),keys=["mode","centerId","runningClassId","localDate"];
 if(mode==="fixture"&&url.searchParams.has("pilot")){
  if(!["fixed","elective"].includes(url.searchParams.get("pilot")??""))return null;
  keys.push("pilot");
 }
 if(mode==="document"){keys.push("studentId","missionId");if(url.searchParams.has("assignmentId"))keys.push("assignmentId")}else if(mode!=="admission"&&mode!=="fixture")return null;
 if(url.searchParams.size!==keys.length||keys.some(k=>url.searchParams.getAll(k).length!==1))return null;
 const out=Object.fromEntries(url.searchParams) as Query;
 if(!uuid.test(out.centerId)||!uuid.test(out.runningClassId)||!/^\d{4}-\d{2}-\d{2}$/.test(out.localDate))return null;
 if(mode==="document"&&(!uuid.test(out.studentId??"")||!uuid.test(out.missionId??"")||(out.assignmentId!==undefined&&!uuid.test(out.assignmentId))))return null;
 return out;
}
const denied=():never=>{throw Error("Lesson review denied")};
export async function readAdmittedLessonReview(query:Query,env:LessonReviewEnv,ports:LessonReviewPorts):Promise<{admitted:true;document?:LessonDocument;sourceMissionName?:string;lesson?:LessonRef}>{
 const check=async():Promise<LessonReviewProof>=>{
  const p=selectLessonReviewProof(env,await ports.actor(),host,query.centerId);
  if(!p||p.runningClassId!==query.runningClassId||p.localDate!==query.localDate)return denied();
  return p;
 };
 const original=await check();
 const selector=query.mode==="fixture"?query.pilot:query.mode==="document"&&query.missionId!==original.missionId?query.missionId:undefined;
 const pilot=selector?privatePilot(env,original,selector):null;
 if(selector&&!pilot)return denied();
 let p=original;
 if(query.mode==="fixture"&&!p.assignmentId)return denied();
 if(query.mode==="document"&&(query.studentId!==p.studentId||query.missionId!==(pilot?.missionId??p.missionId)))return denied();
 const day=await ports.day(p.centerId,p.localDate);
 if(day.centerId!==p.centerId||day.localDate!==p.localDate||!Array.isArray(day.occurrences))return denied();
 const rows=day.occurrences.filter(x=>x.runningClassId===p.runningClassId&&x.teachingContextKey===p.runningClassId+":"+p.localDate);
 if(rows.length!==1)return denied();
 const occurrence=rows[0]!;
 if(occurrence.roster.filter((x:{studentProfileId:string})=>x.studentProfileId===p.studentId).length!==1)return denied();
 const scope=assignmentScopeForCandidate(day,occurrence,p.studentId);
 if(pilot){
  if(!ports.assigned)return denied();
  const candidates=(await ports.assigned(scope)).filter(a=>a.missionId===pilot.missionId&&a.status==="ASSIGNED"&&a.contextKey===scope.teachingContextKey&&a.studentId===original.studentId&&a.centerId===original.centerId);
  if(candidates.length!==1)return denied();
  const assignmentId=candidates[0]!.id;
  if(!uuid.test(assignmentId)||assignmentId===original.assignmentId)return denied();
  p={...original,missionId:pilot.missionId,missionName:pilot.missionName,assignmentId};
 }
 let assigned:TosMissionAssignmentRecord|undefined;
 const requireAssigned=async(assignmentId:string)=>{
  const a=await ports.assignment(scope,assignmentId);
  if(a.id!==assignmentId||a.centerId!==p.centerId||a.studentId!==p.studentId||a.contextKey!==scope.teachingContextKey||a.missionId!==p.missionId||a.status!=="ASSIGNED"||!Number.isSafeInteger(a.version)||a.version<1||a.missionNameSnapshot!==p.missionName)return denied();
  return a;
 };
 if(p.assignmentId){
  // Admission (including protected media) must also prove the exact existing QA assignment.
  if(query.mode==="document"&&query.assignmentId!==p.assignmentId)return denied();
  assigned=await requireAssigned(p.assignmentId);
 }else if(query.mode==="document"){
  if(query.assignmentId){
   assigned=await requireAssigned(query.assignmentId);
  }else{
   const choices=await ports.choices({...scope,pathProgramId:occurrence.occurrence.pathProgramId});
   const matches=choices.filter(x=>x.missionId===p.missionId&&x.name===p.missionName&&x.available&&x.assignmentId===null);
   if(matches.length!==1)return denied();
  }
 }
 const again=await check();if(again.actorId!==p.actorId||again.staffMemberId!==p.staffMemberId)return denied();
 if(query.mode==="fixture")return {admitted:true,lesson:{centerId:p.centerId,runningClassId:p.runningClassId,localDate:p.localDate,teachingContextKey:scope.teachingContextKey,studentId:p.studentId,missionId:p.missionId,name:p.missionName,assignmentId:p.assignmentId}};
 const runtime=privateLessonRuntimeMode(env);
 if(runtime==="invalid")return denied();
 if(query.mode==="document"&&runtime==="qa-private"){
  if(!p.assignmentId||!assigned||!ports.privateDocument)return denied();
  const document=await ports.privateDocument(scope,assigned);
  if(!document)return denied();
  // Private runtime never falls back to the approved M1 fixture on provider failure.
  const final=await check();if(final.actorId!==p.actorId||final.staffMemberId!==p.staffMemberId)return denied();
  return {admitted:true,document,sourceMissionName:p.missionName};
 }
 return query.mode==="document"?{admitted:true,document:approvedLessonReviewDocument,sourceMissionName:p.missionName}:{admitted:true};
}
export async function handleLessonReview(request:Request,env:LessonReviewEnv,ports:LessonReviewPorts):Promise<Response>{
 const headers={"cache-control":"private, no-store"};
 const error=(status:number)=>Response.json({error:{code:"LESSON_REVIEW_UNAVAILABLE"}},{status,headers});
 if(request.method!=="GET")return error(405);
 if(env.APP_ENV!=="staging"||env.LESSON_M1_REVIEW!=="native-readonly"||request.headers.get("host")!==host)return error(404);
 const query=parseLessonReviewQuery(new URL(request.url));if(!query)return error(404);
 try{return Response.json({data:await readAdmittedLessonReview(query,env,ports)},{headers})}catch{return error(403)}
}
