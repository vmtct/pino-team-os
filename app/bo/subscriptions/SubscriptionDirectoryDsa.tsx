"use client";
/** PAP-1334 / PAP-1882 / PAP-1491 SPEC-UNLOCK — authenticated native PINO DSA.
 * Table/Drawer/Detail remain read-only; separately admitted Center-bound independent Sale drawer.
 * Legacy unscoped Subscription writer, Renewal and placement-gated registration stay retired.
 */
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import {useCallback,useContext,useEffect,useMemo,useRef,useState} from "react";
import {BoDataTable} from "@/app/bo/components/registration/BoDataTable";
import {BoQuickView} from "@/app/bo/components/registration/BoQuickView";
import {BoTableSettings,type BoSavedView} from "@/app/bo/components/registration/BoTableSettings";
import {useBoCenterSelection} from "@/app/bo/components/registration/BoCenterSelection";
import {BoApplicationShellContext} from "@/app/bo/shell/BoApplicationShellContext";
import {DetailFrame} from "@/app/components/workspace-renderer/DetailFrame";
import {BoSubscriptionContractFields} from "./BoSubscriptionContractFields";
import {defaultTable,type BoRecord,type BoTableState} from "@/lib/bo-registration";
import type {BoPathProgram} from "@/lib/bo-model";
import {SubscriptionCreateDrawer} from "./SubscriptionCreateDrawer";
import {BoSubscriptionEnrollmentTab} from "./BoSubscriptionEnrollmentTab";
import {SubscriptionBillItems} from "../bills/BoBillReverseLink";
import {BoSubscriptionDiaryProgress} from "./BoSubscriptionDiaryProgress";
import {BoSubscriptionSpecialtyTab} from "./BoSubscriptionSpecialtyTab";
import {BoLinkedSpecialtyDrawer,type LinkedSpecialtyBinding,type LinkedSpecialtySubject} from "./BoLinkedSpecialtyDrawer";
import {openLinkedSpecialtyAdapter} from "@/lib/bo-linked-specialty-projection";
import type {DirectoryCenterSource} from "../pinoria-avatars/centers";
import type {OwnedSubscriptionItem} from "@/lib/pap1334-native-subscription-read";
import {readSubscriptionCenterDetail} from "@/lib/bo-subscription-center-detail-client";
import {readSubscriptionDetailRoute,subscriptionDetailUrl,linkedSpecialtyDetailUrl,readLinkedSpecialtyRoute,type SubscriptionDetailTab} from "@/lib/bo-subscription-detail-url";
import {assertCenterDetail,loadCenterSubscriptionDirectory,loadSubscriptionCreatePaths,nativeSubscriptionModule,
  subscriptionRecord,subscriptionUuid} from "@/lib/pap1334-native-subscription-read";

const initial=():BoTableState=>({...defaultTable(nativeSubscriptionModule.fields),pageSize:15});
const detailSections=[
  {id:"service",label:"Thông tin gói học",fields:["name","path","status","start","end","weeklyCommitment","termWeeks"]},
  {id:"history",label:"Lịch sử",fields:["createdAt","createdBy","updatedAt","updatedBy","commercialReference"]},
] as const;
// PAP-1907: preserve the four authorized prototype Detail tabs without reviving legacy writers.
const subscriptionDetailTabs=[
  {id:"Detail",label:"Thông tin"},
  {id:"Enrollment",label:"Enrollment"},
  {id:"Chuyên đề",label:"Chuyên đề"},
  {id:"Lịch Sử",label:"Lịch Sử"},
] as const;

function scopedHref(record:string|null,tab:SubscriptionDetailTab="Detail"):string {
  return subscriptionDetailUrl(window.location.href,record,tab);
}
function failure(error:unknown):string {
  return error instanceof Error ? error.message : "Không thể đọc gói học từ Core.";
}
type Attested={row:BoRecord;id:string};

export type SubscriptionEnrollmentContent = (subject:{subscriptionId:string;centerId:string})=>React.ReactNode;
export function SubscriptionDirectoryDsa({enrollmentContent,linkedSpecialty}:{enrollmentContent?:SubscriptionEnrollmentContent;linkedSpecialty?:LinkedSpecialtyBinding}={}){
  const center=useBoCenterSelection();
  const menu=useContext(BoApplicationShellContext);
  const selected=center&&!center.loading&&!center.error?center.selected:"";
  const previousCenter=useRef<string|null>(null);
  useEffect(()=>{
    if(!selected)return;
    if(previousCenter.current && previousCenter.current!==selected){
      // Clear the previous Center deep-link before the newly scoped list resolves.
      const url=new URL(window.location.href);
      if(url.searchParams.has("record")){
        url.searchParams.delete("record");
        url.searchParams.delete("specialtyRecord");
        url.searchParams.delete("tab");
        window.history.replaceState(null,"",url.pathname+url.search+url.hash);
      }
    }
    previousCenter.current=selected;
  },[selected]);
  return <section id="subscription-center-read-only-root" data-bo-runtime-surface="subscription-center-read-only" aria-label="Gói học theo cơ sở" data-pap1334-native-subscriptions="read-only">
    {!center?<p role="alert">Không tìm thấy Center context.</p>:
      center.loading?<p role="status">Đang xác thực danh sách cơ sở…</p>:
      center.error?<p role="alert">{center.error}</p>:
      !selected?<p role="status">Chọn cơ sở được cấp quyền để xem gói học.</p>:
      <ScopedSubscriptions key={selected+":"+center.source} centerId={selected}
        centerName={center.centers.find(item=>item.id===selected)?.displayName} centerSource={center.source}
        menu={menu?.("menu-btn")} enrollmentContent={enrollmentContent} linkedSpecialty={linkedSpecialty}/> }
  </section>;
}

function ScopedSubscriptions({centerId,centerName,centerSource,menu,enrollmentContent,linkedSpecialty}:{
  centerId:string;centerName?:string;centerSource:DirectoryCenterSource;menu?:React.ReactNode;enrollmentContent?:SubscriptionEnrollmentContent;linkedSpecialty?:LinkedSpecialtyBinding;
}){
  const [table,setTable]=useState<BoTableState>(initial);
  const [items,setItems]=useState<OwnedSubscriptionItem[]>([]);
  const [status,setStatus]=useState<"loading"|"ready"|"error">("loading");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState<string|null>(null);
  const [drawer,setDrawer]=useState<Attested|null>(null);
  const [detail,setDetail]=useState<Attested|null>(null);
  const [detailTab,setDetailTab]=useState<SubscriptionDetailTab>("Detail");
  const [linkedRecord,setLinkedRecord]=useState<LinkedSpecialtySubject|null>(null);
  const runtimeLinked=useMemo<LinkedSpecialtyBinding|undefined>(()=>{
    if(!detail||detail.row.centerId!==centerId)return undefined;
    const pathProgramId=detail.row.pathProgramId,pathLabel=detail.row.path;
    if(typeof pathProgramId!=="string"||typeof pathLabel!=="string")return undefined;
    const assertScope=(subject:LinkedSpecialtySubject)=>{
      if(subject.subscriptionId!==detail.id||subject.centerId!==centerId||subject.pathProgramId!==pathProgramId)
        throw new Error("Chuyên đề không thuộc gói học đã xác thực.");
    };
    return {openAuthorized:(subject,signal)=>{
      assertScope(subject);
      return openLinkedSpecialtyAdapter({...subject,pathLabel},signal,centerSource);
    },openDetail:subject=>{assertScope(subject);window.history.pushState(null,"",linkedSpecialtyDetailUrl(window.location.href,subject.subscriptionId,subject.specialtyId));setLinkedRecord(subject);}};
  },[detail,centerId,centerSource]);
  const [revision,setRevision]=useState(0);
  const [page,setPage]=useState(1);
  const [settings,setSettings]=useState<string|null>(null);
  const [filterOpen,setFilterOpen]=useState(false);
  const [views,setViews]=useState<BoSavedView[]>([]);
  const [activeView,setActiveView]=useState<string|null>(null);
  const deepLinkChecked=useRef(false);
  const detailController=useRef<AbortController|null>(null);
  const invoker=useRef<HTMLElement|null>(null);
  const [notice,setNotice]=useState("");
  const [creating,setCreating]=useState(false);
  const [createBusy,setCreateBusy]=useState(false);
  const [createPaths,setCreatePaths]=useState<BoPathProgram[]|null>(null);
  const createController=useRef<AbortController|null>(null);
  useEffect(()=>()=>createController.current?.abort(),[centerId]);

  const changeTable=useCallback((patch:Partial<BoTableState>)=>{
    setTable(current=>({...current,...patch}));setPage(1);setActiveView(null);
  },[]);
  useEffect(()=>{
    const ctl=new AbortController();
    deepLinkChecked.current=false;
    queueMicrotask(()=>{if(!ctl.signal.aborted){setStatus("loading");setError("");}});
    void loadCenterSubscriptionDirectory(centerId,ctl.signal).then(data=>{
      if(ctl.signal.aborted)return;
      setItems(data);setStatus("ready");setError("");
    }).catch(cause=>{
      if(ctl.signal.aborted)return;
      setItems([]);setStatus("error");setError(failure(cause));
    });
    return()=>{ctl.abort();detailController.current?.abort();};
  },[centerId,revision]);

  const verify=useCallback(async(item:OwnedSubscriptionItem,pushUrl:boolean)=>{
    detailController.current?.abort();
    const ctl=new AbortController();detailController.current=ctl;
    // Unmount previous subject actions before asynchronous Center reattestation.
    setLinkedRecord(null);setDrawer(null);setDetail(null);setNotice("");
    setBusy(item.id);setError("");
    try{
      const canonical=assertCenterDetail(
        await readSubscriptionCenterDetail(item.id,centerId,ctl.signal),item.id,centerId,item);
      if(ctl.signal.aborted)return;
      const row:BoRecord={...subscriptionRecord(item),
        path:canonical.pathDisplayName,
        pathProgramId:canonical.pathProgramId,
        status:canonical.lifecycle,
        start:canonical.serviceStartsOn||"",
        end:canonical.contractualEndsOn||"",
        weeklyCommitment:canonical.weeklyCommitment,
        termWeeks:canonical.termWeeks??null,
        commercialReference:canonical.commercialReference||"",
        centerId:canonical.centerId,
        version:canonical.version,
      };
      const route=readSubscriptionDetailRoute(window.location.search);
      const nextTab=pushUrl?"Detail":route.id===item.id?route.tab:"Detail";
      setDetailTab(nextTab);
      // PAP-1907: a direct immutable record URL must restore Full Detail, not Quick View.
      // Only a Table row click opens the Drawer. Both flows require the Center attestation above.
      setLinkedRecord(null);setNotice("");
      if(pushUrl){
        setDetail(null);setDrawer({id:item.id,row});
        window.history.pushState(null,"",scopedHref(item.id,nextTab));
      }else{
        setDrawer(null);setDetail({id:item.id,row});
        const linked=readLinkedSpecialtyRoute(window.location.search);
        if(linked.invalid){setNotice("Liên kết Chuyên đề không hợp lệ.");window.history.replaceState(null,"",scopedHref(item.id,nextTab));}
        else if(linked.id&&route.id===item.id)setLinkedRecord({specialtyId:linked.id,subscriptionId:item.id,centerId,pathProgramId:canonical.pathProgramId});
      }
    }catch(cause){
      if(!ctl.signal.aborted){setError(failure(cause));setDrawer(null);setDetail(null);}
    }finally{if(!ctl.signal.aborted)setBusy(null);}
  },[centerId]);

  useEffect(()=>{
    if(status!=="ready"||deepLinkChecked.current)return;
    deepLinkChecked.current=true;
    const record=new URL(window.location.href).searchParams.get("record");
    if(!record)return;
    const matching=items.find(item=>item.id===record);
    if(!subscriptionUuid.test(record)||!matching){
      queueMicrotask(()=>setError("Gói học không thuộc cơ sở được cấp quyền hoặc không tồn tại."));
      return;
    }
    queueMicrotask(()=>void verify(matching,false));
  },[status,items,verify]);

  useEffect(()=>{
    const onBack=()=>{
      setLinkedRecord(null);
      const record=new URL(window.location.href).searchParams.get("record");
      if(!record){detailController.current?.abort();setDrawer(null);setDetail(null);setBusy(null);setDetailTab("Detail");}
      else {const matching=items.find(item=>item.id===record);if(matching)void verify(matching,false);else{detailController.current?.abort();setDrawer(null);setDetail(null);setBusy(null);setNotice("");setError("Gói học không thuộc cơ sở được cấp quyền hoặc không tồn tại.");}}
    };
    window.addEventListener("popstate",onBack);
    return()=>window.removeEventListener("popstate",onBack);
  },[items,verify]);
  const rows=items.map(subscriptionRecord);
  const close=()=>{
    detailController.current?.abort();
    setLinkedRecord(null);setDetail(null);setDrawer(null);setBusy(null);setDetailTab("Detail");
    window.history.replaceState(null,"",scopedHref(null));
    requestAnimationFrame(()=>invoker.current?.focus({preventScroll:true}));
  };
  const open=(row:BoRecord)=>{
    invoker.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const item=items.find(item=>item.id===row.id);
    if(!item){setError("Gói học không nằm trong danh sách cơ sở đã chọn.");return;}
    void verify(item,true);
  };
  const selected=detail??drawer;
  const selectDetailTab=(id:string)=>{
    const tab=subscriptionDetailTabs.find(item=>item.id===id)?.id;
    if(!tab||!detail)return;
    setDetailTab(tab);
    window.history.pushState(null,"",scopedHref(detail.id,tab));
  };
  const openCreate=async()=>{
    if(status!=="ready"||creating||createBusy||busy||detail||drawer||createController.current)return;
    invoker.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const ctl=new AbortController();createController.current=ctl;
    setCreateBusy(true);setError("");setCreatePaths(null);
    try{
      const paths=await loadSubscriptionCreatePaths(centerId,ctl.signal);
      if(ctl.signal.aborted||createController.current!==ctl)return;
      setCreatePaths(paths);setCreating(true);
    }catch(cause){if(!ctl.signal.aborted&&createController.current===ctl)setError(failure(cause));}
    finally{if(createController.current===ctl){createController.current=null;if(!ctl.signal.aborted)setCreateBusy(false);}}
  };
  const closeCreate=()=>{
    setCreating(false);setCreatePaths(null);
    requestAnimationFrame(()=>invoker.current?.focus({preventScroll:true}));
  };

  if(linkedRecord&&runtimeLinked&&detail?.id===linkedRecord.subscriptionId&&linkedRecord.centerId===centerId)
    return <BoLinkedSpecialtyDrawer key={linkedRecord.specialtyId+":"+linkedRecord.subscriptionId+":"+centerId} subject={linkedRecord} binding={runtimeLinked} mode="detail" mobileMenu={menu} onClose={()=>{window.history.replaceState(null,"",scopedHref(linkedRecord.subscriptionId,"Chuyên đề"));setLinkedRecord(null);}}/>;
  return <>
    {detail ? <DetailFrame title={String(detail.row.path||"Gói học")+" · "+detail.row.name}
      subtitle={"Gói học · "+(centerName||"Cơ sở đã chọn")}
      mobileMenu={menu} onBack={close} tabs={subscriptionDetailTabs}
      selected={detailTab} onSelect={selectDetailTab}>
      {notice?<p role="status">{notice}</p>:null}
      {detailTab==="Detail"||detailTab==="Lịch Sử" ?
        <><BoSubscriptionContractFields key={detail.id+":"+centerId+":"+detail.row.version+":"+detailTab} record={detail.row}
          fields={nativeSubscriptionModule.fields}
          sections={detailTab==="Detail"?[detailSections[0]]:[detailSections[1]]}
          centerId={centerId} subscriptionId={detail.id} history={detailTab==="Lịch Sử"} onReload={message=>{detailController.current?.abort();setNotice(message);setDrawer(null);setDetail(null);setRevision(n=>n+1);}}/>
          {detailTab==="Detail"&&detail.row.centerId===centerId?<SubscriptionBillItems key={centerId+":"+detail.id} centerId={centerId} subscriptionId={detail.id}/>:null}
          {detailTab==="Detail"&&detail.row.centerId===centerId?<BoSubscriptionDiaryProgress key={detail.id+":"+centerId} record={detail.row} subscriptionId={detail.id} centerId={centerId}/>:null}</> : detailTab==="Chuyên đề" ?
        <BoSubscriptionSpecialtyTab key={detail.id+":"+centerId} subscriptionId={detail.id} centerId={centerId} centerReady={detail.row.centerId===centerId} linkedSpecialty={linkedSpecialty??runtimeLinked}/> :
        detailTab==="Enrollment"&&detail.row.centerId===centerId ?
        (enrollmentContent?enrollmentContent({subscriptionId:detail.id,centerId}):<BoSubscriptionEnrollmentTab key={detail.id+":"+centerId} subscriptionId={detail.id} centerId={centerId}/>) :
        <section className="empty-table" data-pap1907-center-safe-business-tab={detailTab}
          role="status" aria-label={detailTab}>
          <strong>{detailTab}</strong>
          <p>{detailTab==="Enrollment"
            ? "Chưa có dữ liệu Enrollment được xác nhận theo cơ sở này. Xếp lớp chỉ khả dụng sau khi Core cấp quyền và xác thực Center."
            : "Chưa có liên kết Chuyên đề được xác nhận theo cơ sở này. Không mở lại tác vụ ghi cũ khi chưa xác thực Center."}</p>
        </section>}
    </DetailFrame> :
      <section id="list-screen">
        <div className="page-heading">
          <div className="page-heading-left">{menu}<h1>Gói học</h1></div>
          <div className="heading-actions"><span role="status">Danh sách · {centerName||"Cơ sở đã chọn"}</span>
            <button type="button" className="primary-btn" disabled={status!=="ready"||Boolean(busy)||createBusy||creating} onClick={()=>void openCreate()}>＋ Tạo mới</button>
          </div>
        </div>
        {error?<p role="alert">{error} <button type="button" className="secondary-btn"
          onClick={()=>{detailController.current?.abort();setDrawer(null);setRevision(n=>n+1);}}>
          Thử lại</button></p>:null}
        {busy?<p role="status">Đang xác thực Subscription thuộc cơ sở…</p>:null}
        {notice?<p role="status">{notice}</p>:null}
        <BoDataTable module={nativeSubscriptionModule} rows={rows} loadState={status}
          value={table} update={changeTable} page={page} setPage={setPage}
          onOpen={open} selected={selected?.id} onSettings={setSettings}
          filterOpen={filterOpen} setFilterOpen={setFilterOpen} views={views}
          changeViews={setViews} activeView={activeView}
          applyView={value=>{setTable(value?.state??initial());setActiveView(value?.id??null);setPage(1);}}
          reset={()=>{setTable(initial());setActiveView(null);setPage(1);}}
          undo={()=>{}} canUndo={false}/>
      </section>}
    {drawer&&!detail?<BoQuickView module={nativeSubscriptionModule} moduleKey="subscriptions"
      record={drawer.row} onClose={close}
      onDetail={()=>{setDetail(drawer);setDrawer(null);}}/>:null}
    {creating&&createPaths?<SubscriptionCreateDrawer paths={createPaths}
      onChanged={()=>{setRevision(n=>n+1);setNotice("Đã tạo Subscription độc lập, đang cập nhật danh sách theo cơ sở.");}}
      onClose={closeCreate} />:null}
    {settings?<BoTableSettings screen={settings} setScreen={setSettings}
      onClose={()=>setSettings(null)} fields={nativeSubscriptionModule.fields}
      rows={rows} value={table} update={changeTable} views={views} setViews={setViews}
      applyView={value=>{setTable(value.state);setActiveView(value.id);setPage(1);}}/>:null}
  </>;
}
