/** PAP-2439: decode the Core-issued configuration receipt against an
 * independently admitted current context. No route is mounted here.
 * An injected requester and context remain mandatory; no credentials or
 * browser-supplied actor are accepted as authority by this adapter. */
import {parseChecklistRuntimeProof,type ChecklistRuntimeProof,type ChecklistRuntimePorts} from "./checklist-configuration-session";
import type {ClassScope} from "./checklist-configuration-contract";
import type {AdmittedConfigurationRequester} from "./checklist-configuration-port";
const id=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
type Base=Readonly<{actorId:string;environment:"development"|"staging";epoch:number}>;
export type ExpectedChecklistContext=Base&(Readonly<{surface:"HO"}>|Readonly<{surface:"BO";scope:ClassScope}>);
export type CapabilityRequest=Readonly<{method:"GET";path:string;url:string;surface:"HO"|"BO";resource?:Readonly<{centerId:string}>}>;
export type CapabilityRequester=(request:CapabilityRequest,signal:AbortSignal)=>Promise<Readonly<{status:number;body:unknown}>>;
function requireValue(value:unknown):asserts value{if(!value)throw Error("CHECKLIST_CAPABILITY_UNVERIFIED");}
function exact(value:unknown,keys:readonly string[]):Record<string,unknown>{
 requireValue(value!==null&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k)));
 return value as Record<string,unknown>;
}
function canonical(value:unknown):value is string{return typeof value==="string"&&id.test(value);}
function checkedContext(raw:ExpectedChecklistContext):ExpectedChecklistContext{
 requireValue(raw?.surface==="HO"||raw?.surface==="BO");
 const r=exact(raw,["actorId","environment","epoch","surface",...(raw.surface==="BO"?["scope"]:[])]);
 requireValue(canonical(r.actorId)&&(r.environment==="staging"||r.environment==="development")&&typeof r.epoch==="number"&&Number.isSafeInteger(r.epoch)&&r.epoch>=0);
 const base:Base={actorId:r.actorId,environment:r.environment,epoch:r.epoch};
 if(raw.surface==="HO")return Object.freeze({...base,surface:"HO"});
 const scope=exact(r.scope,["centerId","runningClassId"]);
 requireValue(canonical(scope.centerId)&&canonical(scope.runningClassId));
 return Object.freeze({...base,surface:"BO",scope:Object.freeze({centerId:scope.centerId,runningClassId:scope.runningClassId})});
}
export function checklistCapabilityRequest(raw:ExpectedChecklistContext):CapabilityRequest{
 const context=checkedContext(raw);
 if(context.surface==="HO")return Object.freeze({method:"GET",surface:"HO",path:"ho/checklist/capabilities",url:"/api/ho/checklist/capabilities"});
 const {centerId,runningClassId}=context.scope;
 const path="running-classes/"+runningClassId+"/checklist/capabilities";
 return Object.freeze({method:"GET",surface:"BO",path,url:"/api/bo/delivery/"+path+"?centerId="+centerId,resource:Object.freeze({centerId})});
}
export function decodeChecklistCapability(raw:unknown,expected:ExpectedChecklistContext):ChecklistRuntimeProof{
 const context=checkedContext(expected);
 const receipt=exact(raw,["surface","actorId","environment","mode","permissionKeys",...(context.surface==="BO"?["scope"]:[])]);
 requireValue(receipt.surface===context.surface&&receipt.actorId===context.actorId&&receipt.environment===context.environment);
 requireValue(receipt.mode==="BRIDGE"||receipt.mode==="CHECKLIST_V1");
 if(context.surface==="BO"){
  const scope=exact(receipt.scope,["centerId","runningClassId"]);
  requireValue(scope.centerId===context.scope.centerId&&scope.runningClassId===context.scope.runningClassId);
 }
 // Stable journal namespace across refresh/relogin by the same admitted
 // actor; epoch remains a separate rendering/verification generation.
 const operationScope=JSON.stringify([context.environment,context.surface,context.actorId,...(context.surface==="BO"?[context.scope.centerId,context.scope.runningClassId]:[])]);
 return parseChecklistRuntimeProof({surface:context.surface,operationScope,epoch:context.epoch,mode:receipt.mode,permissionKeys:receipt.permissionKeys,...(context.surface==="BO"?{scope:context.scope}:{})});
}
export async function readChecklistCapability(expected:ExpectedChecklistContext,request:CapabilityRequester,signal:AbortSignal):Promise<ChecklistRuntimeProof>{
 const context=checkedContext(expected);
 signal.throwIfAborted();
 const result=await request(checklistCapabilityRequest(context),signal);
 signal.throwIfAborted();requireValue(result.status===200);
 return decodeChecklistCapability(exact(result.body,["data"]).data,context);
}
export function checklistCapabilityPorts(expected:ExpectedChecklistContext,capability:CapabilityRequester,configuration:AdmittedConfigurationRequester):ChecklistRuntimePorts{
 const context=checkedContext(expected);
 return Object.freeze({
  verify:(signal:AbortSignal)=>readChecklistCapability(context,capability,signal),
  request:async(request,signal)=>{
   signal.throwIfAborted();
   requireValue(request.route.surface===context.surface);
   if(context.surface==="BO")requireValue(request.route.scope?.centerId===context.scope.centerId&&request.route.scope?.runningClassId===context.scope.runningClassId);
   const response=await configuration(request,signal);
   signal.throwIfAborted();return response;
  }
 });
}
