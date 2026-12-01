/** PAP-2439 proposed same-origin facade contract, not a mounted route.
 * Authority remains with the admitted requester and Core. No credentials,
 * network call, route registration or fallback is performed here. */
import {parseCatalog,parseCatalogItem,parseAssignmentConfiguration,parseAssignment,createCatalogCommand,type ClassScope,type CatalogItem} from "./checklist-configuration-contract";
import type {CatalogPorts,CatalogCommand} from "./checklist-catalog-runtime";
import type {AssignmentPorts} from "./checklist-assignment-runtime";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const ho="/api/ho/checklist",bo="/api/bo/delivery/running-classes/";
type Method="GET"|"POST"|"PATCH";
export type ConfigurationRoute=Readonly<{surface:"HO"|"BO";method:Method;url:string;path:string;status:200|201;resource?:Readonly<{centerId:string}>;scope?:ClassScope}>;
function requireValue(value:unknown):asserts value{if(!value)throw Error("CHECKLIST_CONFIGURATION_PORT_UNVERIFIED");}
function id(value:unknown):value is string{return typeof value==="string"&&uuid.test(value);}
function exact(value:unknown,keys:readonly string[]):Record<string,unknown>{
 requireValue(value!==null&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(value,k)));
 return value as Record<string,unknown>;
}
export function configurationRoute(surface:"HO"|"BO",url:string,method:string):ConfigurationRoute|null{
 if(!["GET","POST","PATCH"].includes(method)||!url.startsWith("/")||url.startsWith("//")||url.includes("#")||url.includes("\\")||url.includes("%"))return null;
 const [pathname,query,...rest]=url.split("?");
 if(rest.length)return null;
 if(surface==="HO"){
  if(query!==undefined)return null;
  if(pathname===ho&&(method==="GET"||method==="POST"))return Object.freeze({surface,method,url,path:"ho/checklist",status:method==="POST"?201:200});
  if(method==="PATCH"&&pathname?.startsWith(ho+"/")&&id(pathname.slice(ho.length+1)))return Object.freeze({surface,method,url,path:"ho/checklist/"+pathname.slice(ho.length+1),status:200});
  return null;
 }
 if(surface!=="BO"||method==="POST"||!pathname?.startsWith(bo)||!pathname.endsWith("/checklist")||query===undefined)return null;
 const runningClassId=pathname.slice(bo.length,-"/checklist".length);
 if(!id(runningClassId))return null;
 const match=/^centerId=([^&]+)$/.exec(query),centerId=match?.[1];
 if(!id(centerId))return null;
 const scope=Object.freeze({centerId,runningClassId});
 return Object.freeze({surface,method:method as "GET"|"PATCH",url,path:"running-classes/"+runningClassId+"/checklist",resource:Object.freeze({centerId}),scope,status:200});
}
export type ConfigurationCommand=Readonly<{method:Method;path:string;resource?:Readonly<{centerId:string}>;idempotencyKey?:string;body?:unknown}>;
function validateVersion(value:unknown,min:number):value is number{return typeof value==="number"&&Number.isSafeInteger(value)&&value>=min&&value<Number.MAX_SAFE_INTEGER;}
export function configurationCommand(route:ConfigurationRoute,body?:unknown,key?:unknown):ConfigurationCommand{
 const canonical=configurationRoute(route.surface,route.url,route.method);
 requireValue(canonical&&JSON.stringify(canonical)===JSON.stringify(route));
 const base={method:route.method,path:route.path,...(route.resource?{resource:route.resource}:{})};
 if(route.method==="GET"){requireValue(body===undefined&&key===undefined);return Object.freeze(base);}
 if(route.method==="POST"){
  requireValue(typeof key==="string");
  const row=exact(body,["label","mode","status"]);
  return createCatalogCommand(row as Pick<CatalogItem,"label"|"mode"|"status">,key);
 }
 requireValue(key===undefined);
 if(route.surface==="HO"){
  const row=exact(body,["label","mode","status","expectedVersion"]);
  requireValue(validateVersion(row.expectedVersion,1));
  const parsed=parseCatalogItem({itemId:route.path.slice("ho/checklist/".length),label:row.label,mode:row.mode,status:row.status,version:row.expectedVersion});
  return Object.freeze({...base,body:Object.freeze({label:parsed.label,mode:parsed.mode,status:parsed.status,expectedVersion:parsed.version})});
 }
 const row=exact(body,["itemIds","expectedVersion"]);
 requireValue(route.scope&&validateVersion(row.expectedVersion,0)&&Array.isArray(row.itemIds)&&row.itemIds.every(id)&&new Set(row.itemIds).size===row.itemIds.length);
 return Object.freeze({...base,body:Object.freeze({itemIds:Object.freeze([...row.itemIds]),expectedVersion:row.expectedVersion})});
}
export type ConfigurationRequest=Readonly<{route:ConfigurationRoute;command:ConfigurationCommand}>;
export type AdmittedConfigurationRequester=(request:ConfigurationRequest,signal:AbortSignal)=>Promise<Readonly<{status:number;body:unknown}>>;
async function send(requester:AdmittedConfigurationRequester,route:ConfigurationRoute|null,signal:AbortSignal,body?:unknown,key?:unknown):Promise<unknown>{
 signal.throwIfAborted();requireValue(route);
 const command=configurationCommand(route,body,key);
 const response=await requester(Object.freeze({route,command}),signal);
 signal.throwIfAborted();
 requireValue(response.status===route.status);
 return exact(response.body,["data"]).data;
}
export function catalogConfigurationPorts(requester:AdmittedConfigurationRequester):CatalogPorts{
 return {
  read:async signal=>parseCatalog(await send(requester,configurationRoute("HO",ho,"GET"),signal)),
  write:async(command:CatalogCommand,signal)=>{
   const path=command.method==="POST"?ho:ho+"/"+command.path.slice("ho/checklist/".length);
   const route=configurationRoute("HO",path,command.method);
   requireValue(route&&route.path===command.path);
   return parseCatalogItem(await send(requester,route,signal,command.body,command.method==="POST"?command.idempotencyKey:undefined));
  }
 };
}
export function assignmentConfigurationPorts(requester:AdmittedConfigurationRequester,scope:ClassScope):AssignmentPorts{
 const fixed=Object.freeze({...scope}),url=bo+fixed.runningClassId+"/checklist?centerId="+fixed.centerId;
 const route=(method:"GET"|"PATCH")=>configurationRoute("BO",url,method);
 requireValue(route("GET"));
 return {
  read:async(current,signal)=>{
   requireValue(current.centerId===fixed.centerId&&current.runningClassId===fixed.runningClassId);
   return parseAssignmentConfiguration(await send(requester,route("GET"),signal),fixed);
  },
  save:async(command,signal)=>{
   const target=route("PATCH");
   requireValue(target&&command.method==="PATCH"&&command.path===target.path&&command.resource.centerId===fixed.centerId&&Object.keys(command.resource).length===1);
   return parseAssignment(await send(requester,target,signal,command.body),fixed);
  }
 };
}
