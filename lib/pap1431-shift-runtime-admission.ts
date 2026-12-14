/** PAP-1431: unmounted, staging-only runtime presentation admission candidate.
 * The provider flag is a trusted server-side delivery proof, not a client/query input.
 * Every Core operation remains independently authenticated and authorized.
 */
import type {TosVNextHomeShiftEntry} from "./tos-vnext-canonical-entry";
import {selectCameraRuntimeCenter} from "./pap1431-camera-runtime-centers";
export type ShiftRuntimeEnv={APP_ENV?:string;TOS_SHIFT_RUNTIME_ADMISSION?:string;TOS_SHIFT_RUNTIME_ACTOR_ID?:string;TOS_SHIFT_RUNTIME_STAFF_ID?:string;TOS_SHIFT_RUNTIME_CENTER_ID?:string;CAMERA_RUNTIME_ADDITIONAL_CENTER_ID?:string;TOS_CAMERA_M1_REVIEW?:string};
type ScopeContext={userId?:unknown;staffMemberId?:unknown;founderMode?:unknown;centers?:unknown};
export type ShiftRuntimeProof=Readonly<{actorId:string;staffId:string;centerId:string}>;
const canonical=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function id(value:unknown):value is string{return typeof value==="string"&&canonical.test(value);}
function exactContext(proof:ShiftRuntimeProof,actor:ScopeContext,centerId:string){
 return actor.founderMode===false&&actor.userId===proof.actorId&&actor.staffMemberId===proof.staffId&&centerId===proof.centerId&&Array.isArray(actor.centers)&&actor.centers.filter(c=>c&&typeof c==="object"&&c.id===proof.centerId).length===1;
}
export function configuredShiftRuntimeProof(input:{url:URL;env:ShiftRuntimeEnv;entry:TosVNextHomeShiftEntry;actor:ScopeContext;providerAdmitted?:true}):ShiftRuntimeProof|null{
 const {url,env,entry,actor,providerAdmitted}=input;
 if(env.APP_ENV!=="staging"||env.TOS_SHIFT_RUNTIME_ADMISSION!=="enabled"||env.TOS_CAMERA_M1_REVIEW==="enabled"||providerAdmitted!==true)return null;
 if(url.origin!=="https://tos.staging.pinohouse.art"||url.username||url.password||url.hash||url.pathname!=="/tos/shift/today"||entry.route.app!=="shift"||entry.route.path!==url.pathname||entry.route.tab!=="today")return null;
 const actorId=env.TOS_SHIFT_RUNTIME_ACTOR_ID,staffId=env.TOS_SHIFT_RUNTIME_STAFF_ID;
 if(!id(actorId)||!id(staffId))return null;
 if(url.searchParams.size!==1||url.searchParams.getAll("centerId").length!==1||url.searchParams.get("centerId")!==entry.centerId)return null;
 const centerId=selectCameraRuntimeCenter(env.TOS_SHIFT_RUNTIME_CENTER_ID,env.CAMERA_RUNTIME_ADDITIONAL_CENTER_ID,entry.centerId,[actorId,staffId]);
 if(!centerId)return null;
 const proof={actorId,staffId,centerId};
 return exactContext(proof,actor,centerId)?Object.freeze(proof):null;
}
/** Presentation only; a client proof cannot grant server authorization. */
export function shiftRuntimeProps(proof:ShiftRuntimeProof|null|undefined,actor:ScopeContext|null,centerId:string,entry:TosVNextHomeShiftEntry|undefined):{runtimeCameraAdmission?:true;runtimeCheckoutAdmission?:true}{
 if(!proof||!actor||!id(proof.actorId)||!id(proof.staffId)||!id(proof.centerId)||entry?.route.app!=="shift"||entry.route.path!=="/tos/shift/today"||entry.route.tab!=="today"||entry.centerId!==centerId||!exactContext(proof,actor,centerId))return {};
 return {runtimeCameraAdmission:true,runtimeCheckoutAdmission:true};
}
