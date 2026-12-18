/** PAP-2914: Staging presentation admission for every canonically authorized Staff.
 * The provider flag is a trusted server-side delivery proof, not a client/query input.
 * Every Core operation remains independently authenticated and authorized.
 */
import type {TosVNextHomeShiftEntry} from "./tos-vnext-canonical-entry";
export type ShiftRuntimeEnv={APP_ENV?:string;TOS_SHIFT_RUNTIME_ADMISSION?:string;TOS_SHIFT_RUNTIME_ACTOR_ID?:string;TOS_SHIFT_RUNTIME_STAFF_ID?:string;TOS_SHIFT_RUNTIME_CENTER_ID?:string;CAMERA_RUNTIME_ADDITIONAL_CENTER_ID?:string;TOS_CAMERA_M1_REVIEW?:string};
type ScopeContext={userId?:unknown;staffMemberId?:unknown;founderMode?:unknown;centers?:unknown};
export type ShiftRuntimeProof=Readonly<{actorId:string;staffId:string;centerId:string;historyRecoveryOnly?:true}>;
/** PAP-2807: canonical history receives evidence-only proof, never a clock proof. */
export function shiftRuntimeRoute(entry:TosVNextHomeShiftEntry|undefined):"today"|"history"|null{
 if(entry?.route.app!=="shift")return null;
 if(entry.route.tab==="today"&&entry.route.path==="/tos/shift/today")return "today";
 if(entry.route.tab==="hours"&&entry.route.path==="/tos/shift/history")return "history";
 return null;
}
const canonical=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function id(value:unknown):value is string{return typeof value==="string"&&canonical.test(value);}
function exactContext(proof:ShiftRuntimeProof,actor:ScopeContext,centerId:string){
 return actor.founderMode===false&&actor.userId===proof.actorId&&actor.staffMemberId===proof.staffId&&centerId===proof.centerId&&Array.isArray(actor.centers)&&actor.centers.filter(c=>c&&typeof c==="object"&&c.id===proof.centerId).length===1;
}
export function configuredShiftRuntimeProof(input:{url:URL;env:ShiftRuntimeEnv;entry:TosVNextHomeShiftEntry;actor:ScopeContext;providerAdmitted?:true}):ShiftRuntimeProof|null{
 const {url,env,entry,actor,providerAdmitted}=input;
 if(env.APP_ENV!=="staging"||env.TOS_SHIFT_RUNTIME_ADMISSION!=="enabled"||env.TOS_CAMERA_M1_REVIEW==="enabled"||providerAdmitted!==true)return null;
 const route=shiftRuntimeRoute(entry);
 if(url.origin!=="https://tos.staging.pinohouse.art"||url.username||url.password||url.hash||!route||entry.route.path!==url.pathname)return null;
 // Use the authenticated, version-pinned Core identity; legacy deployment bindings are not ACL.
 const actorId=actor.userId,staffId=actor.staffMemberId;
 if(!id(actorId)||!id(staffId)||actorId===staffId)return null;
 if(url.searchParams.size!==1||url.searchParams.getAll("centerId").length!==1||url.searchParams.get("centerId")!==entry.centerId)return null;
 const centerId=entry.centerId;
 if(!id(centerId)||centerId===actorId||centerId===staffId||centerId==="00000000-0000-7000-8000-000000000002")return null;
 const proof:ShiftRuntimeProof={actorId,staffId,centerId,...(route==="history"?{historyRecoveryOnly:true as const}:{})};
 return exactContext(proof,actor,centerId)?Object.freeze(proof):null;
}
/** Presentation only; a client proof cannot grant server authorization. */
export function shiftRuntimeProps(proof:ShiftRuntimeProof|null|undefined,actor:ScopeContext|null,centerId:string,entry:TosVNextHomeShiftEntry|undefined):{runtimeCameraAdmission?:true;runtimeCheckoutAdmission?:true;runtimeCheckoutRecoveryAdmission?:true}{
 const route=shiftRuntimeRoute(entry);
 if(!proof||!actor||!id(proof.actorId)||!id(proof.staffId)||!id(proof.centerId)||!route||entry?.centerId!==centerId||!exactContext(proof,actor,centerId))return {};
 if(route==="today"&&proof.historyRecoveryOnly===undefined)return {runtimeCameraAdmission:true,runtimeCheckoutAdmission:true};
 if(route==="history"&&proof.historyRecoveryOnly===true)return {runtimeCheckoutRecoveryAdmission:true};
 return {};
}
