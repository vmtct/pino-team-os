"use client";
import {useEffect,useRef,useState} from "react";
import type {BoField,BoValue} from "@/lib/bo-registration";
import {PropertySections,type OverviewProperties} from "@/app/components/workspace-renderer/Properties";
import {BoTypedEditor} from "@/app/bo/components/registration/BoTypedEditor";
import {loadGlobalTerm,termRequest,clientTerm} from "@/lib/ho-global-terms-client";
import {parseTermCommand,type GlobalTermDetail} from "@/lib/ho-global-terms-contract";

/** PAP-1317 / PAP-1088: name only; code, dates, ownership and weeks remain read-only. */
export function HoGlobalTermNameEdit({properties,fetcher,canManage,onSaved}:{properties:OverviewProperties;fetcher:typeof fetch;canManage:boolean;onSaved:()=>void}){
 const id=properties.record.id;
 const [data,setData]=useState<GlobalTermDetail|null>(null),[selection,setSelection]=useState<{field:BoField;anchor:HTMLElement}|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[retry,setRetry]=useState(0),[width,setWidth]=useState(160);
 const active=useRef<AbortController|null>(null);
 const saving=useRef(false);
 useEffect(()=>{
  const ctl=new AbortController();setData(null);setSelection(null);setError("");
  if(canManage)void loadGlobalTerm(id,fetcher,ctl.signal).then(d=>{if(!ctl.signal.aborted)setData(d);}).catch(e=>{if(!ctl.signal.aborted)setError(e instanceof Error?e.message:"Không thể xác minh học kỳ từ Core.");});
  return()=>{ctl.abort();active.current?.abort();};
 },[id,fetcher,canManage,retry]);
 async function save(value:BoValue){
  if(!selection||!data||!canManage||busy||saving.current)return;
  if(typeof value!=="string"){setError("Tên học kỳ không hợp lệ.");return;}
  const name=value.trim();if(name===data.name){setSelection(null);setError("");return;}
  const command={displayName:name,expectedUpdatedAt:data.updatedAt};
  if(!parseTermCommand(command,"update")){setError("Tên học kỳ không hợp lệ.");return;}
  const ctl=new AbortController();active.current=ctl;saving.current=true;setBusy(true);setError("");
  try{
   const raw=await termRequest("/"+id+"/update",{method:"POST",headers:{"content-type":"application/json","idempotency-key":crypto.randomUUID()},body:JSON.stringify(command),signal:ctl.signal},fetcher);
   const saved=clientTerm(raw,true) as GlobalTermDetail;
   if(saved.id!==id||saved.name!==name||saved.updatedAt===data.updatedAt||saved.code!==data.code||saved.startDate!==data.startDate||saved.endDate!==data.endDate)throw Error("Core chưa xác nhận chỉnh sửa.");
   if(!ctl.signal.aborted){setData(saved);setSelection(null);onSaved();}
  }catch(e){if(!ctl.signal.aborted){setSelection(null);setData(null);setError(e instanceof Error?e.message:"Chưa xác minh được kết quả. Tải lại từ Core trước khi thử lại.");}}
  finally{saving.current=false;active.current=null;if(!ctl.signal.aborted)setBusy(false);}
 }
 return <>
  <PropertySections variant="detail" fields={properties.fields} record={properties.record} sections={properties.sections} labelWidth={width} onLabelWidthChange={setWidth}
   canEdit={field=>field.key==="name"&&canManage&&!!data&&!busy} onEdit={(field,anchor)=>{setError("");setSelection({field,anchor});}}/>
  {busy?<p role="status">Đang lưu và xác minh Core…</p>:null}
  {error?<p role="alert">{error} {!data?<button type="button" className="secondary-btn" disabled={busy} onClick={()=>setRetry(n=>n+1)}>Tải lại từ Core</button>:null}</p>:null}
  {selection&&data&&canManage&&!busy?<BoTypedEditor field={{...selection.field,readonly:false}} value={data.name} anchor={selection.anchor} onClose={()=>{if(!busy)setSelection(null);}} onSave={v=>{void save(v);}} closeOnSave={false}/>:null}
 </>;
}
