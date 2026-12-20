/** Server-only; admission reads native Core classroom scope and never returns real roster records. */
import {authorizeTosV4Staging,type TosV4GateEnv} from "./tos-v4-staging-gate";
import {teamCredentialFromHeaders} from "./team-auth";
import {callTosLearningCoreWithCredential,type TosLearningCoreBinding} from "./tos-learning-core";
import {configuredPathwayReview,pathwayReviewCandidate,verifyPathwayReviewActor,verifyPathwayReviewDay,type PathwayReviewEnv} from "./pap2917-pathway-review-admission";
export type PathwayReviewServerEnv=TosV4GateEnv&PathwayReviewEnv&{PINO_TOS_LEARNING_CORE:TosLearningCoreBinding};
export async function authorizePathwayReview(headers:Headers,env:PathwayReviewServerEnv,centerId:string,pathname:string){
 const cfg=configuredPathwayReview(env);if(!cfg||typeof window!=="undefined")throw Error("PATHWAY_REVIEW_DENIED");
 const actor=await authorizeTosV4Staging(headers,env);
 if(!pathwayReviewCandidate(cfg,pathname,headers.get("host")??"",centerId,actor))throw Error("PATHWAY_REVIEW_DENIED");
 const credential=await teamCredentialFromHeaders(headers,env,"TOS");
 verifyPathwayReviewActor(cfg,actor,credential.kind);
 const response=await callTosLearningCoreWithCredential(env.PINO_TOS_LEARNING_CORE,{method:"GET",path:"/classroom/day",body:{centerId:cfg.centerId,localDate:cfg.date}},credential);
 if(response.status!==200||!response.body||typeof response.body!=="object")throw Error("PATHWAY_REVIEW_DENIED");
 const proof=verifyPathwayReviewDay(cfg,(response.body as {data?:unknown}).data);
 verifyPathwayReviewActor(cfg,await authorizeTosV4Staging(headers,env),credential.kind);
 return proof;
}
