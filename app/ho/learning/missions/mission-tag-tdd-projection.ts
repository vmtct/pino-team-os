/** PAP-2822: isolated M1B composition over the canonical Mission TDD.
 * Only the missing association projection is simulated. The catalogue/provider,
 * record identity, history, version and authorization remain native.
 * No page admission, flag mutation, API writer or persistent association.
 */
import type { FieldSchema, ModuleRow, TableQuery } from "@/lib/workspace-schema";
import type { SurfaceDefinition, SurfaceProvider, ProviderRecord, AuthenticatedSurfaceAdapter } from "@/lib/workspace-adapters";
import type { BoRecord } from "@/lib/bo-registration";
import { missionFields, missionIntegratedDefinition, missionCategoryQuery } from "./schema";
import { MISSION_TAG_REVIEW_IDS, type AssociationReviewSnapshot } from "@/lib/mission-tag-association-review";
import type { MissionRegistryTag } from "@/lib/mission-global-tag-registry";
import { BoApiError } from "@/lib/bo-api-error";

const baseKeys = ["name","code","category"] as const;
type BaseFields=typeof missionFields;
const tagField={key:"tagIds",label:"Nhãn",type:"multirelation",icon:"◇",width:280,
 permission:"global_tag.definition.view",readOnly:true,
 capabilities:{display:true,search:false,filter:false,sort:false,group:false,inlineEdit:false}} as const satisfies FieldSchema;
export type MissionTagFields=readonly [...BaseFields,typeof tagField];
const ids=new Set<string>(MISSION_TAG_REVIEW_IDS);
export const isMissionTagReviewRecord=(id:string)=>ids.has(id);
const orderedKeys=["name","code","tagIds",...missionCategoryQuery.order.filter(k=>k!=="name"&&k!=="code")] as const;
export const missionTagQuery:TableQuery<MissionTagFields>={...missionCategoryQuery,order:orderedKeys,visible:orderedKeys};
export const missionTagDefinition:SurfaceDefinition<MissionTagFields>={
 ...missionIntegratedDefinition,
 fields:[...missionIntegratedDefinition.fields,tagField] as unknown as MissionTagFields,
 table:{...missionIntegratedDefinition.table,columns:orderedKeys.map(field=>({field,visible:true})),
   views:{...missionIntegratedDefinition.table.views,builtIn:[]}},
 drawer:{...missionIntegratedDefinition.drawer,sections:missionIntegratedDefinition.drawer.sections.map(s=>({...s,fields:["tagIds",...s.fields]}))},
 detail:{...missionIntegratedDefinition.detail,overview:{sections:missionIntegratedDefinition.detail.overview.sections.map(s=>({...s,fields:["tagIds",...s.fields]}))}}
};
export type TagReviewReader={read:(id:string,signal:AbortSignal)=>Promise<AssociationReviewSnapshot>};
const tagIds=(snapshot:AssociationReviewSnapshot)=>snapshot.tags.map(t=>t.id);
const equalSet=(a:readonly string[],b:readonly string[])=>a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x));
const permission="global_tag.definition.view";
const allowed=(authorize:(key:string)=>boolean)=>authorize("catalog.learning.view")&&authorize(permission);
export function toMissionBaseQuery(q:TableQuery<MissionTagFields>):TableQuery<BaseFields>{
 if(q.filters.rules.some(r=>r.field==="tagIds")||q.sort?.field==="tagIds"||q.group?.field==="tagIds")throw new BoApiError(400,"Nhãn chỉ lọc qua bộ lọc nhãn đã xác minh.",null);
 return {...q,order:q.order.filter(k=>k!=="tagIds"),visible:q.visible.filter(k=>k!=="tagIds")} as TableQuery<BaseFields>;
}
/** Unknown association is null, never an inferred empty set. */
export function projectMissionTagRow(row:ModuleRow<BaseFields>,version:string|undefined,snapshot:AssociationReviewSnapshot|null):ModuleRow<MissionTagFields>{
 const matched=snapshot?.recordId===row.id&&String(snapshot.coreVersion)===version&&snapshot.status===row.status&&isMissionTagReviewRecord(row.id);
 return Object.freeze({...row,tagIds:matched?Object.freeze(tagIds(snapshot!)):null});
}
export function missionTagLabel(tags:readonly MissionRegistryTag[]|null){
 return tags===null?"Nhãn chưa có dữ liệu":tags.length?tags.map(t=>t.label+(t.status==="ARCHIVED"?" · Lưu trữ":"")).join(", "):"Chưa gắn nhãn";
}
export function filterMissionTagRows(rows:readonly ModuleRow<MissionTagFields>[],selected:readonly string[]){
 if(!selected.length)return rows;
 if(new Set(selected).size!==selected.length)throw new BoApiError(400,"Bộ lọc nhãn không hợp lệ.",null);
 return rows.filter(row=>isMissionTagReviewRecord(row.id)&&Array.isArray(row.tagIds)&&selected.every(id=>row.tagIds!.includes(id)));
}
/** The canonical provider returns its full authorized catalogue (local-ui pagination).
 * Never filter an incomplete page or read association state for a non-admitted record.
 */
export function createMissionTagProvider(base:SurfaceProvider<BaseFields>,review:TagReviewReader,authorize:(key:string)=>boolean){
 if(base.pagination!=="local-ui"||base.mutation)throw new BoApiError(403,"Mission review requires canonical read-only catalogue.",null);
 const snapshots=new Map<string,AssociationReviewSnapshot>();
 function forget(id:string){snapshots.delete(id)}
 async function enrich(record:ProviderRecord<BaseFields>,signal:AbortSignal):Promise<ProviderRecord<MissionTagFields>>{
  const {row,version}=record;
  let snapshot:AssociationReviewSnapshot|null=null;
  if(isMissionTagReviewRecord(row.id)&&allowed(authorize)){
   try{
    const value=await review.read(row.id,signal);
    signal.throwIfAborted();
    if(allowed(authorize)&&value.recordId===row.id&&String(value.coreVersion)===version&&value.status===row.status){
      const previous=snapshots.get(row.id);
      if(!previous||previous.coreVersion!==value.coreVersion||previous.reviewRevision<=value.reviewRevision){
       snapshots.set(row.id,value);snapshot=value;
      }
    }
   }catch(e){if(signal.aborted)throw e;}
  }
  if(!snapshot&&!signal.aborted)forget(row.id);
  signal.throwIfAborted();
  return Object.freeze({...record,row:projectMissionTagRow(row,version,snapshot)});
 }
 const provider:SurfaceProvider<MissionTagFields>={
  pagination:"local-ui",
  async list(query,scope,fetcher,signal){
   const result=await base.list(toMissionBaseQuery(query),scope,fetcher,signal);
   if(result.records.length!==result.total)throw new BoApiError(502,"Catalogue review không đầy đủ.",null);
   const records:ProviderRecord<MissionTagFields>[]=[];
   for(const r of result.records){signal.throwIfAborted();records.push(await enrich(r,signal))}
   signal.throwIfAborted();
   return {records,total:records.length};
  },
  async detail(id,scope,fetcher,signal){
   const r=await base.detail(id,scope,fetcher,signal);
   if(!r){forget(id);return null;}
   if(r.row.id!==id)throw new BoApiError(502,"Mission identity mismatch.",null);
   return enrich(r,signal);
  },
  history:base.history
 };
 function snapshotFor(record:BoRecord):AssociationReviewSnapshot|null{
  if(!isMissionTagReviewRecord(record.id)||!allowed(authorize)||!Array.isArray(record.tagIds))return null;
  const s=snapshots.get(record.id);
  if(!s||s.status!==record.status||!equalSet(record.tagIds,tagIds(s)))return null;
  return s;
 }
 return Object.freeze({provider,snapshotFor,forget,clear:()=>snapshots.clear()});
}
/** The SurfaceWorkspace table paginates after this read. Do not filter the detail,
 * history or canonical provider's unfiltered total elsewhere.
 */
export function filterMissionTagAdapter(adapter:AuthenticatedSurfaceAdapter<MissionTagFields>,selected:readonly string[]):AuthenticatedSurfaceAdapter<MissionTagFields>{
 if(!selected.length)return adapter;
 const ids=Object.freeze([...selected]);
 return {...adapter,async list(q,signal){
  if(!allowed(adapter.context.authorize))throw new BoApiError(403,"Không có quyền lọc nhãn.",null);
  const result=await adapter.list(q,signal);
  signal.throwIfAborted();
  if(!allowed(adapter.context.authorize)||result.rows.length!==result.total)throw new BoApiError(403,"Không thể xác minh bộ lọc nhãn.",null);
  const rows=filterMissionTagRows(result.rows,ids);
  return {rows,total:rows.length,versions:Object.freeze(Object.fromEntries(rows.filter(r=>result.versions[r.id]!==undefined).map(r=>[r.id,result.versions[r.id]!])) )};
 }};
}
