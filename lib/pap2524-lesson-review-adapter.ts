/** PAP-2524 M1B: exact, disposable QA-only document seam. No Notion credentials,
 * network calls, writes, or authority claims. The native server ingress must
 * supply this proof only after its ordinary Core auth/Center check. */
import type {LessonReaderSource,LessonRef,LessonDocument} from "../app/components/tos-vnext/LessonReader";
import {approvedLessonReviewDocument} from "./pap2524-lesson-review-document";
export type LessonReviewEnv=Readonly<{APP_ENV?:string;LESSON_M2_RUNTIME?:string;LESSON_M1_REVIEW?:string;LESSON_M1_REVIEW_ACTOR_ID?:string;LESSON_M1_REVIEW_CENTER_ID?:string;LESSON_M1_REVIEW_STUDENT_ID?:string;LESSON_M1_REVIEW_CLASS_ID?:string;LESSON_M1_REVIEW_MISSION_ID?:string;LESSON_M1_REVIEW_MISSION_NAME?:string;LESSON_M1_REVIEW_ASSIGNMENT_ID?:string;LESSON_M1_REVIEW_DATE?:string}>;
export type LessonReviewProof=Readonly<{actorId:string;staffMemberId:string;centerId:string;studentId:string;runningClassId:string;missionId:string;missionName:string;assignmentId?:string;localDate:string}>;
type Actor={userId?:unknown;staffMemberId?:unknown;founderMode?:unknown;centers?:unknown};
const id=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v)&&!v.startsWith("00000000-0000-7000-8000-000000000");
function date(v:unknown):v is string {if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v}
export function selectLessonReviewProof(env:LessonReviewEnv,actor:Actor,host:string,centerId:string|null):LessonReviewProof|null{
 if(env.APP_ENV!=="staging"||env.LESSON_M1_REVIEW!=="native-readonly"||host!=="tos.staging.pinohouse.art")return null;
 const {LESSON_M1_REVIEW_ACTOR_ID:a,LESSON_M1_REVIEW_CENTER_ID:c,LESSON_M1_REVIEW_STUDENT_ID:s,LESSON_M1_REVIEW_CLASS_ID:r,LESSON_M1_REVIEW_MISSION_ID:m,LESSON_M1_REVIEW_DATE:d}=env;
 if(!id(a)||!id(c)||!id(s)||!id(r)||!id(m)||!date(d)||new Set([a,c,s,r,m]).size!==5)return null;
 if(actor.userId!==a||actor.founderMode!==false||!id(actor.staffMemberId)||centerId!==c||!Array.isArray(actor.centers)||actor.centers.filter(x=>x&&typeof x==="object"&&x.id===c).length!==1)return null;
 // A separate QA assignment may carry the approved sample document, without
 // renaming or creating any global Mission; exact native identity stays authoritative.
 const name=env.LESSON_M1_REVIEW_MISSION_NAME,assignmentId=env.LESSON_M1_REVIEW_ASSIGNMENT_ID;
 if(name!==undefined||assignmentId!==undefined){
  if(typeof name!=="string"||!/^(\[QA\b|QA\b)/.test(name)||name.trim()!==name||name.length>160||!id(assignmentId)||[a,c,s,r,m].includes(assignmentId))return null;
 }
 return Object.freeze({actorId:a,staffMemberId:actor.staffMemberId,centerId:c,studentId:s,runningClassId:r,missionId:m,missionName:name??approvedLessonReviewDocument.title,assignmentId,localDate:d});
}
export function matchesLessonReviewRef(p:LessonReviewProof,ref:LessonRef):boolean{
 return ref.centerId===p.centerId&&ref.studentId===p.studentId&&ref.runningClassId===p.runningClassId&&ref.localDate===p.localDate&&ref.teachingContextKey===p.runningClassId+":"+p.localDate&&ref.missionId===p.missionId&&ref.name===p.missionName&&(!p.assignmentId||ref.assignmentId===p.assignmentId);
}
/** Never manufacture mission choices or roster. The existing native product
 * supplies the ref via an actual Core-authorized assignment or choice. */
export function createLessonReviewSource(p:LessonReviewProof):LessonReaderSource{
 return async(ref,signal):Promise<LessonDocument|null>=>{
  if(signal.aborted)throw new DOMException("Aborted","AbortError");
  if(!matchesLessonReviewRef(p,ref))return null;
  return approvedLessonReviewDocument;
 };
}
