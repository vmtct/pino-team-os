"use client";
import { lazy, Suspense, useEffect, useState, type KeyboardEvent } from "react";
import {useParentM1} from "@/app/bo/parents/parent-m1-context";
import {PARENT_MOCK_CENTER} from "@/app/bo/parents/parent-m1-fixture";
import {useParentLiveScope} from "@/app/bo/parents/parent-live-context";
import {loadNativeParentLiveGrants,nativeParentUuid} from "@/app/bo/parents/parent-native-data";
import {parseParentContactDisplay,type ParentContactDisplay} from "@/app/bo/parents/parent-contact-display";
import { PropertySections } from "@/app/components/workspace-renderer/Properties";
import { ParentCenterMultiSelect } from "@/app/bo/parents/ParentCenterMultiSelect";
import { BoTypedEditor } from "./BoTypedEditor";
import type { BoDataGridColumn } from "../data-grid/BoDataGrid";
const BoDataGrid = lazy(async () => ({ default: (await import("../data-grid/BoDataGrid")).BoDataGrid })) as unknown as typeof import("../data-grid/BoDataGrid").BoDataGrid;
import type { BoModule, BoRecord } from "@/lib/bo-registration";

const tabs = [
  { id: "overview", label: "Tổng quan" },
  { id: "students", label: "Học viên" },
  { id: "contacts", label: "Liên hệ" },
  { id: "history", label: "Lịch sử" },
] as const;
type ParentTab = (typeof tabs)[number]["id"];
type Student = { id: string; name: string; relationship: string; linkedAt: string };
type Contact = { id: string; type: "PHONE" | "EMAIL"; maskedValue: string; contactDisplay?:ParentContactDisplay; primary: boolean; verified: boolean };
type Audit = { id: string; at: string; action: string; outcome: string; actorType: string };
type Detail = { id: string; scopeCenterId?:string; students: Student[]; contacts: Contact[]; audit: Audit[]; auditAuthorized: boolean };
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const studentColumns: BoDataGridColumn<Student>[]=[
  {key:"name",header:"Học viên",render:r=>r.name},{key:"relationship",header:"Quan hệ",render:r=>r.relationship},
  {key:"linkedAt",header:"Liên kết từ",render:r=>r.linkedAt.slice(0,10)}
];
const contactColumns: BoDataGridColumn<Contact>[]=[
  {key:"type",header:"Loại",render:r=>r.type},{key:"maskedValue",header:"Liên hệ",render:r=>r.contactDisplay?.value??r.maskedValue},
  {key:"primary",header:"Chính",render:r=>r.primary?"Có":"Không"},{key:"verified",header:"Xác minh",render:r=>r.verified?"Đã xác minh":"Chưa xác minh"}
];
const auditColumns: BoDataGridColumn<Audit>[]=[
  {key:"at",header:"Thời điểm",render:r=>r.at},{key:"action",header:"Hành động",render:r=>r.action},
  {key:"actorType",header:"Tác nhân",render:r=>r.actorType},{key:"outcome",header:"Kết quả",render:r=>r.outcome}
];
function valid(value: unknown, expectedId: string, expectedCenter?:string): value is Detail {
 if(!value || typeof value!=="object")return false;
 const d=value as Record<string,unknown>;
 if(d.id!==expectedId||typeof d.auditAuthorized!=="boolean"||(expectedCenter!==undefined&&d.scopeCenterId!==expectedCenter))return false;
 const students=d.students,contacts=d.contacts,audit=d.audit;
 if(!Array.isArray(students)||!Array.isArray(contacts)||!Array.isArray(audit)||[students,contacts,audit].some(a=>a.length>100))return false;
 return students.every(x=>x&&idPattern.test(x.id)&&typeof x.name==="string"&&typeof x.relationship==="string"&&typeof x.linkedAt==="string") &&
   contacts.every(x=>x&&idPattern.test(x.id)&&["PHONE","EMAIL"].includes(x.type)&&typeof x.maskedValue==="string"&&/[•*]/.test(x.maskedValue)&&(x.contactDisplay===undefined||Boolean(expectedCenter&&parseParentContactDisplay(x.contactDisplay,x.type)))&&typeof x.primary==="boolean"&&typeof x.verified==="boolean") &&
   audit.every(x=>x&&idPattern.test(x.id)&&typeof x.at==="string"&&typeof x.action==="string"&&typeof x.outcome==="string"&&typeof x.actorType==="string");
}
export function BoParentReadTabs({ module, record, fullDetail = false, canEditName = false, onSaveName, centerNames }: {
  module: BoModule; record: BoRecord; fullDetail?: boolean;
  canEditName?: boolean; onSaveName?: (value: string) => Promise<void>;
  centerNames?: readonly string[];
}) {
  const fixture=useParentM1(),liveScope=useParentLiveScope();
  const [tab,setTab]=useState<ParentTab>("overview");
  // PAP-1814: native BO DSA name-only popover. Drawer remains read-only.
  const [edit,setEdit]=useState<{anchor: HTMLElement} | null>(null);
  const [busy,setBusy]=useState(false);
  const [saveError,setSaveError]=useState("");
  const closeEditor=()=>{if(!busy){setEdit(null);setSaveError("");}};
  async function saveName(value: string) {
    if(busy||!canEditName||!onSaveName)return;
    setBusy(true);setSaveError("");
    try { await onSaveName(value);setEdit(null); }
    catch (cause) { setSaveError(cause instanceof Error ? cause.message : "Không thể lưu tên Phụ huynh."); }
    finally { setBusy(false); }
  }
  const [detail,setDetail]=useState<Detail|null>(null);
  const [status,setStatus]=useState<"loading"|"ready"|"error"|"permission">("loading");
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    queueMicrotask(()=>{if(!controller.signal.aborted){setStatus("loading");setDetail(null);}});
    (async()=>{
      if(fixture){await Promise.resolve();const value=fixture.detail(PARENT_MOCK_CENTER,record.id);if(!controller.signal.aborted){setDetail(value);setStatus("ready");}return;}
      if(liveScope){if(!nativeParentUuid(record.id))throw Error("Invalid Parent ID");await loadNativeParentLiveGrants(liveScope,controller.signal);controller.signal.throwIfAborted();}
      const query=liveScope?"?"+new URLSearchParams({centerId:liveScope.centerId}):"";
      const r=await fetch("/api/bo/identity/parents/"+encodeURIComponent(record.id)+"/detail"+query,{
        method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal:controller.signal
      });
      if(controller.signal.aborted)return;
      if(r.status===401||r.status===403||r.status===404){setDetail(null);setStatus("permission");return;}
      if(!r.ok)throw Error("Parent detail read failed");
      const envelope=await r.json() as {data?:unknown};
      if(!valid(envelope.data,record.id,liveScope?.centerId))throw Error("Core Parent detail contract mismatch");
      if(liveScope){await loadNativeParentLiveGrants(liveScope,controller.signal);controller.signal.throwIfAborted();} if(!controller.signal.aborted){setDetail(envelope.data);setStatus("ready");}
    })().catch(()=>{if(!controller.signal.aborted){setDetail(null);setStatus("error");}});
    return ()=>controller.abort();
  },[record.id,retry,fixture,liveScope]);
  function keydown(event:KeyboardEvent<HTMLButtonElement>,index:number){
    if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
    event.preventDefault();
    const next=event.key==="Home"?0:event.key==="End"?tabs.length-1:(index+(event.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;
    setTab(tabs[next].id);event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }
  // PAP-1768: exactly one Center field authority in Full Detail; fallback labels are read-only
  // until the Core source verifies direct/inherited provenance and the actor has an effective grant.
  const overviewFields=fullDetail&&centerNames ? module.fields.filter(field=>field.key!=="centers") : module.fields;
  const overview = <PropertySections variant={fullDetail ? "detail" : "drawer"} fields={overviewFields} record={record}
    sections={[{id:"overview",label:"Thông tin chính",fields:overviewFields.map(field=>field.key)}]}
    canEdit={field=>fullDetail && canEditName && !busy && field.key==="name" && typeof record.version==="number"}
    onEdit={(field,anchor)=>{if(field.key==="name")setEdit({anchor});}} />;
  const navigation = <div className="detail-tabs" role="tablist" aria-label="Parent">{tabs.map((item,index)=><button type="button" role="tab"
      key={item.id} id={"parent-tab-"+item.id} aria-selected={item.id===tab} aria-controls="parent-tab-panel"
      tabIndex={item.id===tab?0:-1} className={"detail-tab"+(item.id===tab?" selected":"")}
      onClick={()=>setTab(item.id)} onKeyDown={event=>keydown(event,index)}>{item.label}</button>)}</div>;
  const panel = <section id="parent-tab-panel" role="tabpanel" aria-labelledby={"parent-tab-"+tab} className="v24-prop-section">
      <Suspense fallback={<div role="status">Đang tải bảng…</div>}>
      {tab==="overview"?<>{overview}{fullDetail&&centerNames&&<ParentCenterMultiSelect fallbackCenterNames={centerNames}/>}</>:status!=="ready"||!detail||detail.id!==record.id||Boolean(liveScope&&detail.scopeCenterId!==liveScope.centerId)?
       <div className="v24-audit-empty" role="status">{status==="loading"?"Đang tải dữ liệu Core…":
         status==="permission"?"Không có quyền xem dữ liệu Parent này.":
         <>Không thể tải dữ liệu. <button type="button" onClick={()=>setRetry(n=>n+1)}>Thử lại</button></>}</div>:
       tab==="students"?<BoDataGrid rows={detail.students} columns={studentColumns} rowKey={r=>r.id} caption="Học viên liên kết hiện tại"
          emptyTitle="Chưa có liên kết" emptyMessage="Không có học viên liên kết trong phạm vi cơ sở được cấp quyền."/>:
       tab==="contacts"?<BoDataGrid rows={detail.contacts} columns={contactColumns} rowKey={r=>r.id} caption="Liên hệ đã che"
          emptyTitle="Không có liên hệ" emptyMessage="Không có liên hệ đang hoạt động."/>:
       detail.auditAuthorized?<BoDataGrid rows={detail.audit} columns={auditColumns} rowKey={r=>r.id} caption="Lịch sử Audit"
          emptyTitle="Chưa có Audit" emptyMessage="Chưa có sự kiện audit liên quan được phép xem."/>:
         <div role="status" className="v24-audit-empty">Không có quyền xem lịch sử Audit.</div>}
      </Suspense>
    </section>;
  return <>{fullDetail
    ? <>{navigation}<div id="detail-body" className="detail-main v25-full-width"><div className="detail-panel v24-main-panel">{panel}</div></div></>
    : <section aria-label="Parents & Guardians">{navigation}{panel}</section>}
    {edit && onSaveName && <BoTypedEditor closeOnSave={false}
      field={{key:"name",label:"Phụ huynh",type:"text",icon:"Aa",w:235,readonly:false}}
      value={record.name} anchor={edit.anchor} onClose={closeEditor}
      onSave={value=>{if(typeof value==="string")void saveName(value);}}/>}
    {busy&&<p role="status">Đang lưu tên Phụ huynh…</p>}
    {saveError&&<p role="alert" className="edit-error">{saveError}</p>}
  </>;
}
