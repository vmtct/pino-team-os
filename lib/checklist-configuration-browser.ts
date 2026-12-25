/** PAP-2489 / SCH-OPENING-EVIDENCE. Feature-local browser port, not a
 * route or authority provider. The future authenticated facade must compare
 * the expected principal with its independently authenticated current actor. */
import {checklistCapabilityPorts,checklistCapabilityRequest,type ExpectedChecklistContext} from "./checklist-configuration-capability";
import {configurationRoute,configurationCommand} from "./checklist-configuration-port";

export const checklistExpectedPrincipalHeader="x-pino-expected-checklist-principal";
function requireValue(value:unknown):asserts value {
 if(!value)throw Error("CHECKLIST_BROWSER_UNVERIFIED");
}
function same(a:unknown,b:unknown):boolean{return JSON.stringify(a)===JSON.stringify(b);}

export function browserChecklistPorts(raw:ExpectedChecklistContext,fetcher:typeof fetch=fetch,closing=false){
 // Validate before retaining a stable context; caller changes require new ports.
 const capability=checklistCapabilityRequest(raw);
 const context:ExpectedChecklistContext=raw.surface==="BO"
  ?Object.freeze({...raw,scope:Object.freeze({...raw.scope})})
  :Object.freeze({...raw});
 const send=async(url:string,method:string,signal:AbortSignal,body?:unknown,key?:string)=>{
  signal.throwIfAborted();
  const headers:Record<string,string>={accept:"application/json",[checklistExpectedPrincipalHeader]:context.actorId};
  if(closing&&context.surface==="BO"&&!url.includes("/capabilities"))headers["x-pino-checklist-phase"]="CLOSING";
  if(body!==undefined)headers["content-type"]="application/json";
  if(key!==undefined)headers["idempotency-key"]=key;
  const response=await fetcher(url,{method,credentials:"same-origin",mode:"same-origin",redirect:"error",cache:"no-store",signal,headers,...(body!==undefined?{body:JSON.stringify(body)}:{})});
  signal.throwIfAborted();
  requireValue(!response.redirected&&response.type!=="opaqueredirect"&&response.type!=="opaque");
  if(response.status!==200&&response.status!==201)return {status:response.status,body:null};
  requireValue(/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type")??""));
  const result:unknown=await response.json();
  signal.throwIfAborted();
  return {status:response.status,body:result};
 };
 return checklistCapabilityPorts(context,async(request,signal)=>{
  requireValue(same(request,capability));
  return send(capability.url,"GET",signal);
 },async(request,signal)=>{
  const route=configurationRoute(context.surface,request.route.url,request.route.method);
  requireValue(route&&same(route,request.route));
  if(context.surface==="BO")requireValue(route.scope?.centerId===context.scope.centerId&&route.scope?.runningClassId===context.scope.runningClassId);
  const command=configurationCommand(route,request.command.body,request.command.idempotencyKey);
  requireValue(same(command,request.command));
  return send(route.url,command.method,signal,command.body,command.idempotencyKey);
 });
}
