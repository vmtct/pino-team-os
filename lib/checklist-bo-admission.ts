/** PAP-2489: BO Checklist admission only for the selected real Running Class.
 * The facade and Core independently authorize each request. */
import {checklistCapabilityRequest,type ExpectedChecklistContext} from "./checklist-configuration-capability";
import {parseChecklistRuntimeProof,type BoChecklistProof,type ChecklistRuntimePorts} from "./checklist-configuration-session";
type BoContext=Extract<ExpectedChecklistContext,{surface:"BO"}>;
export function boChecklistContext(actorId:string|undefined,centerId:string,classId:string|undefined,recordCenterId:string|undefined,version:number|undefined,refresh:number):BoContext|null{
 if(!actorId||!classId||centerId!==recordCenterId||typeof version!=="number"||!Number.isSafeInteger(version)||version<1||!Number.isSafeInteger(refresh)||refresh<0)return null;
 const context:BoContext={surface:"BO",actorId,environment:"staging",epoch:version+refresh,scope:{centerId,runningClassId:classId}};
 try{checklistCapabilityRequest(context);return Object.freeze({...context,scope:Object.freeze(context.scope)});}catch{return null;}
}
export async function readBoChecklistAdmission(context:BoContext,ports:ChecklistRuntimePorts,signal:AbortSignal):Promise<BoChecklistProof>{
 checklistCapabilityRequest(context);
 signal.throwIfAborted();
 const proof=parseChecklistRuntimeProof(await ports.verify(signal));
 signal.throwIfAborted();
 const operationScope=JSON.stringify([context.environment,context.surface,context.actorId,context.scope.centerId,context.scope.runningClassId]);
 if(proof.surface!=="BO"||proof.operationScope!==operationScope||proof.epoch!==context.epoch||proof.scope.centerId!==context.scope.centerId||proof.scope.runningClassId!==context.scope.runningClassId)throw Error("CHECKLIST_BO_ADMISSION_UNVERIFIED");
 return proof;
}
