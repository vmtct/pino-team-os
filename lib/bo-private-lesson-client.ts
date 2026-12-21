/** PAP-2524: field-only BO mapping client. Core owns admission, root allowlist and CAS. */
export const lessonMappingPermission="learning.mission.lesson_mapping.edit";
const id=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export type LessonMapping={missionId:string;reference:string|null;version:number};
function normalizeId(value:string):string|null{
 const s=value.replace(/-/g,"").toLowerCase();
 return /^[0-9a-f]{32}$/.test(s)?s.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,"$1-$2-$3-$4-$5"):null;
}
export function normalizeLessonReference(value:string):string|null|undefined{
 const text=value.trim();
 if(!text)return null;
 if(text.length>2048)return undefined;
 const direct=normalizeId(text);if(direct)return direct;
 try{const u=new URL(text);if(u.protocol!=="https:"||u.username||u.password||u.port||!["notion.so","www.notion.so","app.notion.com"].includes(u.hostname))return undefined;
 const m=(u.pathname.split("/").filter(Boolean).at(-1)??"").match(/(?:^|-)([0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);return m?normalizeId(m[1])??undefined:undefined;
 }catch{return undefined;}
}
export function lessonPreviewUrl(reference:string|null):string|null{return reference&&id.test(reference)?"https://www.notion.so/"+reference.replace(/-/g,""):null;}
function path(missionId:string,centerId:string){
 if(!id.test(missionId)||!id.test(centerId))throw Error("LESSON_MAPPING_SCOPE_INVALID");
 return "/api/bo/learning/missions/"+missionId+"/lesson-source";
}
function mapping(value:unknown,missionId:string):LessonMapping{
 if(!value||typeof value!=="object"||!("data" in value)||!value.data||typeof value.data!=="object")throw Error("LESSON_MAPPING_RESPONSE_INVALID");
 const d=value.data as Record<string,unknown>;
 if(d.missionId!==missionId||!(d.reference===null||typeof d.reference==="string"&&id.test(d.reference))||typeof d.version!=="number"||!Number.isSafeInteger(d.version)||d.version<0)throw Error("LESSON_MAPPING_RESPONSE_INVALID");
 return {missionId,reference:d.reference,version:d.version};
}
export async function readLessonMapping(fetcher:typeof fetch,centerId:string,missionId:string,signal?:AbortSignal):Promise<LessonMapping|null>{
 const response=await fetcher(path(missionId,centerId)+"?"+new URLSearchParams({centerId}),{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",...(signal?{signal}:{})});
 signal?.throwIfAborted();
 if([401,403,404].includes(response.status))return null;
 if(!response.ok)throw Error("LESSON_MAPPING_UNAVAILABLE");
 return mapping(await response.json(),missionId);
}
export type LessonWriteResult={state:"verified";mapping:LessonMapping}|{state:"rejected"|"unverified";message:string};
export async function writeLessonMapping(fetcher:typeof fetch,centerId:string,prior:LessonMapping,input:string,idempotencyKey:string):Promise<LessonWriteResult>{
 const reference=normalizeLessonReference(input);
 if(reference===undefined||reference===prior.reference||!Number.isSafeInteger(prior.version)||prior.version<0||!idempotencyKey)return {state:"rejected",message:"Nguồn không hợp lệ hoặc chưa thay đổi."};
 try{
  const response=await fetcher(path(prior.missionId,centerId),{method:"PATCH",credentials:"same-origin",cache:"no-store",redirect:"error",headers:{"content-type":"application/json","idempotency-key":idempotencyKey},body:JSON.stringify({centerId,reference,expectedVersion:prior.version})});
  if([400,401,403,404,409,422].includes(response.status))return {state:"rejected",message:"Core từ chối thay đổi. Đóng và tải lại bản ghi trước khi thử lại."};
  if(!response.ok)throw Error("LESSON_MAPPING_UNVERIFIED");
  const result=mapping(await response.json(),prior.missionId);
  const confirm=await readLessonMapping(fetcher,centerId,prior.missionId);
  if(result.reference!==reference||result.version!==prior.version+1||!confirm||confirm.reference!==result.reference||confirm.version!==result.version)throw Error("LESSON_MAPPING_UNVERIFIED");
  return {state:"verified",mapping:confirm};
 }catch{return {state:"unverified",message:"Kết quả ghi chưa xác minh. Không gửi lại; đối chiếu Core."};}
}
