"use client";
// PAP-2439 / PAP-759: local native Checklist CRUD presentation; no network or live ACL.
import {useLayoutEffect,useMemo,useRef,useState} from "react";
import {TddRenderer} from "@/app/components/workspace-renderer/Renderer";
import {DrawerFrame} from "@/app/components/workspace-renderer/DrawerFrame";
import {TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {PropertySections,type CreateDrawerField} from "@/app/components/workspace-renderer/Properties";
import {toLegacyModule,allowsField,type AuthorizationContext,type ModuleSchema,type MutationAdapter} from "@/lib/workspace-schema";
import {checklistSeed,saveChecklistItem,type ChecklistItem,type ChecklistMode,type ChecklistStatus,type ChecklistFixture} from "@/lib/pap2439-checklist-fixture";
import {CHECKLIST_PREVIEW,CHECKLIST_HO_VIEW,CHECKLIST_HO_MANAGE,checklistSchema,checklistRegistry,runtimeChecklistSchema,runtimeChecklistRegistry,checklistQuery,modes,projectChecklist,type ChecklistFields} from "./schema";
import {catalogPresentation,catalogWire,parseCatalogCreateRecord,prepareJournaledCatalogCreate,completeJournaledCatalogCreate,sameCatalogCreateRecord,saveVerifiedCatalog,type CatalogPorts,type CatalogInput,type CatalogCreateRecord,type CatalogCreateJournal} from "@/lib/checklist-catalog-runtime";
const initialDraft=()=>({name:"",mode:modes[0] as string});
const parseMode=(value:unknown):ChecklistMode|null=>value===modes[0]?"CHECK":value===modes[1]?"CHECK_PHOTO":null;

export function ChecklistContent({permissionKeys,initialFixture=checklistSeed,initialRecord}:{permissionKeys:readonly string[];initialFixture?:ChecklistFixture;initialRecord?:string}){
 return <ChecklistEditor permissionKeys={permissionKeys} initialCatalog={initialFixture.catalog} initialRecord={initialRecord}/>;
}
type RuntimeProps={permissionKeys:readonly string[];catalog:unknown;refreshEpoch:number;ports:CatalogPorts;operationScope:string;journal:CatalogCreateJournal;pendingCreate:unknown;initialRecord?:string};
export function RuntimeChecklistContent(props:RuntimeProps){
 if(!props.permissionKeys.includes(CHECKLIST_HO_VIEW))return <p role="alert">Không có quyền xem Checklist.</p>;
 let catalog:readonly ChecklistItem[],pending:CatalogCreateRecord|null;
 try{catalog=catalogPresentation(props.catalog);pending=parseCatalogCreateRecord(props.pendingCreate,props.operationScope);}catch{return <p role="alert">Chưa xác minh được danh mục Checklist.</p>;}
 const keys=props.permissionKeys.filter(key=>key===CHECKLIST_HO_VIEW||key===CHECKLIST_HO_MANAGE);
 return <ChecklistEditor key={JSON.stringify([props.operationScope,props.refreshEpoch,catalog,keys,pending])} permissionKeys={keys} initialCatalog={catalog} initialRecord={props.initialRecord} runtime={props.ports} recovery={{scope:props.operationScope,journal:props.journal,pending}}/>;
}
function ChecklistEditor({permissionKeys,initialCatalog,initialRecord,runtime,recovery}:{permissionKeys:readonly string[];initialCatalog:readonly ChecklistItem[];initialRecord?:string;runtime?:CatalogPorts;recovery?:{scope:string;journal:CatalogCreateJournal;pending:CatalogCreateRecord|null}}){
 const context=useMemo<AuthorizationContext>(()=>({surface:"HO",authorize:key=>permissionKeys.includes(key)}),[permissionKeys]);
 const schema=runtime?runtimeChecklistSchema:checklistSchema,registry=runtime?runtimeChecklistRegistry:checklistRegistry;
 const viewKey=runtime?CHECKLIST_HO_VIEW:CHECKLIST_PREVIEW,manageKey=runtime?CHECKLIST_HO_MANAGE:CHECKLIST_PREVIEW;
 const permitted=context.authorize(viewKey),manage=permitted&&context.authorize(manageKey);
 const [catalog,setCatalog]=useState(initialCatalog),current=useRef(initialCatalog),sequence=useRef(0);
 const [busy,setBusy]=useState(false),[blocked,setBlocked]=useState(false),[retryOnly,setRetryOnly]=useState(Boolean(recovery?.pending));
 const lifecycleSignal=useRef<AbortController|null>(null),lock=useRef(false),createRetry=useRef<CatalogCreateRecord|null>(recovery?.pending??null);
 useLayoutEffect(()=>{const controller=new AbortController();lifecycleSignal.current=controller;return()=>{controller.abort();lifecycleSignal.current=null;};},[]);
 const [query,setQuery]=useState(checklistQuery);
 const [selected,setSelected]=useState<string|null>(initialRecord??null),[full,setFull]=useState(Boolean(initialRecord));
 const [creating,setCreating]=useState(Boolean(recovery?.pending)),[draft,setDraft]=useState(()=>recovery?.pending?{name:recovery.pending.input.label,mode:recovery.pending.input.mode==="CHECK_PHOTO"?modes[1]:modes[0]}:initialDraft()),[error,setError]=useState(recovery?.pending?"Có yêu cầu tạo Item chưa xác minh. Thử lại đúng yêu cầu.":"");
 const [confirm,setConfirm]=useState(false);
 const selectedItem=catalog.find(item=>item.id===selected);
 const commit=(rows:readonly ChecklistItem[])=>{current.current=rows;setCatalog(rows);};
 const writeRuntime=async(input:CatalogInput,prior:ChecklistItem|undefined,external?:AbortSignal):Promise<ChecklistItem|null>=>{
  const life=lifecycleSignal.current?.signal;
  if(!runtime||!recovery||!life||life.aborted||external?.aborted||!manage||blocked||lock.current||(prior&&createRetry.current))return null;
  const signal=external?AbortSignal.any([life,external]):life;
  lock.current=true;setBusy(true);
  try{
   if(!sameCatalogCreateRecord(createRetry.current,parseCatalogCreateRecord(await recovery.journal.read(recovery.scope),recovery.scope)))throw Error("CHECKLIST_CREATE_JOURNAL_CHANGED");
   const record=prior?null:await prepareJournaledCatalogCreate(recovery.scope,createRetry.current,catalogWire(current.current),input,recovery.journal,()=>crypto.randomUUID());
   if(record)createRetry.current=record;
   signal.throwIfAborted();
   const operation=prior?{kind:"UPDATE" as const,itemId:prior.id,expectedVersion:prior.version}:{kind:"CREATE" as const,key:record!.key,initialItemIds:record!.initialItemIds};
   const result=await saveVerifiedCatalog(catalogWire(current.current),input,operation,runtime,signal);
   signal.throwIfAborted();
   const rows=catalogPresentation(result.catalog),saved=rows.find(row=>row.id===result.saved.itemId);
   if(!saved)throw Error("CHECKLIST_CATALOG_READBACK_CONFLICT");
   if(record)await completeJournaledCatalogCreate(record,recovery.journal);signal.throwIfAborted();commit(rows);if(!prior){createRetry.current=null;setRetryOnly(false);}setError("");
   return saved;
  }catch{
   if(!life.aborted){
    if(prior||!createRetry.current)setBlocked(true);else setRetryOnly(true);
    setError(prior?"Chưa xác minh được kết quả lưu. Tải lại dữ liệu.":"Chưa xác minh được tạo Item. Chỉ thử lại đúng nội dung vừa gửi hoặc tải lại để kiểm tra.");
   }
   return null;
  }finally{lock.current=false;if(!life.aborted)setBusy(false);}
 };
 const adapter:MutationAdapter<ChecklistFields>={update:async(id,patch,version,authorization,signal)=>{
  signal.throwIfAborted();
  if(authorization.surface!=="HO"||!authorization.authorize(viewKey)||!authorization.authorize(manageKey)||!manage||busy||blocked||retryOnly||lock.current)return {status:"denied"};
  const prior=current.current.find(row=>row.id===id);
  if(!prior||prior.status==="RETIRED")return {status:"denied"};
  if(String(prior.version)!==version)return {status:"conflict"};
  if(Object.keys(patch).some(key=>key!=="name"&&key!=="mode"))return {status:"invalid",fields:["name","mode"]};
  const label=patch.name===undefined?prior.label:patch.name;
  const mode=patch.mode===undefined?prior.mode:parseMode(patch.mode);
  if(typeof label!=="string"||!label.trim()||label.trim().length>200||!mode)return {status:"invalid",fields:["name","mode"]};
  if(runtime){
   const saved=await writeRuntime({label:label.trim(),mode,status:prior.status},prior,signal);
   return saved?{status:"saved",row:projectChecklist(saved),version:String(saved.version)}:{status:"conflict"};
  }
  const rows=saveChecklistItem(current.current,{...prior,label,mode},prior.version);
  const saved=rows.find(row=>row.id===id)!;
  commit(rows);
  return {status:"saved",row:projectChecklist(saved),version:String(saved.version)};
 }};
 const onSaved=()=>{};
 const canEdit=manage&&!busy&&!blocked&&!retryOnly;
 const tableWrites=canEdit?{adapter,versionForRow:(id:string)=>{const row=catalog.find(item=>item.id===id);return row&&row.status!=="RETIRED"?String(row.version):"";},onSaved}:undefined;
 const recordWrites=canEdit&&selectedItem&&selectedItem.status!=="RETIRED"?{adapter,version:String(selectedItem.version),onSaved,directFields:["name","mode"] as const}:undefined;
 const common={registry,schema,context};
 const close=()=>{if(busy||lock.current)return;setSelected(null);setFull(false);setConfirm(false);setError("");};
 const openCreate=()=>{if(!canEdit)return;close();setDraft(initialDraft());setCreating(true);};
 const create=async()=>{
  const mode=parseMode(draft.mode);
  if(!manage||busy||blocked||lock.current||!mode||!draft.name.trim()||draft.name.trim().length>200){setError("Nhập tên và yêu cầu thực hiện hợp lệ.");return;}
  if(runtime){const saved=await writeRuntime({label:draft.name.trim(),mode,status:"DRAFT"},undefined);if(!saved)return;setCreating(false);setSelected(saved.id);setFull(false);return;}
  let id:string;
  do{id="checklist-local-"+(++sequence.current);}while(current.current.some(item=>item.id===id));
  commit(saveChecklistItem(current.current,{id,label:draft.name,mode,status:"DRAFT"}));
  setCreating(false);setError("");setSelected(id);setFull(false);
 };
 const lifecycle=async(status:ChecklistStatus)=>{
  if(!canEdit||!selectedItem||lock.current)return;
  const row=current.current.find(item=>item.id===selectedItem.id);
  if(!row||row.version!==selectedItem.version){setError("Dữ liệu đã thay đổi.");return;}
  if(runtime){const saved=await writeRuntime({label:row.label,mode:row.mode,status},row);if(saved)setConfirm(false);return;}
  commit(saveChecklistItem(current.current,{...row,status},row.version));setConfirm(false);setError("");
 };
 const formFields=toLegacyModule(schema as unknown as ModuleSchema).fields.filter(field=>allowsField(schema,context,field.key,"display"));
 const fields:Record<string,CreateDrawerField>={
  name:{id:"checklist-create-name",value:draft.name,onChange:v=>setDraft(previous=>({...previous,name:v})),required:true,control:<input id="checklist-create-name" className="property-control pds-direct-field" data-pino-ds="bo" data-pds-appearance="underline" value={draft.name} onChange={e=>setDraft(previous=>({...previous,name:e.target.value}))} maxLength={200} disabled={busy||retryOnly||blocked} required/>},
  mode:{id:"checklist-create-mode",value:draft.mode,onChange:v=>setDraft(previous=>({...previous,mode:v})),required:true,control:<select id="checklist-create-mode" className="property-control pds-direct-field" data-pino-ds="bo" data-pds-appearance="underline" value={draft.mode} disabled={busy||retryOnly||blocked} onChange={e=>setDraft(previous=>({...previous,mode:e.target.value}))}>{modes.map(mode=><option key={mode}>{mode}</option>)}</select>},
 };
 if(!permitted)return <p role="alert">Không có quyền xem Checklist.</p>;
 return <TddPreferencePolicy.Provider value="ephemeral">
 {!runtime&&<p role="status">M1 · Dữ liệu mô phỏng, không lưu vào hệ thống.</p>}{runtime&&(blocked||retryOnly&&!manage)&&<p role="alert">{error}</p>}
 {selectedItem&&full?<TddRenderer view={{kind:"detail",props:{...common,record:projectChecklist(selectedItem),writes:recordWrites,subject:{type:"checklist_item",id:selectedItem.id},onBack:close,overviewAfter:<section className="property-section"><h3>Vòng đời</h3>
 <p>Thay đổi chỉ áp dụng cho buổi học chưa mở. Instance đã ghi nhận giữ nguyên.</p>
 {manage&&selectedItem.status==="DRAFT"&&<button disabled={!canEdit} type="button" className="primary-btn" onClick={()=>lifecycle("PUBLISHED")}>Xuất bản</button>}
 {manage&&selectedItem.status!=="RETIRED"&&<button disabled={!canEdit} type="button" className="secondary-btn" onClick={()=>setConfirm(true)}>Ngừng sử dụng</button>}
 {confirm&&<div role="alertdialog" aria-label="Xác nhận ngừng sử dụng"><p>Ngừng sử dụng {selectedItem.label} cho các buổi chưa mở?</p><button type="button" className="secondary-btn" onClick={()=>setConfirm(false)}>Hủy</button><button type="button" className="primary-btn" disabled={!canEdit} onClick={()=>void lifecycle("RETIRED")}>Xác nhận</button></div>}
 {error&&<p role="alert">{error}</p>}</section>}}}/>:
 <TddRenderer view={{kind:"table",headerActions:manage?<button type="button" className="primary-btn" disabled={!canEdit} onClick={openCreate}>＋ Tạo Checklist Item</button>:undefined,props:{...common,query,rows:catalog.map(projectChecklist),total:catalog.length,status:"ready",writes:tableWrites,onQueryChange:setQuery,onOpen:row=>{setSelected(row.id);setFull(false);}}}}/>}
 {selectedItem&&!full&&!creating&&<TddRenderer view={{kind:"drawer",props:{...common,record:projectChecklist(selectedItem),writes:recordWrites,onClose:close,onDetail:()=>setFull(true)}}}/>}
 {creating&&manage&&<DrawerFrame title="Tạo Checklist Item" path="Checklist" onClose={()=>{if(busy||retryOnly)return;setCreating(false);setError("");}} footer={<><button type="button" className="secondary-btn" disabled={busy||retryOnly} onClick={()=>{setCreating(false);setError("");}}>Hủy</button><button type="button" className="primary-btn" disabled={!manage||busy||blocked} onClick={()=>void create()}>{retryOnly?"Thử lại đúng yêu cầu":"＋ Tạo Checklist Item"}</button></>}>
 <PropertySections variant="drawer" fields={formFields} record={{id:"",name:draft.name}} sections={[{id:"identity",label:"Thông tin chung",fields:["name","mode"]}]} createFields={fields}/>
 <p>Item mới ở trạng thái Nháp. Xuất bản để có thể gán vào Running Class.</p>
 {error&&<p role="alert">{error}</p>}</DrawerFrame>}
 </TddPreferencePolicy.Provider>;
}
