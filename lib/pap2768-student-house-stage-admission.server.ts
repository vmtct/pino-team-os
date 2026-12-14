/** PAP-2768 M1B preparation. Uses only existing Core read authorities.
 * Exact bounded M1B ingress; real TV policies and all business writes stay separate.
 */
import {authorizeTosV4Staging,type TosV4GateEnv} from "./tos-v4-staging-gate";
import {teamCredentialFromHeaders} from "./team-auth";
import {callTosLearningCoreWithCredential,type TosLearningCoreBinding} from "./tos-learning-core";
import {readStaffPublishedViewer} from "./pinoria-tv-viewer-v1-staff";
import {parseStaffTvRead} from "./pnr-tv-station-read";
import {configuredStudentHouseStage,STUDENT_HOUSE_STAGE_HOST,studentHouseStageRoute,verifyStudentHouseStageProof,type StudentHouseStageEnv} from "./pap2768-student-house-stage-contract";
import {PAP2768_STATION_ROUTE,PAP2768_TV_ROUTE} from "./pap2768-student-house-native-route";
import {configuredNativeGiftStage,nativeGiftStageSurface,nativeGiftStageProofUrl,verifyNativeGiftStageProof,type NativeGiftStageEnv,type NativeGiftStageProof} from "./pap2768-student-house-native-stage";
export type StudentHouseAdmissionEnv=TosV4GateEnv&StudentHouseStageEnv&NativeGiftStageEnv&{PINO_TOS_LEARNING_CORE:TosLearningCoreBinding};
import {STUDENT_HOUSE_PROOF_PATH} from "./pap2768-student-house-stage-ingress";
const origin="https://"+STUDENT_HOUSE_STAGE_HOST;
const fail=():never=>{throw Error("Student House review admission denied");};
export async function authorizeStudentHouseStage(url:URL,headers:Headers,env:StudentHouseAdmissionEnv){
 if(typeof window!=="undefined"||headers.get("host")!==STUDENT_HOUSE_STAGE_HOST)return fail();
 const config=configuredStudentHouseStage(env);
 if(!config||!studentHouseStageRoute(url,config))return fail();
 const credential=await teamCredentialFromHeaders(headers,env,"TOS");
 if(credential.kind!=="password")return fail();
 return verifyStudentHouseStageProof(url,env,{
  actor:async()=>{const actor=await authorizeTosV4Staging(headers,env);return {userId:actor.userId,staffMemberId:actor.staffMemberId,founderMode:actor.founderMode,centers:actor.centers,credentialKind:credential.kind};},
  canReadStation:async centerId=>{
   const read=await callTosLearningCoreWithCredential(env.PINO_TOS_LEARNING_CORE,{method:"GET",path:"/pinoria/tv-policies/visible",body:{centerId}},credential);
   if(read.status!==200)return false;
   // Validate the response, but do not pass any live data to the fixture.
   parseStaffTvRead(read.body,centerId);
   return true;
  },
  canViewPublishedHouse:async(centerId,policyRef)=>{
   const read=await readStaffPublishedViewer(new Request(origin+"/tv/p/"+policyRef,{method:"GET",headers}),env,policyRef);
   return read.kind==="published"&&read.policy.selectedCenterId===centerId&&read.policy.policyRef===policyRef;
  }
 });
}
/** Native review uses the actual published House Ambient and actual QA
 * Student/Self pins. This never issues a new authorization or command. */
export async function authorizeNativeGiftStage(url:URL,headers:Headers,env:StudentHouseAdmissionEnv):Promise<NativeGiftStageProof>{
 if(typeof window!=="undefined"||headers.get("host")!==STUDENT_HOUSE_STAGE_HOST)return fail();
 const config=configuredNativeGiftStage(env);if(!config||!nativeGiftStageSurface(url,config))return fail();
 const credential=await teamCredentialFromHeaders(headers,env,"TOS");
 if(credential.kind!=="password")return fail();
 return verifyNativeGiftStageProof(url,env,{
  actor:async()=>{const actor=await authorizeTosV4Staging(headers,env);return {userId:actor.userId,staffMemberId:actor.staffMemberId,founderMode:actor.founderMode,centers:actor.centers,credentialKind:credential.kind};},
  canReadStation:async centerId=>{
   const read=await callTosLearningCoreWithCredential(env.PINO_TOS_LEARNING_CORE,{method:"GET",path:"/pinoria/tv-policies/visible",body:{centerId}},credential);
   if(read.status!==200)return false;parseStaffTvRead(read.body,centerId);return true;
  },
  canViewPublishedHouse:async(centerId,policyRef)=>{
   const read=await readStaffPublishedViewer(new Request(origin+"/tv/p/"+policyRef,{method:"GET",headers}),env,policyRef);
   return read.kind==="published"&&read.policy.selectedCenterId===centerId&&read.policy.policyRef===policyRef;
  }
 });
}

/** Prepare a narrow recheck handler; no write methods, no arbitrary real policy selector. */
export async function handleStudentHouseStageProof(request:Request,loadEnv:()=>Promise<StudentHouseAdmissionEnv>){
 const opts={headers:{"cache-control":"no-store"}};
 if(request.method!=="GET")return Response.json({error:{code:"METHOD_NOT_ALLOWED"}},{...opts,status:405,headers:{...opts.headers,allow:"GET"}});
 const url=new URL(request.url),q=url.searchParams,surface=q.get("surface");
 if(url.origin!==origin||request.headers.get("host")!==STUDENT_HOUSE_STAGE_HOST||url.pathname!==STUDENT_HOUSE_PROOF_PATH||url.hash||url.username||url.password||q.size!==1||q.getAll("surface").length!==1||(surface!=="STATION"&&surface!=="TV"))return Response.json({error:{code:"NOT_FOUND"}},{...opts,status:404});
 try{
  const env=await loadEnv();
  const native=configuredNativeGiftStage(env);
  const data=native?await authorizeNativeGiftStage(nativeGiftStageProofUrl(native,surface),request.headers,env):
   await authorizeStudentHouseStage(new URL(origin+(surface==="STATION"?PAP2768_STATION_ROUTE:PAP2768_TV_ROUTE)),request.headers,env);
  return Response.json({data},opts);
 }catch{return Response.json({error:{code:"REVIEW_DENIED"}},{...opts,status:403});}
}
