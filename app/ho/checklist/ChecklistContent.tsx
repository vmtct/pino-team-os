"use client";
// PAP-2439 / PAP-759: local native Checklist CRUD presentation; no network or live ACL.
import {useMemo,useRef,useState} from "react";
import {TddRenderer} from "@/app/components/workspace-renderer/Renderer";
import {DrawerFrame} from "@/app/components/workspace-renderer/DrawerFrame";
import {TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {PropertySections,type CreateDrawerField} from "@/app/components/workspace-renderer/Properties";
import {toLegacyModule,allowsField,type AuthorizationContext,type ModuleSchema,type MutationAdapter} from "@/lib/workspace-schema";
import {checklistSeed,saveChecklistItem,type ChecklistItem,type ChecklistMode,type ChecklistStatus,type ChecklistFixture} from "@/lib/pap2439-checklist-fixture";
import {CHECKLIST_PREVIEW,checklistSchema,checklistRegistry,checklistQuery,modes,projectChecklist,type ChecklistFields} from "./schema";
const initialDraft=()=>({name:"",mode:modes[0] as string});
const parseMode=(value:unknown):ChecklistMode|null=>value===modes[0]?"CHECK":value===modes[1]?"CHECK_PHOTO":null;

export function ChecklistContent({permissionKeys,initialFixture=checklistSeed,initialRecord}:{permissionKeys:readonly string[];initialFixture?:ChecklistFixture;initialRecord?:string}){
 const context=useMemo<AuthorizationContext>(()=>({surface:"HO",authorize:key=>permissionKeys.includes(key)}),[permissionKeys]);
 const [fixture,setFixture]=useState(initialFixture);
 const current=useRef(initialFixture),sequence=useRef(0);
 const [query,setQuery]=useState(checklistQuery);
 const [selected,setSelected]=useState<string|null>(initialRecord??null),[full,setFull]=useState(Boolean(initialRecord));
 const [creating,setCreating]=useState(false),[draft,setDraft]=useState(initialDraft),[error,setError]=useState("");
 const [confirm,setConfirm]=useState(false);
 const selectedItem=fixture.catalog.find(item=>item.id===selected);
 const commit=(catalog:readonly ChecklistItem[])=>{const next={...current.current,catalog};current.current=next;setFixture(next);};
 const adapter:MutationAdapter<ChecklistFields>={update:async(id,patch,version,authorization,signal)=>{
  signal.throwIfAborted();
  if(authorization.surface!=="HO"||!authorization.authorize(CHECKLIST_PREVIEW))return {status:"denied"};
  const prior=current.current.catalog.find(row=>row.id===id);
  if(!prior||prior.status==="RETIRED")return {status:"denied"};
  if(String(prior.version)!==version)return {status:"conflict"};
  if(Object.keys(patch).some(key=>key!=="name"&&key!=="mode"))return {status:"invalid",fields:["name","mode"]};
  const label=patch.name===undefined?prior.label:patch.name;
  const mode=patch.mode===undefined?prior.mode:parseMode(patch.mode);
  if(typeof label!=="string"||!label.trim()||label.trim().length>200||!mode)return {status:"invalid",fields:["name","mode"]};
  const catalog=saveChecklistItem(current.current.catalog,{...prior,label,mode},prior.version);
  const saved=catalog.find(row=>row.id===id)!;
  commit(catalog);
  return {status:"saved",row:projectChecklist(saved),version:String(saved.version)};
 }};
 const onSaved=()=>{};
 const permitted=context.authorize(CHECKLIST_PREVIEW);
 const tableWrites=permitted?{adapter,versionForRow:(id:string)=>{const row=fixture.catalog.find(item=>item.id===id);return row&&row.status!=="RETIRED"?String(row.version):"";},onSaved}:undefined;
 const recordWrites=permitted&&selectedItem&&selectedItem.status!=="RETIRED"?{adapter,version:String(selectedItem.version),onSaved,directFields:["name","mode"] as const}:undefined;
 const common={registry:checklistRegistry,schema:checklistSchema,context};
 const close=()=>{setSelected(null);setFull(false);setConfirm(false);setError("");};
 const openCreate=()=>{close();setDraft(initialDraft());setCreating(true);};
 const create=()=>{
  const mode=parseMode(draft.mode);
  if(!permitted||!mode||!draft.name.trim()||draft.name.trim().length>200){setError("Nhập tên và yêu cầu thực hiện hợp lệ.");return;}
  let id:string;
  do{id="checklist-local-"+(++sequence.current);}while(current.current.catalog.some(item=>item.id===id));
  commit(saveChecklistItem(current.current.catalog,{id,label:draft.name,mode,status:"DRAFT"}));
  setCreating(false);setError("");setSelected(id);setFull(false);
 };
 const lifecycle=(status:ChecklistStatus)=>{
  if(!permitted||!selectedItem)return;
  const row=current.current.catalog.find(item=>item.id===selectedItem.id);
  if(!row||row.version!==selectedItem.version){setError("Dữ liệu đã thay đổi.");return;}
  commit(saveChecklistItem(current.current.catalog,{...row,status},row.version));setConfirm(false);setError("");
 };
 const formFields=toLegacyModule(checklistSchema as unknown as ModuleSchema).fields.filter(field=>allowsField(checklistSchema,context,field.key,"display"));
 const fields:Record<string,CreateDrawerField>={
  name:{id:"checklist-create-name",value:draft.name,onChange:v=>setDraft(previous=>({...previous,name:v})),required:true,control:<input id="checklist-create-name" className="property-control pds-direct-field" data-pino-ds="bo" data-pds-appearance="underline" value={draft.name} onChange={e=>setDraft(previous=>({...previous,name:e.target.value}))} maxLength={200} required/>},
  mode:{id:"checklist-create-mode",value:draft.mode,onChange:v=>setDraft(previous=>({...previous,mode:v})),required:true,control:<select id="checklist-create-mode" className="property-control pds-direct-field" data-pino-ds="bo" data-pds-appearance="underline" value={draft.mode} onChange={e=>setDraft(previous=>({...previous,mode:e.target.value}))}>{modes.map(mode=><option key={mode}>{mode}</option>)}</select>},
 };
 if(!permitted)return <p role="alert">Không có quyền xem Checklist.</p>;
 return <TddPreferencePolicy.Provider value="ephemeral">
 <p role="status">M1 · Dữ liệu mô phỏng, không lưu vào hệ thống.</p>
 {selectedItem&&full?<TddRenderer view={{kind:"detail",props:{...common,record:projectChecklist(selectedItem),writes:recordWrites,subject:{type:"checklist_item",id:selectedItem.id},onBack:close,overviewAfter:<section className="property-section"><h3>Vòng đời</h3>
 <p>Thay đổi chỉ áp dụng cho buổi học chưa mở. Instance đã ghi nhận giữ nguyên.</p>
 {selectedItem.status==="DRAFT"&&<button type="button" className="primary-btn" onClick={()=>lifecycle("PUBLISHED")}>Xuất bản</button>}
 {selectedItem.status!=="RETIRED"&&<button type="button" className="secondary-btn" onClick={()=>setConfirm(true)}>Ngừng sử dụng</button>}
 {confirm&&<div role="alertdialog" aria-label="Xác nhận ngừng sử dụng"><p>Ngừng sử dụng {selectedItem.label} cho các buổi chưa mở?</p><button type="button" className="secondary-btn" onClick={()=>setConfirm(false)}>Hủy</button><button type="button" className="primary-btn" onClick={()=>lifecycle("RETIRED")}>Xác nhận</button></div>}
 {error&&<p role="alert">{error}</p>}</section>}}}/>:
 <TddRenderer view={{kind:"table",headerActions:<button type="button" className="primary-btn" onClick={openCreate}>＋ Tạo Checklist Item</button>,props:{...common,query,rows:fixture.catalog.map(projectChecklist),total:fixture.catalog.length,status:"ready",writes:tableWrites,onQueryChange:setQuery,onOpen:row=>{setSelected(row.id);setFull(false);}}}}/>}
 {selectedItem&&!full&&!creating&&<TddRenderer view={{kind:"drawer",props:{...common,record:projectChecklist(selectedItem),writes:recordWrites,onClose:close,onDetail:()=>setFull(true)}}}/>}
 {creating&&<DrawerFrame title="Tạo Checklist Item" path="Checklist" onClose={()=>{setCreating(false);setError("");}} footer={<><button type="button" className="secondary-btn" onClick={()=>{setCreating(false);setError("");}}>Hủy</button><button type="button" className="primary-btn" onClick={create}>＋ Tạo Checklist Item</button></>}>
 <PropertySections variant="drawer" fields={formFields} record={{id:"",name:draft.name}} sections={[{id:"identity",label:"Thông tin chung",fields:["name","mode"]}]} createFields={fields}/>
 <p>Item mới ở trạng thái Nháp. Xuất bản để có thể gán vào Running Class.</p>
 {error&&<p role="alert">{error}</p>}</DrawerFrame>}
 </TddPreferencePolicy.Provider>;
}
