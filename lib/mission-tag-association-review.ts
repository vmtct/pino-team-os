/** PAP-2822 — M1B only: ephemeral association experience for explicitly admitted
 * synthetic QA Missions. The existing Core association kernel is NOT invoked here.
 * No transport writer, persistence, definition seeding or runtime authorization grant.
 */
import { BoApiError } from "./bo-api-error";
import type { MissionRegistryTag } from "./mission-global-tag-registry";

const qaPath = "01a03c6e-cc58-78f3-aa4f-3e9b3ac2afe2";
export const MISSION_TAG_REVIEW_IDS = Object.freeze([
  "01a27008-94ea-760b-a781-02caee54fc9c",
  "01a27aae-c88f-7570-8b48-be465bddadce",
] as const);
const allowed = new Set<string>(MISSION_TAG_REVIEW_IDS);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export type ReviewScope = Readonly<{
  environment: string; surface: string; actorId: string;
  entitled: boolean; authorize: (key: string) => boolean;
}>;
export type AuthorizedMissionRead = Readonly<{
  id: string; version: number; status: "ACTIVE" | "INACTIVE"; pathProgramId: string;
}>;
export type AssociationReviewSnapshot = Readonly<{
  mode: "M1B_EPHEMERAL_ASSOCIATION" | "DURABLE_MISSION_ASSOCIATION";
  recordId: string; coreVersion: number; reviewRevision: number;
  status: "ACTIVE" | "INACTIVE"; tags: readonly MissionRegistryTag[];
}>;
type Admission = Readonly<{
  environment: "staging"; enabled: true; actorId: string;
  /** Only after independent verification that the admitted QA records have no persisted links. */
  emptyAssociationBaseline: readonly string[];
}>;
type Dependencies = Readonly<{
  scope: (signal: AbortSignal) => Promise<ReviewScope>;
  mission: (id: string, signal: AbortSignal) => Promise<AuthorizedMissionRead | null>;
  registry: (signal: AbortSignal) => Promise<readonly MissionRegistryTag[]>;
  definition: (id: string, signal: AbortSignal) => Promise<MissionRegistryTag>;
  canDetachArchived: (id: string, scope: ReviewScope) => boolean;
}>;
type Stored = Readonly<{coreVersion:number; reviewRevision:number; ids:readonly string[]}>;
export type ReviewSaveResult = Readonly<
  {status:"saved"; value:readonly string[]; coreVersion:number; reviewRevision:number; replayed:boolean} |
  {status:"denied"|"conflict"|"error"; reason:string}
>;
type Saved = Extract<ReviewSaveResult,{status:"saved"}>;
const fail = (status:number, message:string):never => { throw new BoApiError(status,message,null); };
const validVersion=(v:number)=>Number.isSafeInteger(v)&&v>=1;
const sameSet=(a:readonly string[],b:readonly string[])=>a.length===b.length&&a.every(x=>b.includes(x));
const sorted=(a:readonly string[])=>[...a].sort();
export function createMissionTagAssociationReview(admission:Admission,deps:Dependencies) {
  if(admission.environment!=="staging"||admission.enabled!==true||!uuid.test(admission.actorId)||
    admission.emptyAssociationBaseline.length!==MISSION_TAG_REVIEW_IDS.length||
    !sameSet(admission.emptyAssociationBaseline,MISSION_TAG_REVIEW_IDS)||
    new Set(admission.emptyAssociationBaseline).size!==MISSION_TAG_REVIEW_IDS.length)
    fail(403,"REVIEW_ADMISSION_DENIED");
  const overlays=new Map<string,Stored>(), receipts=new Map<string,Readonly<{fingerprint:string;result:Saved}>>();
  let disposed=false;
  async function authorize(signal:AbortSignal,write=false) {
    signal.throwIfAborted();
    if(disposed)fail(403,"REVIEW_DISPOSED");
    const s=await deps.scope(signal);
    signal.throwIfAborted();
    if(disposed||s.environment!=="staging"||s.surface!=="HO"||s.entitled!==true||s.actorId!==admission.actorId||
       !s.authorize("catalog.learning.view")||!s.authorize("global_tag.definition.view")||
       (write&&!s.authorize("learning.mission.manage")))fail(403,"REVIEW_SCOPE_DENIED");
    return s;
  }
  async function mission(id:string,signal:AbortSignal,write=false) {
    if(!allowed.has(id))return fail(404,"REVIEW_RECORD_NOT_ADMITTED");
    await authorize(signal,write);
    const m=await deps.mission(id,signal);
    await authorize(signal,write);
    if(!m||m.id!==id||!validVersion(m.version)||m.pathProgramId!==qaPath||
       (m.status!=="ACTIVE"&&m.status!=="INACTIVE"))return fail(404,"REVIEW_RECORD_NOT_ADMITTED");
    if(write&&m.status!=="ACTIVE")return fail(403,"REVIEW_RECORD_INACTIVE");
    return m;
  }
  function state(m:AuthorizedMissionRead):Stored {
    const current=overlays.get(m.id);
    if(current&&current.coreVersion!==m.version)fail(409,"REVIEW_CORE_VERSION_CHANGED");
    return current??Object.freeze({coreVersion:m.version,reviewRevision:0,ids:Object.freeze([] as string[])});
  }
  async function choices(signal:AbortSignal) {
    await authorize(signal);
    const tags=await deps.registry(signal);
    await authorize(signal);
    if(tags.some(t=>!uuid.test(t.id)||t.status!=="ACTIVE")||
       new Set(tags.map(t=>t.id)).size!==tags.length||
       new Set(tags.map(t=>t.key)).size!==tags.length)fail(502,"REVIEW_REGISTRY_INVALID");
    return Object.freeze([...tags]);
  }
  async function selected(ids:readonly string[],active:readonly MissionRegistryTag[],signal:AbortSignal){
    const result:MissionRegistryTag[]=[];
    for(const id of ids){
      const t=active.find(x=>x.id===id)??await deps.definition(id,signal);
      if(t.id!==id||(!active.some(x=>x.id===id)&&t.status!=="ARCHIVED"))fail(409,"REVIEW_REGISTRY_CHANGED");
      result.push(t);
    }
    return Object.freeze(result);
  }
  async function read(id:string,signal:AbortSignal):Promise<AssociationReviewSnapshot>{
    const m=await mission(id,signal),current=state(m),active=await choices(signal);
    const tags=await selected(current.ids,active,signal);
    const latest=await mission(id,signal);
    if(latest.version!==m.version||latest.status!==m.status||state(latest).reviewRevision!==current.reviewRevision)
      fail(409,"REVIEW_SNAPSHOT_CHANGED");
    return Object.freeze({mode:"M1B_EPHEMERAL_ASSOCIATION",recordId:id,coreVersion:m.version,reviewRevision:current.reviewRevision,status:m.status,tags});
  }
  async function save(captured:AssociationReviewSnapshot,ids:readonly string[],requestKey:string,signal:AbortSignal,eligible:()=>boolean=()=>true):Promise<ReviewSaveResult>{
    const denied=(reason:string):ReviewSaveResult=>({status:"denied",reason});
    const conflict=(reason:string):ReviewSaveResult=>({status:"conflict",reason});
    const error=(reason:string):ReviewSaveResult=>({status:"error",reason});
    if(captured.mode!=="M1B_EPHEMERAL_ASSOCIATION"||!uuid.test(requestKey)||!validVersion(captured.coreVersion)||
      !Number.isSafeInteger(captured.reviewRevision)||captured.reviewRevision<0||
      !Array.isArray(ids)||ids.some(x=>typeof x!=="string"||!uuid.test(x))||new Set(ids).size!==ids.length)
      return error("REVIEW_COMMAND_INVALID");
    try{
      if(!eligible())return denied("REVIEW_ACTION_SCOPE_CHANGED");
      const m=await mission(captured.recordId,signal,true);
      if(!eligible())return denied("REVIEW_ACTION_SCOPE_CHANGED");
      if(m.version!==captured.coreVersion)return conflict("REVIEW_CORE_VERSION_CHANGED");
      const fingerprint=JSON.stringify([m.id,captured.coreVersion,captured.reviewRevision,sorted(ids)]);
      const receiptKey=admission.actorId+":"+requestKey;
      const prior=receipts.get(receiptKey);
      if(prior)return prior.fingerprint===fingerprint?Object.freeze({...prior.result,replayed:true}):conflict("REVIEW_REPLAY_PAYLOAD_MISMATCH");
      const before=state(m);
      if(before.reviewRevision!==captured.reviewRevision||!sameSet(before.ids,captured.tags.map(t=>t.id)))return conflict("REVIEW_STALE_EDITOR");
      const active=await choices(signal),existing=await selected(before.ids,active,signal);
      const scope=await authorize(signal,true);
      if(ids.some(id=>!before.ids.includes(id)&&!active.some(t=>t.id===id)))return error("REVIEW_NEW_TAG_NOT_ACTIVE");
      if(existing.some(t=>t.status==="ARCHIVED"&&!ids.includes(t.id)&&!deps.canDetachArchived(t.id,scope)))return denied("REVIEW_ARCHIVED_DETACH_DENIED");
      const keys=ids.map(id=>(active.find(t=>t.id===id)??existing.find(t=>t.id===id))?.key);
      if(keys.includes("fixed")&&keys.includes("elective"))return error("REVIEW_AC_FIXED_ELECTIVE_CONFLICT");
      const latest=await mission(m.id,signal,true);
      if(latest.version!==m.version)return conflict("REVIEW_CORE_VERSION_CHANGED");
      const finalScope=await authorize(signal,true);
      if(existing.some(t=>t.status==="ARCHIVED"&&!ids.includes(t.id)&&!deps.canDetachArchived(t.id,finalScope)))return denied("REVIEW_ARCHIVED_DETACH_DENIED");
      signal.throwIfAborted();
      if(!eligible())return denied("REVIEW_ACTION_SCOPE_CHANGED");
      // No await between final state comparison and in-memory receipt commit.
      const replay=receipts.get(receiptKey);
      if(replay)return replay.fingerprint===fingerprint?Object.freeze({...replay.result,replayed:true}):conflict("REVIEW_REPLAY_PAYLOAD_MISMATCH");
      const current=state(latest);
      if(current.reviewRevision!==before.reviewRevision)return conflict("REVIEW_STALE_EDITOR");
      const value=Object.freeze(sorted(ids));
      const next=Object.freeze({coreVersion:m.version,reviewRevision:before.reviewRevision+1,ids:value});
      const result:Saved=Object.freeze({status:"saved",value,coreVersion:next.coreVersion,reviewRevision:next.reviewRevision,replayed:false});
      overlays.set(m.id,next);receipts.set(receiptKey,Object.freeze({fingerprint,result}));return result;
    }catch(e){
      if(signal.aborted)throw e;
      if(e instanceof BoApiError){if(e.status===401||e.status===403||e.status===404)return denied(e.message);if(e.status===409)return conflict(e.message);}
      return error("REVIEW_READ_UNAVAILABLE");
    }
  }
  return Object.freeze({read,choices,save,dispose:()=>{disposed=true;overlays.clear();receipts.clear()}});
}
