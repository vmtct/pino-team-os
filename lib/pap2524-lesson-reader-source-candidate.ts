/** PAP-2524 source-only source adapter and renderer media admission.
 * Never substitute the M1 fixture for private-runtime refusal or unavailable data.
 * Must be mounted only by the separately admitted M2 Staging runtime. */
import {missionLessonEndpoint} from "./tos-mission-lesson-bridge-candidate";
import {toLessonReaderCandidate,type LessonReaderCandidateDoc} from "./pap2524-lesson-reader-dto-candidate";
import type {TosMissionAssignmentScope,TosMissionAssignmentRecord} from "./tos-mission-assignment-api";
export type LessonSelection={missionId:string;name:string;studentId:string;assignmentId?:string;centerId:string;localDate:string;runningClassId:string;teachingContextKey:string};
const mediaPattern=/^\/api\/tos-learning\/learning\/mission-assignments\/([0-9a-f-]{36})\/lesson-plan\/media\/([0-9a-f-]{36})\?/;
const hasIdentity=(ref:LessonSelection,scope:TosMissionAssignmentScope,a:Pick<TosMissionAssignmentRecord,"id"|"missionId"|"centerId"|"studentId"|"contextKey"|"status">)=>ref.assignmentId===a.id&&ref.missionId===a.missionId&&ref.centerId===scope.centerId&&ref.studentId===scope.studentId&&ref.runningClassId===scope.runningClassId&&ref.localDate===scope.localDate&&ref.teachingContextKey===scope.teachingContextKey;
export function privateLessonMediaAdmitted(src:string,scope:TosMissionAssignmentScope,a:Pick<TosMissionAssignmentRecord,"id"|"missionId"|"centerId"|"studentId"|"contextKey"|"status">):boolean{
 if(typeof src!=="string"||src.length>2048)return false;
 const m=mediaPattern.exec(src);
 return !!m&&m[1]===a.id&&src===missionLessonEndpoint(scope,a,m[2]);
}
/** Bind the source to the *actual* Assignment record selected by the canonical Mission tab. */
export function createPrivateLessonSourceCandidate(scope:TosMissionAssignmentScope,assignment:Pick<TosMissionAssignmentRecord,"id"|"missionId"|"centerId"|"studentId"|"contextKey"|"status">,fetcher:typeof fetch=fetch){
 // Snapshot the exact selected record; changing the active student/occurrence requires a new source.
 const s={...scope},a={...assignment};
 return async(ref:LessonSelection,signal:AbortSignal):Promise<LessonReaderCandidateDoc|null>=>{
  if(signal.aborted||!hasIdentity(ref,s,a))return null;
  const endpoint=missionLessonEndpoint(s,a);
  if(!endpoint)return null;
  const response=await fetcher(endpoint,{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal});
  if(signal.aborted)return null;
  if([401,403,404].includes(response.status))return null;
  if(!response.ok)throw Error("LESSON_RUNTIME_UNAVAILABLE");
  if(!response.headers.get("content-type")?.toLowerCase().includes("application/json"))throw Error("LESSON_RUNTIME_INVALID");
  const result:unknown=await response.json();
  if(signal.aborted)return null;
  if(!result||typeof result!=="object"||Array.isArray(result)||!Object.hasOwn(result,"data"))throw Error("LESSON_RUNTIME_INVALID");
  const doc=toLessonReaderCandidate((result as {data:unknown}).data,s,a);
  if(!doc)throw Error("LESSON_RUNTIME_INVALID");
  return doc;
 };
}
