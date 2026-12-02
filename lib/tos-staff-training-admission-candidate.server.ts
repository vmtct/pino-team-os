// PAP-946: isolated server-side admission candidate, not registered in any
// route, host policy, workflow or deployment. Provider and migration admission
// remain mandatory. No URL or browser flag can enable this feature.
import {teamCredentialFromHeaders,type TeamAccessEnv} from "./team-auth";
import {callWorkforceCoreWithCredential,type WorkforceCoreBinding} from "./workforce-core";
import {callTosLearningCoreWithStaffPassword,type TosLearningCoreBinding} from "./tos-learning-core";
import type {StaffPasswordCoreBinding} from "./staff-password-core";
type Env=TeamAccessEnv&{APP_ENV?:string;TOS_TRAINING_RUNTIME_ADMISSION?:string;TOS_TRAINING_RUNTIME_CORE_VERSION_ID?:string;TOS_TRAINING_RUNTIME_ACTOR_ID?:string;TOS_TRAINING_RUNTIME_STAFF_ID?:string;TOS_TRAINING_RUNTIME_CENTER_ID?:string;PINO_WORKFORCE_CORE?:WorkforceCoreBinding;PINO_TOS_LEARNING_CORE?:TosLearningCoreBinding;PINO_STAFF_PASSWORD_CORE?:Pick<StaffPasswordCoreBinding,"status">};
type Proof=Readonly<{actorId:string;staffMemberId:string;centerId:string}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const version=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const id=(x:unknown):x is string=>typeof x==="string"&&uuid.test(x);
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:null;
export async function authorizeStaffTrainingCandidate(url:URL,headers:Headers,env:Env):Promise<Proof|null>{
 if(typeof window!=="undefined"||env.APP_ENV!=="staging"||env.TOS_TRAINING_RUNTIME_ADMISSION!=="enabled"||headers.get("host")!=="tos.staging.pinohouse.art")return null;
 if(url.origin!=="https://tos.staging.pinohouse.art"||url.username||url.password||url.hash||!["/tos/training/progress","/tos/training/certificates"].includes(url.pathname))return null;
 const actorId=env.TOS_TRAINING_RUNTIME_ACTOR_ID,staffMemberId=env.TOS_TRAINING_RUNTIME_STAFF_ID,centerId=env.TOS_TRAINING_RUNTIME_CENTER_ID,expected=env.TOS_TRAINING_RUNTIME_CORE_VERSION_ID;
 if(!id(actorId)||!id(staffMemberId)||!id(centerId)||!expected||!version.test(expected)||url.searchParams.size!==1||url.searchParams.get("centerId")!==centerId)return null;
 if(headers.get("cookie")?.split(";").some(v=>v.trim().startsWith("pino_support_session=")))return null;
 const workforce=env.PINO_WORKFORCE_CORE,learning=env.PINO_TOS_LEARNING_CORE,auth=env.PINO_STAFF_PASSWORD_CORE;
 if(!workforce||!learning||!auth)return null;
 try{
  const credential=await teamCredentialFromHeaders(headers,env,"TOS");if(credential.kind!=="password")return null;
  const direct=async()=>{const s=await auth.status(credential.token);return s.userId===actorId&&s.staffMemberId===staffMemberId&&s.passwordChangeRequired===false;};
  const context=async()=>{
   const r=await callWorkforceCoreWithCredential(workforce,{method:"GET",path:"/context"},credential,{expectedCoreVersionId:expected});
   const c=obj(obj(r.body)?.data);
   return r.status===200&&c?.founderMode===false&&c.userId===actorId&&c.staffMemberId===staffMemberId&&Array.isArray(c.centers)&&c.centers.filter(x=>obj(x)?.id===centerId).length===1;
  };
  if(!await direct()||!await context())return null;
  // Core's canonical PERSON-mode catalog performs direct actor, Center and
  // view permission checks. An empty authorized page is legitimate.
  const r=await callTosLearningCoreWithStaffPassword(learning,{method:"GET",path:"learning/staff-mission-catalog",body:{centerId,limit:1}},credential.token);
  const page=obj(obj(r.body)?.data);
  if(r.status!==200||!page||!Array.isArray(page.items)||page.items.length>1||page.nextCursor!==null&&(!id(page.nextCursor)||page.items.length!==1||obj(page.items[0])?.id!==page.nextCursor))return null;
  if(!await context()||!await direct())return null;
  return Object.freeze({actorId,staffMemberId,centerId});
 }catch{return null;}
}
