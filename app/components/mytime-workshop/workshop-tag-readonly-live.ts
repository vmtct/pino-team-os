/** PAP-2896 — read associations only for an authorized canonical HO Workshop row. */
import {GLOBAL_TAG_HO_HOST,globalTagDefinitionHostDecision} from "@/lib/global-tag-host-contract";
import type {MissionRegistryTag} from "@/lib/mission-global-tag-registry";
import type {WorkshopTagState} from "./WorkshopTagReadOnlyPresentation";
const permissions=["learning.mytime_workshop.ho_view","global_tag.definition.view","global_tag.association.manage"] as const;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const colors=["neutral","accent","info","success","warning","danger"] as const;
const object=(x:unknown):Record<string,unknown>=>{
 if(!x||typeof x!=="object"||Array.isArray(x))throw Error("Invalid association envelope");
 return x as Record<string,unknown>;
};
export function parseWorkshopAssociationRead(raw:unknown):readonly MissionRegistryTag[]{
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
export function createWorkshopTagReader(origin:string,authorize:(p:string)=>boolean,fetcher:typeof fetch=fetch){
 const states=new Map<string,WorkshopTagState>(),sequence=new Map<string,number>();
 let n=0;
 const allowed=()=>origin==="https://"+GLOBAL_TAG_HO_HOST&&permissions.every(authorize);
 const read=(id:string):WorkshopTagState=>!allowed()?{kind:"denied"}:states.get(id)??{kind:"unavailable"};
 async function load(id:string,signal:AbortSignal){
  const token=++n;sequence.set(id,token);
  let next:WorkshopTagState={kind:"denied"};
  if(allowed()){
   if(!uuid.test(id))next={kind:"unavailable"};
   else try{
    const path="/api/founder/global-tags/associations/mytime_workshop_event/"+id;
    if(globalTagDefinitionHostDecision(GLOBAL_TAG_HO_HOST,path,"GET")!=="next")throw Error("Unadmitted Workshop read");
    signal.throwIfAborted();
    const response=await fetcher(origin+path,{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal});
    signal.throwIfAborted();
    if(response.status===401||response.status===403)next={kind:"denied"};
    else if(!response.ok)next={kind:"unavailable"};
    else next={kind:"ready",tags:parseWorkshopAssociationRead(await response.json())};
   }catch(e){if(signal.aborted)throw e;next={kind:"unavailable"};}
  }
  signal.throwIfAborted();
  if(!allowed())next={kind:"denied"};
  if(sequence.get(id)===token)states.set(id,next);
 }
 return {read,load,expect:(ids:readonly string[])=>{for(const id of ids)if(!states.has(id))states.set(id,{kind:"loading"});},unavailable:(ids:readonly string[],force=false)=>{for(const id of ids)if(force||!states.has(id)||states.get(id)?.kind==="loading")states.set(id,{kind:"unavailable"});}};
}
