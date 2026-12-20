/** PAP-2524 review-only ingress; no shared TOS page-route change. */


import type {LessonReviewPorts} from "@/lib/pap2524-lesson-review-server";
import type {LessonReviewEnv} from "@/lib/pap2524-lesson-review-adapter";
import {authorizeTosV4Staging,type TosV4GateEnv} from "@/lib/tos-v4-staging-gate";
import {teamCredentialFromHeaders} from "@/lib/team-auth";
import {callTosLearningCoreWithCredential,type TosLearningCoreBinding} from "@/lib/tos-learning-core";
import {createV18bApiTransport} from "@/lib/tos-classroom-v18b-api";
import {createTosMissionAssignmentApiTransport} from "@/lib/tos-mission-assignment-api";
import {readTosEligibleMissions} from "@/lib/tos-mission-assignment-choices";
import {getTosMissionCommandChoices} from "@/lib/tos-mission-assignment-command-runtime";
import {tosQueryParamValue} from "@/lib/tos-query-params";
import {tosLearningCoreTarget} from "@/lib/tos-completion-get-bridge";


import {handleTosLessonCandidate,missionLessonEndpoint} from "@/lib/tos-mission-lesson-bridge-candidate";
import {toLessonReaderCandidate} from "@/lib/pap2524-lesson-reader-dto-candidate";
export type LessonReviewRuntimeEnv=LessonReviewEnv&TosV4GateEnv&{PINO_TOS_LEARNING_CORE:TosLearningCoreBinding};
export function createLessonReviewPorts(request:Request,env:LessonReviewRuntimeEnv):LessonReviewPorts{

 const credential=async()=>{const c=await teamCredentialFromHeaders(request.headers,env,"TOS");if(c.kind!=="password")throw Error("Password session required");return c};
 const transport:typeof fetch=async(input,init)=>{
  if(typeof input!=="string"||init?.method!=="GET")throw Error("Read only");
  const url=new URL(input,"https://tos.staging.pinohouse.art");
  const prefix="/api/tos-learning/";
  if(url.origin!=="https://tos.staging.pinohouse.art"||!url.pathname.startsWith(prefix))throw Error("Invalid read");
  const normalized=url.pathname.slice(prefix.length);
  if(!/^(?:classroom\/day|learning\/missions\/eligible|learning\/mission-assignments(?:\/[a-f0-9-]{36})?)$/.test(normalized))throw Error("Read not admitted");
  const body:Record<string,unknown>={};
  for(const [key,value] of url.searchParams)body[key]=tosQueryParamValue(key,value,normalized);
  const result=await callTosLearningCoreWithCredential(env.PINO_TOS_LEARNING_CORE,{method:"GET",...tosLearningCoreTarget("GET",normalized,url,body)},await credential());
  return Response.json(result.body,{status:result.status,headers:{"cache-control":"no-store"}});
 };
 const day=createV18bApiTransport(false,transport).today,assignments=createTosMissionAssignmentApiTransport(false,transport);
 return {
  actor:async()=>{await credential();return authorizeTosV4Staging(request.headers,env)},
  day,assignment:assignments.get,assigned:scope=>assignments.list({...scope,status:'ASSIGNED',limit:100}),
  privateDocument:async(scope,assignment)=>{
   const endpoint=missionLessonEndpoint(scope,assignment);if(!endpoint)return null;
   const url=new URL(endpoint,request.url),prefix="/api/tos-learning/";
   if(url.origin!=="https://tos.staging.pinohouse.art"||!url.pathname.startsWith(prefix))return null;
   const response=await handleTosLessonCandidate(new Request(url,{method:"GET",headers:request.headers}),url.pathname.slice(prefix.length),env.PINO_TOS_LEARNING_CORE,await credential());
   if(!response?.ok)return null;
   const body=await response.json() as {data?:unknown};
   return toLessonReaderCandidate(body.data,scope,assignment);
  },
  choices:scope=>getTosMissionCommandChoices(scope,{today:day,assignments,eligible:s=>readTosEligibleMissions(s,transport)})
 };
}
