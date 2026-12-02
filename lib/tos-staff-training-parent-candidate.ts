// PAP-946: unmounted adapter for existing TOS parent. Admission must be
// supplied by the trusted server parent, not a query or client storage flag.
import {createStaffTrainingRuntimeCandidate} from "./tos-staff-training-runtime-candidate";
import type {WorkforceContext} from "./workforce-api";
import type {StaffQualification} from "./training-model";
type Proof=Readonly<{actorId:string;staffMemberId:string;centerId:string}>;
type Ports={selectedCenter:()=>string|null;fetcher?:typeof fetch;factory?:IDBFactory;nonce?:()=>string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const id=(v:unknown):v is string=>typeof v==="string"&&uuid.test(v);
const obj=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
const fail=():never=>{throw Error("STAFF_TRAINING_PARENT_UNVERIFIED");};
function matchContext(p:Proof,value:unknown){
 const c=obj(value);
 return !!c&&c.founderMode===false&&c.userId===p.actorId&&c.staffMemberId===p.staffMemberId&&Array.isArray(c.centers)&&c.centers.filter(x=>obj(x)?.id===p.centerId).length===1;
}
export function createStaffTrainingParentCandidate(proof:Proof|null,context:WorkforceContext|null,ports:Ports){
 if(!proof||!id(proof.actorId)||!id(proof.staffMemberId)||!id(proof.centerId)||!matchContext(proof,context)||ports.selectedCenter()!==proof.centerId)return null;
 const scope=Object.freeze({actorId:proof.actorId,staffMemberId:proof.staffMemberId,centerId:proof.centerId});
 const fetcher=ports.fetcher??globalThis.fetch.bind(globalThis);
 async function read(path:string,signal?:AbortSignal){
  const response=await fetcher(path,{method:"GET",credentials:"same-origin",redirect:"error",cache:"no-store",signal});
  if(response.status!==200)return fail();const body=obj(await response.json());if(!body||!Object.hasOwn(body,"data"))return fail();return body.data;
 }
 async function direct(){
  const support=obj(await read("/api/support-session/status"));
  if(support?.active!==false||support.invalid!==false)return false;
  const staff=obj(await read("/api/staff-auth/status"));
  return staff?.authenticated===true&&staff.userId===scope.actorId&&staff.staffMemberId===scope.staffMemberId&&staff.passwordChangeRequired===false;
 }
 async function loadScope(){
  if(ports.selectedCenter()!==scope.centerId||!await direct())return null;
  const fresh=await read("/api/workforce/context");
  if(!matchContext(scope,fresh)||ports.selectedCenter()!==scope.centerId||!await direct()||ports.selectedCenter()!==scope.centerId)return null;
  return scope;
 }
 const nonce=ports.nonce??(()=>{
  const b=crypto.getRandomValues(new Uint8Array(16));let ms=Date.now();
  for(let i=5;i>=0;i--){b[i]=ms%256;ms=Math.floor(ms/256);}
  b[6]=(b[6]!&15)|112;b[8]=(b[8]!&63)|128;
  const hex=Array.from(b,v=>v.toString(16).padStart(2,"0")).join("");
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
 });
 const qualifications=async(signal:AbortSignal)=>{
  const result=obj(await read("/api/workforce/training/self",signal));signal.throwIfAborted();
  if(!result||!Array.isArray(result.qualifications))return fail();
  return result.qualifications.map((raw:unknown)=>{
   const v=obj(raw);if(!v||v.staffMemberId!==scope.staffMemberId||!id(v.id)||!id(v.sourceAssignmentId)||typeof v.qualificationCode!=="string"||!["ACTIVE","EXPIRED","REVOKED"].includes(String(v.status))||typeof v.grantedAt!=="string"||!Number.isFinite(Date.parse(v.grantedAt))||v.expiresAt!==null&&(typeof v.expiresAt!=="string"||!Number.isFinite(Date.parse(v.expiresAt))))return fail();
   return {id:v.id,staffMemberId:scope.staffMemberId,sourceAssignmentId:v.sourceAssignmentId,qualificationCode:v.qualificationCode,status:v.status,grantedAt:v.grantedAt,expiresAt:v.expiresAt} as StaffQualification;
  });
 };
 return createStaffTrainingRuntimeCandidate(scope,{loadScope,qualifications,nonce,fetcher,factory:ports.factory});
}
