/** PAP-2524: M2 is off by default and uses only the previously admitted exact QA carrier. */
import type {LessonReviewEnv,LessonReviewProof} from "./pap2524-lesson-review-adapter";
import type {LessonRef} from "../app/components/tos-vnext/LessonReader";
export type PrivateLessonMode="off"|"qa-private"|"invalid";
export function privateLessonRuntimeMode(env:LessonReviewEnv):PrivateLessonMode{
 const mode=env.LESSON_M2_RUNTIME;
 if(mode===undefined||mode==="off")return "off";
 return mode==="qa-private"&&env.APP_ENV==="staging"&&env.LESSON_M1_REVIEW==="native-readonly"&&typeof env.LESSON_M1_REVIEW_ASSIGNMENT_ID==="string"?"qa-private":"invalid";
}
const host="tos.staging.pinohouse.art";
const uuid7=/^[a-f0-9]{8}-[a-f0-9]{4}-7[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const notionId=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
type Identity=Pick<LessonRef,"assignmentId"|"missionId"|"studentId"|"centerId"|"runningClassId"|"localDate"|"teachingContextKey">;
function matches(url:URL,ref:Identity,mediaOnly:boolean):boolean{
 if(url.origin!=="https://"+host||url.username||url.password||url.hash||!ref.assignmentId||![ref.assignmentId,ref.missionId,ref.studentId,ref.centerId,ref.runningClassId].every(x=>uuid7.test(x)))return false;
 const path="/api/tos-learning/learning/mission-assignments/"+ref.assignmentId+"/lesson-plan";
 if(url.pathname!==path){
  if(!url.pathname.startsWith(path+"/media/")||!notionId.test(url.pathname.slice((path+"/media/").length)))return false;
 }else if(mediaOnly)return false;
 const expected={centerId:ref.centerId,studentId:ref.studentId,runningClassId:ref.runningClassId,localDate:ref.localDate,teachingContextKey:ref.teachingContextKey,missionId:ref.missionId};
 return /^\d{4}-\d{2}-\d{2}$/.test(ref.localDate)&&ref.teachingContextKey===ref.runningClassId+":"+ref.localDate&&url.searchParams.size===Object.keys(expected).length&&Object.entries(expected).every(([k,v])=>url.searchParams.getAll(k).length===1&&url.searchParams.get(k)===v);
}
export function privateLessonRequestAllowed(request:Request,env:LessonReviewEnv,proof:LessonReviewProof|null):boolean{
 if(privateLessonRuntimeMode(env)!=="qa-private"||request.method!=="GET"||request.headers.get("host")!==host||!proof?.assignmentId||proof.assignmentId!==env.LESSON_M1_REVIEW_ASSIGNMENT_ID)return false;
 const ref={...proof,teachingContextKey:proof.runningClassId+":"+proof.localDate};
 return matches(new URL(request.url),ref,false);
}
export function privateLessonMediaForRef(src:string,ref:Identity):boolean{
 if(typeof src!=="string"||src.length>2048||!src.startsWith("/api/tos-learning/"))return false;
 try{return matches(new URL(src,"https://"+host),ref,true)}catch{return false;}
}
