import type {BoAccessRequest} from "./bo-core";
import type {TosLearningRequest} from "./tos-learning-core";
import type {AssignmentPresentation} from "../app/bo/missions/assignment-subject-presentation";

/** Private contract only: no network, runtime admission, or fallback to Student/legacy Training. */
const base="learning/staff-mission-assignments",catalog="learning/staff-mission-catalog";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const invalid=():never=>{throw new Error("STAFF_MISSION_CONTRACT_INVALID");};
function id(v:unknown):string {return typeof v==="string"&&uuid.test(v)?v:invalid();}
function integer(v:unknown,min:number,max=Number.MAX_SAFE_INTEGER):number{
 return typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max?v:invalid();
}
function key(v:string){return /^[A-Za-z0-9._:-]{8,160}$/.test(v)?v:invalid();}
function text(v:unknown):string{ return typeof v==="string"&&v.trim()?v:invalid();}
function timestamp(v:unknown):string {return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v))?v:invalid();}
function object(v:unknown){if(!v||typeof v!=="object"||Array.isArray(v))return invalid();return v as Record<string,unknown>;}
function exact(v:Record<string,unknown>,keys:readonly string[]){if(Object.keys(v).length!==keys.length||Object.keys(v).some(k=>!keys.includes(k)))return invalid();}
type Page={limit?:number;afterId?:string};
function page(p:Page){return {limit:integer(p.limit??50,1,100),...(p.afterId===undefined?{}:{afterId:id(p.afterId)})};}
export const staffMissionRequests={
 tosCatalog(centerId:string,p:Page={}):TosLearningRequest{return {method:"GET",path:catalog,body:{centerId:id(centerId),...page(p)}};},
 tosList(centerId:string,p:Page={}):TosLearningRequest{return {method:"GET",path:base,body:{centerId:id(centerId),...page(p)}};},
 tosRegister(centerId:string,missionId:string,idempotencyKey:string):TosLearningRequest{return {method:"POST",path:base,body:{centerId:id(centerId),missionId:id(missionId)},idempotencyKey:key(idempotencyKey)};},
 tosCancel(centerId:string,assignmentId:string,expectedVersion:number,idempotencyKey:string):TosLearningRequest{return {method:"POST",path:base+"/"+id(assignmentId)+"/cancel",body:{centerId:id(centerId),expectedVersion:integer(expectedVersion,1)},idempotencyKey:key(idempotencyKey)};},
 boList(centerId:string,p:Page={}):BoAccessRequest{return {method:"GET",path:base,resource:{centerId:id(centerId)},body:page(p)};},
 boDetail(centerId:string,assignmentId:string):BoAccessRequest{return {method:"GET",path:base+"/"+id(assignmentId),resource:{centerId:id(centerId)}};},
 boComplete(centerId:string,assignmentId:string,expectedVersion:number,idempotencyKey:string):BoAccessRequest{return {method:"POST",path:base+"/"+id(assignmentId)+"/complete",resource:{centerId:id(centerId)},body:{expectedVersion:integer(expectedVersion,1)},idempotencyKey:key(idempotencyKey)};},
 boReopen(centerId:string,assignmentId:string,expectedVersion:number,reason:string,idempotencyKey:string):BoAccessRequest{
  const r=text(reason).trim();if(r.length<10||r.length>500)return invalid();
  return {method:"POST",path:base+"/"+id(assignmentId)+"/reopen",resource:{centerId:id(centerId)},body:{expectedVersion:integer(expectedVersion,1),reason:r},idempotencyKey:key(idempotencyKey)};
 }
};
export function parseStaffMissionAssignment(v:unknown){
 const r=object(v);
 exact(r,["id","missionId","missionCode","missionName","plsValueSnapshot","status","version","assignedAt","updatedAt","staffMemberId","staffDisplayLabel","cancelWindowOpen"]);
 const status=r.status;if(status!=="ASSIGNED"&&status!=="COMPLETED"&&status!=="CANCELLED")return invalid();
 const version=integer(r.version,1);
 if(typeof r.cancelWindowOpen!=="boolean"||r.cancelWindowOpen!==(status==="ASSIGNED"&&version===1))return invalid();
 const staffMemberId=id(r.staffMemberId),label=text(r.staffDisplayLabel).trim();
 if(label===staffMemberId||uuid.test(label))return invalid();
 return {id:id(r.id),missionId:id(r.missionId),missionCode:text(r.missionCode),missionName:text(r.missionName),plsValueSnapshot:integer(r.plsValueSnapshot,0),status,version,assignedAt:timestamp(r.assignedAt),updatedAt:timestamp(r.updatedAt),staffMemberId,staffDisplayLabel:label,cancelWindowOpen:r.cancelWindowOpen};
}
export type StaffMissionAssignment=ReturnType<typeof parseStaffMissionAssignment>;
export function toStaffAssignmentPresentation(row:StaffMissionAssignment):AssignmentPresentation{
 return {category:"Staff Training",subject:{kind:"Staff",displayName:row.staffDisplayLabel},status:row.status==="CANCELLED"?"CANCELLED":"ASSIGNED",execution:row.status==="CANCELLED"?null:row.status==="COMPLETED"?"COMPLETED":"IN_PROGRESS"};
}
export function parseStaffMissionCatalog(v:unknown){
 const r=object(v);exact(r,["id","code","name","version","plsValue","reconciliation","prerequisiteMissionId"]);
 const reconciliation=r.reconciliation;if(reconciliation!=="READY"&&reconciliation!=="PENDING")return invalid();
 return {id:id(r.id),code:text(r.code),name:text(r.name),version:integer(r.version,1),plsValue:integer(r.plsValue,0),reconciliation,prerequisiteMissionId:r.prerequisiteMissionId===null?null:id(r.prerequisiteMissionId)};
}
/** Center is established by the authenticated request, not fabricated from a response
 * that intentionally omits Center and Person. A selected detail must match its exact ID. */
export function parseStaffMissionPage<T extends {id:string}>(v:unknown,parse:(v:unknown)=>T,requested:Page={},detailId?:string){
 const r=object(v);exact(r,["items","nextCursor"]);const limit=page(requested).limit;
 if(!Array.isArray(r.items)||r.items.length>limit)return invalid();
 const items=r.items.map(parse),after=requested.afterId??"";
 if(items.some((x,i)=>x.id<=after||(i>0&&x.id<=items[i-1]!.id)))return invalid();
 const nextCursor=r.nextCursor===null?null:id(r.nextCursor);
 if(nextCursor!==null&&(items.length!==limit||nextCursor!==items.at(-1)?.id))return invalid();
 if(detailId!==undefined&&(items.length!==1||items[0]?.id!==id(detailId)||nextCursor!==null))return invalid();
 return {items,nextCursor};
}
export function parseStaffMissionEvent(v:unknown,input:{assignmentId:string;action:"CANCEL"|"COMPLETE"|"REOPEN";expectedVersion:number;reason?:string}){
 const r=object(v);exact(r,["id","assignmentId","version","action","source","statusBefore","statusAfter","reason","occurredAt"]);
 const transitions={CANCEL:["TOS","ASSIGNED","CANCELLED"],COMPLETE:["BO","ASSIGNED","COMPLETED"],REOPEN:["BO","COMPLETED","ASSIGNED"]} as const;
 const [source,before,after]=transitions[input.action];
 const reason=input.action==="REOPEN"?text(input.reason).trim():null;
 if(r.assignmentId!==id(input.assignmentId)||r.version!==integer(input.expectedVersion,1)+1||r.action!==input.action||r.source!==source||r.statusBefore!==before||r.statusAfter!==after||r.reason!==reason)return invalid();
 return {id:id(r.id),assignmentId:id(r.assignmentId),version:integer(r.version,2),action:input.action,source,statusBefore:before,statusAfter:after,reason,occurredAt:timestamp(r.occurredAt)};
}

export function parseStaffMissionRegistration(v:unknown,input:{centerId:string;missionId:string}){
 const r=object(v);exact(r,["id","centerId","missionId","staffMemberId","missionVersion","plsValueSnapshot","assignedAt","missionCode","missionName"]);
 if(r.centerId!==id(input.centerId)||r.missionId!==id(input.missionId))return invalid();
 return {id:id(r.id),centerId:id(r.centerId),missionId:id(r.missionId),staffMemberId:id(r.staffMemberId),missionVersion:integer(r.missionVersion,1),plsValueSnapshot:integer(r.plsValueSnapshot,0),assignedAt:timestamp(r.assignedAt),missionCode:text(r.missionCode),missionName:text(r.missionName)};
}
