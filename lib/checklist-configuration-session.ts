/** PAP-2439 native runtime composition. All proof and requests must come
 * from the admitted caller. This is not a credential or authorization
 * provider, and does not mount a route or enable a feature. */
import {catalogConfigurationPorts,assignmentConfigurationPorts,type AdmittedConfigurationRequester} from "./checklist-configuration-port";
import {parseCatalogCreateRecord,type CatalogCreateJournal} from "./checklist-catalog-runtime";
import type {ClassScope} from "./checklist-configuration-contract";
const id=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const catalogView="delivery.checklist.ho_view",catalogManage="delivery.checklist.ho_manage",assignmentView="delivery.class_checklist.view",assignmentManage="delivery.class_checklist.manage";
type Base={operationScope:string;epoch:number;mode:"BRIDGE"|"CHECKLIST_V1";permissionKeys:readonly string[]};
export type HoChecklistProof=Readonly<Base&{surface:"HO"}>;
export type BoChecklistProof=Readonly<Base&{surface:"BO";scope:ClassScope}>;
export type ChecklistRuntimeProof=HoChecklistProof|BoChecklistProof;
export type ChecklistRuntimePorts=Readonly<{verify:(signal:AbortSignal)=>Promise<unknown>;request:AdmittedConfigurationRequester}>;
function requireValue(value:unknown):asserts value{if(!value)throw Error("CHECKLIST_RUNTIME_UNVERIFIED");}
function exact(value:unknown,keys:readonly string[]):Record<string,unknown>{
 requireValue(value!==null&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(value,k)));
 return value as Record<string,unknown>;
}
export function parseChecklistRuntimeProof(raw:unknown):ChecklistRuntimeProof{
 requireValue(raw!==null&&typeof raw==="object"&&!Array.isArray(raw));
 const surface=(raw as {surface?:unknown}).surface;
 requireValue(surface==="HO"||surface==="BO");
 const row=exact(raw,["surface","operationScope","epoch","mode","permissionKeys",...(surface==="BO"?["scope"]:[])]);
 requireValue(typeof row.operationScope==="string"&&row.operationScope.length>0&&row.operationScope.length<=200&&row.operationScope===row.operationScope.trim()&&typeof row.epoch==="number"&&Number.isSafeInteger(row.epoch)&&row.epoch>=0&&(row.mode==="BRIDGE"||row.mode==="CHECKLIST_V1")&&Array.isArray(row.permissionKeys));
 const view=surface==="HO"?catalogView:assignmentView,manage=surface==="HO"?catalogManage:assignmentManage;
 const keys:unknown[]=row.permissionKeys;
 requireValue(keys.every((key):key is string=>typeof key==="string"&&[view,manage].includes(key))&&new Set(keys).size===keys.length&&keys.includes(view));
 const base:Base={operationScope:row.operationScope,epoch:row.epoch,mode:row.mode,permissionKeys:Object.freeze([...keys].sort())};
 if(surface==="HO")return Object.freeze({...base,surface});
 const scope=exact(row.scope,["centerId","runningClassId"]);
 requireValue(typeof scope.centerId==="string"&&id.test(scope.centerId)&&typeof scope.runningClassId==="string"&&id.test(scope.runningClassId));
 return Object.freeze({...base,surface,scope:Object.freeze({centerId:scope.centerId,runningClassId:scope.runningClassId})});
}
export function checklistRuntimeWritable(proof:ChecklistRuntimeProof){
 const p=parseChecklistRuntimeProof(proof);
 return p.mode==="CHECKLIST_V1"&&p.permissionKeys.includes(p.surface==="HO"?catalogManage:assignmentManage);
}
function same(a:ChecklistRuntimeProof,b:ChecklistRuntimeProof){return JSON.stringify(a)===JSON.stringify(b);}
function verifiedSession(proof:ChecklistRuntimeProof,ports:ChecklistRuntimePorts,lifetime:AbortSignal){
 const expected=parseChecklistRuntimeProof(proof);
 const signalFor=(signal:AbortSignal)=>AbortSignal.any([lifetime,signal]);
 const verify=async(signal:AbortSignal)=>{
  const linked=signalFor(signal);linked.throwIfAborted();
  const current=parseChecklistRuntimeProof(await ports.verify(linked));
  linked.throwIfAborted();requireValue(same(expected,current));
 };
 const request:AdmittedConfigurationRequester=async(command,signal)=>{
  const linked=signalFor(signal);linked.throwIfAborted();
  requireValue(command.route.surface===expected.surface);
  if(expected.surface==="BO")requireValue(command.route.scope?.centerId===expected.scope.centerId&&command.route.scope?.runningClassId===expected.scope.runningClassId);
  requireValue(command.command.method==="GET"||checklistRuntimeWritable(expected));
  // Admission was already verified at mount; BFF and Core independently reauthorize
  // every request atomically. Avoid redundant pre/post /capabilities roundtrips.
  const result=await ports.request(command,linked);
  linked.throwIfAborted();return result;
 };
 return {expected,verify,request};
}
export async function loadHoChecklistRuntime(proof:HoChecklistProof,ports:ChecklistRuntimePorts,journal:CatalogCreateJournal,signal:AbortSignal){
 const session=verifiedSession(proof,ports,signal);
 requireValue(session.expected.surface==="HO");
 const catalogPorts=catalogConfigurationPorts(session.request);
 const catalog=await catalogPorts.read(signal);
 const pendingCreate=parseCatalogCreateRecord(await journal.read(proof.operationScope),proof.operationScope);
 signal.throwIfAborted();
 return Object.freeze({catalog,ports:catalogPorts,journal,pendingCreate,operationScope:proof.operationScope,refreshEpoch:proof.epoch,permissionKeys:checklistRuntimeWritable(proof)?proof.permissionKeys:Object.freeze([catalogView])});
}
export async function loadBoChecklistRuntime(proof:BoChecklistProof,ports:ChecklistRuntimePorts,signal:AbortSignal){
 const session=verifiedSession(proof,ports,signal);
 requireValue(session.expected.surface==="BO");
 const scope=session.expected.scope;
 const assignmentPorts=assignmentConfigurationPorts(session.request,scope);
 const configuration=await assignmentPorts.read(scope,signal);
 signal.throwIfAborted();
 return Object.freeze({scope,configuration,ports:assignmentPorts,refreshEpoch:proof.epoch,writable:checklistRuntimeWritable(proof)});
}
