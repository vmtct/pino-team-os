// PAP-946 / PAP-847: canonical Staff Mission consumer candidate. No route or
// write admission. No conversion to legacy V5 module/qualification identities.
const fail=():never=>{throw Error("STAFF_TRAINING_CONTRACT_UNAVAILABLE");};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const id=(v:unknown):string=>typeof v==="string"&&uuid.test(v)?v:fail();
const obj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:fail();
const keys=(v:Record<string,unknown>,k:readonly string[])=>{if(Object.keys(v).length!==k.length||!k.every(x=>Object.hasOwn(v,x)))return fail();};
const number=(v:unknown,min=0):number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min?v:fail();
const text=(v:unknown):string=>typeof v==="string"&&v.trim().length>0?v:fail();
const time=(v:unknown):string=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v?v:fail();
export type StaffTrainingMission=Readonly<{id:string;code:string;name:string;version:number;plsValue:number;reconciliation:string;prerequisiteMissionId:string|null}>;
export type StaffTrainingAssignment=Readonly<{id:string;missionId:string;missionCode:string;missionName:string;plsValueSnapshot:number;status:"ASSIGNED"|"COMPLETED"|"CANCELLED";version:number;assignedAt:string;updatedAt:string;staffMemberId:string;staffDisplayLabel:string;cancelWindowOpen:boolean}>;
export type StaffTrainingScope=Readonly<{centerId:string;staffMemberId:string}>;
function catalog(v:unknown):StaffTrainingMission{
 const r=obj(v);keys(r,["id","code","name","version","plsValue","reconciliation","prerequisiteMissionId"]);
 return Object.freeze({id:id(r.id),code:text(r.code),name:text(r.name),version:number(r.version,1),plsValue:number(r.plsValue),reconciliation:text(r.reconciliation),prerequisiteMissionId:r.prerequisiteMissionId===null?null:id(r.prerequisiteMissionId)});
}
function assignment(v:unknown,scope:StaffTrainingScope):StaffTrainingAssignment{
 const r=obj(v);keys(r,["id","missionId","missionCode","missionName","plsValueSnapshot","status","version","assignedAt","updatedAt","staffMemberId","staffDisplayLabel","cancelWindowOpen"]);
 const status=r.status,version=number(r.version,1),assignedAt=time(r.assignedAt),updatedAt=time(r.updatedAt);
 if((status!=="ASSIGNED"&&status!=="COMPLETED"&&status!=="CANCELLED")||r.staffMemberId!==scope.staffMemberId||typeof r.cancelWindowOpen!=="boolean"||r.cancelWindowOpen&&(status!=="ASSIGNED"||version!==1)||updatedAt<assignedAt)return fail();
 return Object.freeze({id:id(r.id),missionId:id(r.missionId),missionCode:text(r.missionCode),missionName:text(r.missionName),plsValueSnapshot:number(r.plsValueSnapshot),status,version,assignedAt,updatedAt,staffMemberId:id(r.staffMemberId),staffDisplayLabel:text(r.staffDisplayLabel),cancelWindowOpen:r.cancelWindowOpen});
}
function page<T extends {id:string}>(v:unknown,parse:(r:unknown)=>T,limit:number,afterId:string|null){
 const outer=obj(v);keys(outer,["data"]);const r=obj(outer.data);keys(r,["items","nextCursor"]);
 if(!Array.isArray(r.items)||r.items.length>limit)return fail();
 const items=r.items.map(parse);
 let prior=afterId??"";
 for(const row of items){if(row.id<=prior)return fail();prior=row.id;}
 const nextCursor=r.nextCursor===null?null:id(r.nextCursor);
 if(nextCursor!==null&&(items.length!==limit||nextCursor!==items.at(-1)?.id))return fail();
 return Object.freeze({items:Object.freeze(items),nextCursor});
}
type Request={method:"GET";path:string;body:{centerId:string;limit?:number;afterId?:string}};
type Read=(request:Request,signal:AbortSignal)=>Promise<{status:number;body:unknown}>;
// Scope is resolved by the existing authenticated TOS owner, never by a row or
// by caller-supplied Staff ID on the wire. Core independently authorizes it.
export function createStaffTrainingMissionReaderCandidate(input:StaffTrainingScope,read:Read,verify:()=>Promise<void>){
 const scope=Object.freeze({centerId:id(input.centerId),staffMemberId:id(input.staffMemberId)});
 async function load<T extends {id:string}>(path:string,parse:(v:unknown)=>T,signal:AbortSignal,limit=50,afterId:string|null=null){
  number(limit,1);if(limit>100)return fail();if(afterId!==null)id(afterId);
  signal.throwIfAborted();await verify();signal.throwIfAborted();
  const r=await read({method:"GET",path,body:{centerId:scope.centerId,limit,...(afterId===null?{}:{afterId})}},signal);
  signal.throwIfAborted();if(r.status!==200)return fail();
  const result=page(r.body,parse,limit,afterId);
  await verify();signal.throwIfAborted();return result;
 }
 async function detail(assignmentId:string,signal:AbortSignal){
  const target=id(assignmentId);signal.throwIfAborted();await verify();signal.throwIfAborted();
  const r=await read({method:"GET",path:"learning/staff-mission-assignments/"+target,body:{centerId:scope.centerId}},signal);
  signal.throwIfAborted();if(r.status!==200)return fail();
  const result=page(r.body,v=>assignment(v,scope),1,null);
  if(result.nextCursor!==null||result.items.length!==1||result.items[0]?.id!==target)return fail();
  await verify();signal.throwIfAborted();return result.items[0]!;
 }
 return Object.freeze({
  detail,
  catalog:(signal:AbortSignal,limit?:number,afterId?:string|null)=>load("learning/staff-mission-catalog",catalog,signal,limit,afterId),
  assignments:(signal:AbortSignal,limit?:number,afterId?:string|null)=>load("learning/staff-mission-assignments",r=>assignment(r,scope),signal,limit,afterId)
 });
}
// A catalog row is not an eligibility receipt. Historical qualifications stay
// separate and no certificate is synthesized from a completed assignment.
export function projectStaffTrainingStatus(a:StaffTrainingAssignment){
 return Object.freeze({assignmentId:a.id,missionId:a.missionId,status:a.status,version:a.version,cancelWindowOpen:a.cancelWindowOpen,plsValueSnapshot:a.plsValueSnapshot});
}
