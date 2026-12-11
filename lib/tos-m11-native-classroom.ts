/** PAP-2706 / PAP-945: exact read-only V18b operations; no Diary, Mission or Opening writer admission. */
const base="/api/tos-learning/",diary=base+"learning/path-diaries",mission=base+"learning/mission-assignments",opening="/api/workforce/class-opening";
const id=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
function day(v:unknown):v is string{if(typeof v!=="string"||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v))return false;const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v;}
function exact(q:Record<string,string>,required:string[],optional:string[]=[]){return required.every(k=>Object.hasOwn(q,k))&&Object.keys(q).every(k=>required.includes(k)||optional.includes(k));}
const integer=(v:string,min:number,max:number)=>/^(0|[1-9][0-9]*)$/.test(v)&&Number.isSafeInteger(Number(v))&&Number(v)>=min&&Number(v)<=max;
const occurrence=["centerId","runningClassId","localDate"],assignment=[...occurrence,"studentId","teachingContextKey"];
const occurrenceValid=(q:Record<string,string>)=>id(q.runningClassId)&&day(q.localDate);
export function validM11ClassroomQuery(p:string,q:Record<string,string>,centerId:string){
 if(q.centerId!==centerId)return false;
 if(p===base+"classroom/day"||p===base+"sessions/day")return exact(q,["centerId","localDate"])&&day(q.localDate);
 if(p===diary)return exact(q,[...occurrence,"pathKey"])&&occurrenceValid(q)&&id(q.pathKey);
 if(p.startsWith(diary+"/")){const parts=p.slice(diary.length+1).split("/");return parts.length===2&&id(parts[0])&&parts[1]==="mission-links"&&exact(q,["centerId"]);}
 if(p===mission)return exact(q,assignment,["status","limit","offset"])&&occurrenceValid(q)&&id(q.studentId)&&q.teachingContextKey===q.runningClassId+":"+q.localDate&&(!Object.hasOwn(q,"status")||["ASSIGNED","CANCELLED"].includes(q.status))&&(!Object.hasOwn(q,"limit")||integer(q.limit,1,100))&&(!Object.hasOwn(q,"offset")||integer(q.offset,0,10000));
 if(p===opening)return exact(q,occurrence)&&occurrenceValid(q);
 if(p===opening+"/photo")return exact(q,[...occurrence,"openingReceiptId","assetId"])&&occurrenceValid(q)&&id(q.openingReceiptId)&&id(q.assetId);
 return false;
}
export function validM11ClassroomDay(value:unknown,centerId:string,localDate:string){
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const v=value as Record<string,unknown>;
 if(v.centerId!==centerId||v.localDate!==localDate||!Array.isArray(v.occurrences))return false;
 const seen=new Set<string>();
 return v.occurrences.every(row=>{
  if(!row||!id(row.runningClassId)||row.teachingContextKey!==row.runningClassId+":"+localDate||seen.has(row.teachingContextKey)||row.occurrence?.localDate!==localDate||!id(row.occurrence?.pathProgramId)||!Array.isArray(row.roster)||typeof row.operationalName!=="string")return false;
  seen.add(row.teachingContextKey);const students=new Set<string>();
  return row.roster.every((m:Record<string,unknown>)=>{if(!m||!id(m.studentProfileId)||students.has(m.studentProfileId)||typeof m.studentDisplayName!=="string"||!m.studentDisplayName.trim()||!["CANDIDATE","CONFLICT"].includes(String(m.status)))return false;students.add(m.studentProfileId);return true;});
 });
}
