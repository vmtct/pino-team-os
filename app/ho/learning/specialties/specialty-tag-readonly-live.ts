/** PAP-2895: ordinary canonical HO Specialty read-only association projection.
 * Only already-authorized catalogue/detail IDs are read. No generic writer, tag filter or permission grant. */
import type {SurfaceProvider,ProviderRecord} from "@/lib/workspace-adapters";
import {surfaceSession} from "@/lib/workspace-adapters/session";
import {bindSurface} from "@/lib/workspace-adapters/adapter";
import {browserTddNavigation} from "@/lib/workspace-adapters/navigation";
import {TddRegistry,type TableQuery} from "@/lib/workspace-schema";
import {GLOBAL_TAG_HO_HOST,globalTagDefinitionHostDecision} from "@/lib/global-tag-host-contract";
import type {MissionRegistryTag} from "@/lib/mission-global-tag-registry";
import {specialtyProvider,specialtyFields,verifySpecialtyExtension} from "./schema";
import type {SpecialtyTagFields} from "./SpecialtyTagReadOnlyPresentation";
import {specialtyTagVisualizationDefinition,specialtyTagVisualizationQuery,type SpecialtyTagState} from "./SpecialtyTagReadOnlyPresentation";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const colors=["neutral","accent","info","success","warning","danger"] as const;
const permissions=["catalog.learning.view","global_tag.definition.view","global_tag.association.manage"] as const;
type Base=typeof specialtyFields;
function toSpecialtyBaseQuery(q:TableQuery<SpecialtyTagFields>):TableQuery<Base>{if(q.filters.rules.some(r=>r.field==="globalTagIds")||q.sort?.field==="globalTagIds"||q.group?.field==="globalTagIds")throw Error("Tag query not admitted");return {...q,order:q.order.filter(k=>k!=="globalTagIds"),visible:q.visible.filter(k=>k!=="globalTagIds")} as TableQuery<Base>;}
const object=(x:unknown):Record<string,unknown>=>{
 if(!x||typeof x!=="object"||Array.isArray(x))throw Error("Invalid association envelope");
 return x as Record<string,unknown>;
};
export function parseSpecialtyAssociationRead(raw:unknown):readonly MissionRegistryTag[]{
 const data=object(object(raw).data);
 if(typeof data.version!=="number"||!Number.isSafeInteger(data.version)||data.version<0||!Array.isArray(data.tags))throw Error("Invalid association version");
 const ids=new Set<string>(),keys=new Set<string>();
 const tags:MissionRegistryTag[]=data.tags.map(raw=>{
  const x=object(raw);
  if(typeof x.id!=="string"||!uuid.test(x.id)||ids.has(x.id)||typeof x.key!=="string"||!(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).test(x.key)||x.key.length>64||keys.has(x.key)||
     typeof x.label!=="string"||!x.label.trim()||x.label!==x.label.trim().normalize("NFC")||[...x.label].length>80||/[\x00-\x1f\x7f]/.test(x.label)||
     !colors.includes(x.color as typeof colors[number])||(x.status!=="ACTIVE"&&x.status!=="ARCHIVED")||
     typeof x.version!=="number"||!Number.isSafeInteger(x.version)||x.version<1)throw Error("Invalid associated tag");
  ids.add(x.id);keys.add(x.key);
  return Object.freeze({id:x.id,key:x.key,label:x.label,color:x.color as typeof colors[number],status:x.status,version:x.version});
 });
 return Object.freeze(tags);
}
export function createSpecialtyReadOnlyProjection(base:SurfaceProvider<Base>,authorize:(key:string)=>boolean,origin:string,fetcher:typeof fetch=fetch){
 if(base.pagination!=="local-ui"||base.mutation||origin!=="https://"+GLOBAL_TAG_HO_HOST)throw Error("Specialty projection requires canonical HO read source");
 let disposed=false,sequence=0;
 const state=new Map<string,SpecialtyTagState>(),latest=new Map<string,number>();
 const allowed=()=>!disposed&&permissions.every(authorize);
 async function enrich(record:ProviderRecord<Base>,signal:AbortSignal):Promise<ProviderRecord<SpecialtyTagFields>>{
  const id=record.row.id;const ticket=++sequence;latest.set(id,ticket);
  let value:SpecialtyTagState={kind:"denied"};
  if(allowed()){
   if(!uuid.test(id))value={kind:"unavailable"};
   else try{
    const path="/api/founder/global-tags/associations/learning_specialty_v2/"+id;
    if(globalTagDefinitionHostDecision(GLOBAL_TAG_HO_HOST,path,"GET")!=="next")throw Error("Association route not admitted");
    signal.throwIfAborted();
    const response=await fetcher(origin+path,{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal});
    signal.throwIfAborted();
    if(response.status===401||response.status===403)value={kind:"denied"};
    else if(!response.ok)value={kind:"unavailable"};
    else value={kind:"ready",tags:parseSpecialtyAssociationRead(await response.json())};
   }catch(error){if(signal.aborted)throw error;value={kind:"unavailable"};}
  }
  signal.throwIfAborted();
  if(!allowed())value={kind:"denied"};
  if(!disposed&&latest.get(id)===ticket)state.set(id,value);
  return {...record,row:Object.freeze({...record.row,globalTagIds:value.kind==="ready"?Object.freeze(value.tags.map(t=>t.id)):null})};
 }
 const provider:SurfaceProvider<SpecialtyTagFields>={
  pagination:"local-ui",
  async list(query,scope,transport,signal){
   const result=await base.list(toSpecialtyBaseQuery(query),scope,transport,signal);
   if(result.records.length!==result.total)throw Error("Incomplete Specialty catalogue");
   const records:ProviderRecord<SpecialtyTagFields>[]=[];
   // Bound concurrency, preserve exact native order and count; no tag predicate.
   for(let i=0;i<result.records.length;i+=6){
    signal.throwIfAborted();
    records.push(...await Promise.all(result.records.slice(i,i+6).map(r=>enrich(r,signal))));
   }
   return {records,total:result.total};
  },
  async detail(id,scope,transport,signal){
   const record=await base.detail(id,scope,transport,signal);
   if(!record){state.delete(id);latest.delete(id);return null;}
   if(record.row.id!==id)throw Error("Specialty identity mismatch");
   return enrich(record,signal);
  },
  history:base.history
 };
 function stateFor(id:string,globalTagIds?:unknown):SpecialtyTagState{
  if(!allowed())return {kind:"denied"};
  const current=state.get(id)??{kind:"loading" as const};
  if(current.kind!=="ready")return current;
  // Never render a different association set against an older native row.
  if(!Array.isArray(globalTagIds)||globalTagIds.length!==current.tags.length||new Set(globalTagIds).size!==globalTagIds.length||!current.tags.every(t=>globalTagIds.includes(t.id)))return {kind:"unavailable"};
  return current;
 }
 return {provider,stateFor,dispose:()=>{disposed=true;state.clear();latest.clear()}};
}
export async function openSpecialtyReadOnlyWorkspace(signal:AbortSignal){
 const session=surfaceSession("HO",undefined);
 try{
  await session.refresh(signal);
  if(!session.context.authorize("global_tag.definition.view")){session.dispose();return null;}
  const projection=createSpecialtyReadOnlyProjection(specialtyProvider,session.context.authorize,session.origin);
  try{
   const adapter=await bindSurface(session,{registry:new TddRegistry(verifySpecialtyExtension),definition:specialtyTagVisualizationDefinition,provider:projection.provider},signal);
   const navigation=browserTddNavigation("HO","specialties",specialtyTagVisualizationQuery);
   return {adapter,navigation,stateFor:projection.stateFor,dispose:()=>{projection.dispose();adapter.dispose()}};
  }catch(error){projection.dispose();throw error}
 }catch(error){session.dispose();throw error}
}
export type SpecialtyReadOnlyWorkspaceReady=NonNullable<Awaited<ReturnType<typeof openSpecialtyReadOnlyWorkspace>>>;