/** PAP-2822 — native HO Mission tag session.
 * Call from a server-admitted Staging canonical page only. Existing session and
 * Founder facade authorize and persist the hosted pilot.
 */
import { BoApiError } from "./bo-api-error";
import { GLOBAL_TAG_HO_HOST, globalTagDefinitionHostDecision } from "./global-tag-host-contract";
import { readMissionRegistry, readMissionRegistryDefinition, parseMissionRegistryTag, type MissionRegistryScope } from "./mission-global-tag-registry";
import { createMissionTagAssociationReview, MISSION_TAG_REVIEW_IDS, type ReviewScope, type AuthorizedMissionRead, type AssociationReviewSnapshot, type ReviewSaveResult } from "./mission-tag-association-review";

const origin="https://"+GLOBAL_TAG_HO_HOST;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const keys=["team.bo.access","catalog.learning.view","learning.mission.manage","global_tag.definition.view"] as const;
type Actor=Readonly<{userId:string|null;entitled:boolean;permissionKeys:readonly string[]}>;
export type MissionTagNativeAdmission=Readonly<{
 environment:"staging"; enabled:true; actorId:string; emptyAssociationBaseline:readonly string[];
 allowArchivedDetach:boolean;
}>;
type AdmissionInput=Readonly<{environment:unknown;host:string;flag:unknown;mediaReviewActive:boolean;
 actor:Actor;emptyAssociationBaseline:readonly string[];allowArchivedDetach?:boolean}>;
/** Server-side caller must provide independently confirmed fixture baseline and current review config.
 * Do not activate from query parameters, cookies, localStorage or a UI control.
 */
export function missionTagNativeAdmission(input:AdmissionInput):MissionTagNativeAdmission|null {
 const {actor}=input;
 if(input.environment!=="staging"||input.host!==GLOBAL_TAG_HO_HOST||input.flag!=="1"||
   input.mediaReviewActive||!actor.entitled||!actor.userId||!uuid.test(actor.userId)||
   !keys.every(k=>actor.permissionKeys.includes(k))||
   input.emptyAssociationBaseline.length!==MISSION_TAG_REVIEW_IDS.length||
   !MISSION_TAG_REVIEW_IDS.every(id=>input.emptyAssociationBaseline.includes(id)))return null;
 return Object.freeze({environment:"staging",enabled:true,actorId:actor.userId,
   emptyAssociationBaseline:Object.freeze([...MISSION_TAG_REVIEW_IDS]),allowArchivedDetach:input.allowArchivedDetach===true});
}
/** Trusted server config only. A missing or non-exact baseline disables
 * review. Verify persisted associations are empty for the exact QA fixtures
 * immediately before enabling the Staging review config.
 */
export function missionTagNativeAdmissionFromConfig(input:Omit<AdmissionInput,"emptyAssociationBaseline"|"allowArchivedDetach">&{
 emptyBaseline:unknown; archivedDetachFlag?:unknown
}):MissionTagNativeAdmission|null{
 if(input.flag!=="1"||typeof input.emptyBaseline!=="string")return null;
 let value:unknown;try{value=JSON.parse(input.emptyBaseline)}catch{return null}
 if(!Array.isArray(value)||value.some(x=>typeof x!=="string"))return null;
 return missionTagNativeAdmission({...input,emptyAssociationBaseline:value,allowArchivedDetach:input.archivedDetachFlag==="1"});
}
/** Structural subset of the canonical surfaceSession("HO") contract. */
type NativeSession=Readonly<{
 origin:string;scope:Readonly<{surface:"HO"|"BO"}>;
 context:Readonly<{authorize:(permission:string)=>boolean}>;
 refresh:(signal:AbortSignal)=>Promise<{userId:string;permissionKeys:readonly string[]}>;
 transport:typeof fetch;
 dispose:()=>void;
}>;
function bad(status:number,message:string):never{throw new BoApiError(status,message,null)}
function obj(x:unknown):Record<string,unknown>{
 if(!x||typeof x!=="object"||Array.isArray(x))return bad(502,"MISSION_TAG_SOURCE_INVALID");
 return x as Record<string,unknown>;
}
export function bindMissionTagNativeReview(admission:MissionTagNativeAdmission,session:NativeSession,fetcher:typeof fetch=fetch,durable=false){
 if(session.origin!==origin||session.scope.surface!=="HO"||
   (typeof window!=="undefined"&&window.location.origin!==origin))bad(403,"MISSION_TAG_NATIVE_SESSION_DENIED");
 let disposed=false;
 async function refresh(signal:AbortSignal):Promise<ReviewScope>{
   signal.throwIfAborted();
   if(disposed)bad(403,"MISSION_TAG_SESSION_DISPOSED");
   const p=await session.refresh(signal);
   signal.throwIfAborted();
   if(disposed||p.userId!==admission.actorId||!p.permissionKeys.includes("team.bo.access")||
     !session.context.authorize("team.bo.access"))bad(403,"MISSION_TAG_ACTOR_CHANGED");
   return Object.freeze({environment:"staging",surface:"HO",actorId:p.userId,entitled:true,
     authorize:(permission:string)=>p.permissionKeys.includes(permission)&&session.context.authorize(permission)});
 }
 const registryScope:MissionRegistryScope={surface:"HO",authorize:k=>!disposed&&session.context.authorize(k)};
 // The existing surface session deliberately has no generic Founder facade transport.
 // Only the already admitted Global Tag GET family can use this same-origin client.
 const registryGet:typeof fetch=async(input,init)=>{
   if(typeof input!=="string"||!input.startsWith("/api/founder/global-tags/definitions")||
      input.startsWith("//")||init?.method!=="GET"||init.body!=null)bad(404,"MISSION_TAG_READ_ROUTE_DENIED");
   const url=new URL(input,origin);
   if(url.origin!==origin||url.username||url.password||url.hash||
      globalTagDefinitionHostDecision(url.host,url.pathname,"GET")!=="next"||
      (url.pathname!=="/api/founder/global-tags/definitions"&&url.search)||
      [...url.searchParams.keys()].some(k=>!["limit","offset"].includes(k)||url.searchParams.getAll(k).length!==1)||
      /%|\\|\/\.\.?(?:\/|$)/.test(input))bad(404,"MISSION_TAG_READ_ROUTE_DENIED");
   if(!init.signal)bad(400,"MISSION_TAG_SIGNAL_REQUIRED");
   const signal=init.signal;
   const s=await refresh(signal);
   if(!s.authorize("catalog.learning.view")||!s.authorize("global_tag.definition.view"))bad(403,"MISSION_TAG_READ_DENIED");
   const r=await fetcher(url.toString(),{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal});
   signal.throwIfAborted();
   await refresh(signal);
   return r;
 };
 async function mission(id:string,signal:AbortSignal):Promise<AuthorizedMissionRead|null>{
   if(!(MISSION_TAG_REVIEW_IDS as readonly string[]).includes(id))return bad(404,"MISSION_TAG_RECORD_NOT_ADMITTED");
   const s=await refresh(signal);
   if(!s.authorize("catalog.learning.view"))bad(403,"MISSION_TAG_READ_DENIED");
   const r=await session.transport("/api/ho/learning/missions/"+id,{method:"GET",cache:"no-store",signal});
   signal.throwIfAborted();
   if(r.status===404)return null;
   if(!r.ok)bad(r.status,"MISSION_TAG_RECORD_UNAVAILABLE");
   const x=obj(obj(await r.json()).data);
   await refresh(signal);
   if(x.id!==id||typeof x.version!=="number"||!Number.isSafeInteger(x.version)||x.version<1||
      (x.status!=="ACTIVE"&&x.status!=="INACTIVE")||typeof x.pathProgramId!=="string"||!uuid.test(x.pathProgramId))return bad(502,"MISSION_TAG_SOURCE_INVALID");
   return Object.freeze({id,version:x.version,status:x.status,pathProgramId:x.pathProgramId});
 }
 const review=createMissionTagAssociationReview(admission,{
   scope:refresh,mission,
   registry:async signal=>{await refresh(signal);return readMissionRegistry(registryScope,signal,registryGet)},
   definition:async(id,signal)=>{await refresh(signal);return readMissionRegistryDefinition(registryScope,id,signal,registryGet)},
   canDetachArchived:(id,s)=>admission.allowArchivedDetach&&uuid.test(id)&&s.authorize("learning.mission.manage"),
 });
 const durableReview={
   async read(id:string,signal:AbortSignal):Promise<AssociationReviewSnapshot>{
     const native=await mission(id,signal);
     if(!native)bad(404,"MISSION_TAG_RECORD_NOT_AVAILABLE");
     const res=await fetcher(origin+"/api/ho/learning/missions/"+id+"/tags",
       {method:"GET",credentials:"same-origin",redirect:"error",cache:"no-store",signal});
     if(!res.ok)bad(res.status,"MISSION_TAG_ASSOCIATIONS_UNAVAILABLE");
     const data=obj(obj(await res.json()).data);
     const scope=await refresh(signal);
     if(!scope.authorize("catalog.learning.view"))bad(403,"MISSION_TAG_READ_DENIED");
     if(data.version!==native.version||!Array.isArray(data.tags))bad(409,"MISSION_TAG_VERSION_CHANGED");
     const tags=data.tags.map(parseMissionRegistryTag);
     if(new Set(tags.map(tag=>tag.id)).size!==tags.length)bad(502,"MISSION_TAG_SOURCE_INVALID");
     return {mode:"DURABLE_MISSION_ASSOCIATION",recordId:id,coreVersion:native.version,
       reviewRevision:native.version,status:native.status,tags};
   },
   choices:review.choices,
   async save(captured:AssociationReviewSnapshot,ids:readonly string[],key:string,
     signal:AbortSignal,eligible:()=>boolean=()=>false):Promise<ReviewSaveResult>{
     try{
       const scope=await refresh(signal);
       if(captured.mode!=="DURABLE_MISSION_ASSOCIATION"||captured.status!=="ACTIVE"||
          !(MISSION_TAG_REVIEW_IDS as readonly string[]).includes(captured.recordId)||
          !scope.authorize("learning.mission.manage")||!eligible())
         return {status:"denied",reason:"MISSION_TAG_WRITE_DENIED"};
       const tagIds=[...ids].sort();
       const prior=captured.tags.map(tag=>tag.id).sort();
       if(JSON.stringify(prior)===JSON.stringify(tagIds))
         return {status:"saved",value:tagIds,coreVersion:captured.coreVersion,
           reviewRevision:captured.reviewRevision,replayed:false};
       const res=await fetcher(origin+"/api/ho/learning/missions/"+captured.recordId+"/tags",{
         method:"PUT",credentials:"same-origin",redirect:"error",cache:"no-store",signal,
         headers:{"content-type":"application/json","idempotency-key":key},
         body:JSON.stringify({expectedVersion:captured.coreVersion,tagIds}),
       });
       if(res.status===403||res.status===401)return {status:"denied",reason:"MISSION_TAG_WRITE_DENIED"};
       if(res.status===409)return {status:"conflict",reason:"MISSION_TAG_VERSION_CHANGED"};
       if(!res.ok)return {status:"error",reason:"MISSION_TAG_SAVE_FAILED"};
       const data=obj(obj(await res.json()).data);
       const snapshot=obj(data.snapshot);
       const record=obj(snapshot.record);
       if(record.kind!=="learning_mission"||record.id!==captured.recordId||
          snapshot.version!==captured.coreVersion+1||JSON.stringify(snapshot.tagIds)!==JSON.stringify(tagIds)||
          typeof data.replayed!=="boolean")return {status:"error",reason:"MISSION_TAG_RESULT_UNVERIFIED"};
       const fresh=await durableReview.read(captured.recordId,signal);
       if(fresh.coreVersion!==snapshot.version||JSON.stringify(fresh.tags.map(tag=>tag.id).sort())!==JSON.stringify(tagIds))
         return {status:"conflict",reason:"MISSION_TAG_VERSION_CHANGED"};
       return {status:"saved",value:tagIds,coreVersion:fresh.coreVersion,
         reviewRevision:fresh.reviewRevision,replayed:data.replayed};
     }catch(error){
       if(signal.aborted)throw error;
       if(error instanceof BoApiError&&error.status===409)return {status:"conflict",reason:"MISSION_TAG_VERSION_CHANGED"};
       return {status:"error",reason:"MISSION_TAG_RESULT_UNVERIFIED"};
     }
   },
 };
 if(durable)return Object.freeze({...durableReview,dispose:()=>{disposed=true;review.dispose();session.dispose()}});
 return Object.freeze({...review,dispose:()=>{disposed=true;review.dispose();session.dispose()}});
}
