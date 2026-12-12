import {authorizeHoProductionShell,type HoEnv} from "./ho-auth";
import {BoShellGateError} from "./bo-shell-gate";
import {teamCredential,TeamAuthError} from "./team-auth";
import {callFounderCoreWithStaffPassword,type PinoCoreBinding} from "./founder-core";
import {hoProductionNativeBeEnabled,decideHoProductionIngress} from "./ho-production-admission";
import {M11_HO_LEARNING_ACTOR,m11HoLearningApi,m11HoLearningRequest,m11LearningId} from "./ho-m11-learning-contract";
import {parseHoMissionCommand} from "./ho-mission-write-facade";
import {mapHoPaths} from "./ho-paths";
interface Env extends HoEnv{PINO_CORE?:PinoCoreBinding}
const reply=(status:number,body:unknown)=>Response.json(body,{status,headers:{"cache-control":"private, no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"}});
const fail=(status:number)=>reply(status,{error:{code:"HO_LEARNING_UNAVAILABLE"}});
const record=(v:unknown):Record<string,unknown>|null=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
export async function handleM11HoLearning(request:Request,env:Env,routeId?:string):Promise<Response>{
 const u=new URL(request.url),scope=m11HoLearningApi(u,request.method);
 if(!scope||scope.id!==(routeId??null)||!hoProductionNativeBeEnabled(env)||!m11HoLearningRequest(request)||decideHoProductionIngress(request,env)!=="application")return fail(404);
 const write=scope.kind==="create"||scope.kind==="update";let dispatched=false;
 try{
  let command;if(write){const raw=await request.text();if(raw.length>16000)return fail(413);command=parseHoMissionCommand(JSON.parse(raw),request.method as "POST"|"PUT");if(!command)return fail(400);}
  const prove=async()=>{const actor=await authorizeHoProductionShell(request.headers,env);const keys=actor.permissionKeys;const required=scope.kind==="paths"?["team.bo.access","catalog.learning.manage"]:["team.bo.access","catalog.learning.view","learning.mission.manage"];if(actor.userId!==request.headers.get(M11_HO_LEARNING_ACTOR)||!required.every(k=>keys.includes(k)))throw new BoShellGateError(403,"Learning authority denied");return actor;};
  const actor=await prove(),credential=await teamCredential(request,env,"BO");if(credential.kind!=="password")return fail(401);if(!env.PINO_CORE?.executeWithStaffPassword)return fail(503);
  dispatched=write;
  const result=await callFounderCoreWithStaffPassword(env.PINO_CORE,{method:request.method,path:scope.corePath,...(write?{body:command,idempotencyKey:request.headers.get("idempotency-key")!}:scope.kind==="paths"?{body:{}}:{})},credential.token);
  if(result.status!==(scope.kind==="create"?201:200))return fail(dispatched&&result.status>=500?503:result.status>=400&&result.status<=599?result.status:502);
  const after=await prove();if(after.userId!==actor.userId)return fail(dispatched?503:403);
  const data=record(result.body)?.data;
  if(scope.kind==="paths"){const rows=record(data)?.paths;if(!Array.isArray(rows)||rows.length>4||mapHoPaths(data).length!==rows.length)return fail(502);}
  else if(scope.kind==="list"){const limit=Number(u.searchParams.get("limit")??"50");if(!Array.isArray(data)||data.length>limit||data.some(r=>!m11LearningId(record(r)?.id))||new Set(data.map(r=>record(r)!.id)).size!==data.length)return fail(502);}
  else if(scope.kind!=="history"){const r=record(data);if(!m11LearningId(r?.id)||scope.id!==null&&r?.id!==scope.id||!Number.isSafeInteger(r?.version)||Number(r?.version)<1)return fail(dispatched?503:502);if(command&&Object.entries(command).some(([k,v])=>k!=="expectedVersion"&&r?.[k]!==v))return fail(503);if(scope.kind==="update"&&Number(r?.version)!==command!.expectedVersion!+1)return fail(503);}
  return reply(result.status,{data});
 }catch(error){return fail(dispatched?503:error instanceof BoShellGateError||error instanceof TeamAuthError?error.status:error instanceof SyntaxError?400:503);}
}
