"use client";
/** PAP-2816 / PLT-PERSON — native TDD Person Account experience, M1-A local only.
 * Shared renderer components, typed review adapter, no HTTP/write or credentials.
 */
import {useContext,useEffect,useRef,useState} from "react";
import {BoApplicationShellContext} from "@/app/bo/shell/BoApplicationShellContext";
import {BoDataTable} from "@/app/bo/components/registration/BoDataTable";
import {BoQuickView} from "@/app/bo/components/registration/BoQuickView";
import {BoTableSettings,type BoSavedView} from "@/app/bo/components/registration/BoTableSettings";
import {DetailFrame} from "@/app/components/workspace-renderer/DetailFrame";
import {DrawerFrame} from "@/app/components/workspace-renderer/DrawerFrame";
import {PropertySections,type CreateDrawerField} from "@/app/components/workspace-renderer/Properties";
import {defaultTable,type BoModule,type BoRecord,type BoTableState} from "@/lib/bo-registration";
import {accountLabels,roleLabels,availablePeople,createReviewAccount,loginReadinessLabel,pickerLabel,readReviewState,type PersonAccount,type PersonCandidate,type ReviewState,type CreateRequest} from "./person-account-review-model";

export const personAccountDirectory: BoModule = {
 label:"Tài khoản",group:"Học viên",
 fields:[
  {key:"name",label:"Person",type:"text",icon:"Aa",w:230,readonly:true},
  {key:"mobile",label:"Số điện thoại",type:"text",icon:"Aa",w:170,readonly:true},
  {key:"roles",label:"Vai trò liên kết",type:"text",icon:"Aa",w:180,readonly:true},
  {key:"accountStatus",label:"Trạng thái tài khoản",type:"text",icon:"Aa",w:170,readonly:true},
  {key:"loginReadiness",label:"Sẵn sàng đăng nhập",type:"text",icon:"Aa",w:220,readonly:true},
  {key:"createdAt",label:"Created Time",type:"datetime",icon:"▦",w:170,readonly:true},
  {key:"createdBy",label:"Created By",type:"text",icon:"Aa",w:175,readonly:true}
 ]
};
const overview=[{id:"account",label:"Thông tin tài khoản",fields:personAccountDirectory.fields.map(f=>f.key)}];
const initial=()=>({...defaultTable(personAccountDirectory.fields),pageSize:15});
function asRecord(a:PersonAccount):BoRecord{
 return {id:a.personId,name:a.fullName,mobile:a.mobileDisplay??(a.mobileLastFour?"•••• "+a.mobileLastFour:"—"),roles:a.roles.map(r=>roleLabels[r]).join(" · "),accountStatus:accountLabels[a.status],loginReadiness:loginReadinessLabel(a),createdAt:a.createdAt,createdBy:a.createdBy};
}
function candidateRecord(p:PersonCandidate|null):BoRecord{
 return {id:p?.personId??"",name:p?.fullName??"",mobile:p?.mobileDisplay??"—",roles:p?.roles.map(r=>roleLabels[r]).join(" · ")??"—",accountStatus:p?"Hoạt động":"—",loginReadiness:p?"Chưa sẵn sàng":"—",createdAt:null,createdBy:null};
}
export type HostedAccountReview={state:ReviewState;canCreate:boolean;detail:(personId:string,signal:AbortSignal)=>Promise<PersonAccount>;create:(request:CreateRequest,signal:AbortSignal)=>Promise<PersonAccount>};
export function PersonAccountWorkspace({centerId,hosted}:{centerId:string;hosted?:HostedAccountReview}){
 const menu=useContext(BoApplicationShellContext);
 const [state,setState]=useState(()=>hosted?hosted.state:readReviewState(centerId));
 const [busy,setBusy]=useState(false),[readError,setReadError]=useState("");
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>pending.current?.abort(),[]);
 const [table,setTable]=useState<BoTableState>(initial);
 const [page,setPage]=useState(1);
 const [drawer,setDrawer]=useState<BoRecord|null>(null);
 const [detailId,setDetailId]=useState<string|null>(null);
 const [tab,setTab]=useState("overview");
 const [createOpen,setCreateOpen]=useState(false);
 const [personId,setPersonId]=useState("");
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [filterOpen,setFilterOpen]=useState(false);
 const [settings,setSettings]=useState<string|null>(null);
 const [views,setViews]=useState<BoSavedView[]>([]);
 const [activeView,setActiveView]=useState<string|null>(null);
 const rows=state.accounts.map(asRecord);
 const candidates=hosted?state.candidates.filter(p=>!state.accounts.some(a=>a.personId===p.personId)):availablePeople(state);
 const selected=candidates.find(p=>p.personId===personId)??null;
 const detail=state.accounts.find(a=>a.personId===detailId)??null;
 function closeCreate(){if(busy)return;setCreateOpen(false);setPersonId("");setError("");}
 async function createAccount(){
  if(!selected||busy||pending.current)return;
  if(hosted){
   if(!hosted.canCreate)return;
   const ctl=new AbortController();pending.current=ctl;setBusy(true);setError("");
   try{const a=await hosted.create({personId:selected.personId,expectedPersonVersion:selected.personVersion},ctl.signal);ctl.signal.throwIfAborted();if(a.personId!==selected.personId||!a.simulated||a.status!=="ACTIVE")throw Error("Invalid review receipt");setState(old=>old.accounts.some(x=>x.personId===a.personId)?old:{...old,accounts:[...old.accounts,a]});setPage(1);setNotice("Đã xem thử tạo tài khoản. Chưa lưu vào hệ thống; chưa cấp PIN hoặc phiên đăng nhập.");setCreateOpen(false);setPersonId("");}
   catch{if(!ctl.signal.aborted)setError("Person không còn đủ điều kiện. Vui lòng chọn lại.");}
   finally{if(pending.current===ctl)pending.current=null;if(!ctl.signal.aborted)setBusy(false);}
   return;
  }
  try{
   const next=createReviewAccount(state,centerId,{personId:selected.personId,expectedPersonVersion:selected.personVersion});
   setState(next);setPage(1);setNotice("Đã tạo tài khoản. Chưa cấp PIN hoặc phiên đăng nhập.");closeCreate();
  }catch{setError("Person không còn đủ điều kiện. Vui lòng chọn lại.");}
 }
 async function openRecord(record:BoRecord,toDetail=false){
  if(busy||pending.current)return;setReadError("");
  const a=state.accounts.find(x=>x.personId===record.id);
  if(!a)return;
  if(hosted&&!a.simulated){
   const ctl=new AbortController();pending.current=ctl;setBusy(true);
   try{const current=await hosted.detail(a.personId,ctl.signal);ctl.signal.throwIfAborted();if(current.personId!==a.personId||current.simulated)throw Error("Invalid detail");setState(old=>({...old,accounts:old.accounts.map(x=>x.personId===current.personId?current:x)}));record=asRecord(current);}
   catch{if(!ctl.signal.aborted){setDrawer(null);setDetailId(null);setReadError("Không thể xác minh quyền xem tài khoản.");}return;}
   finally{if(pending.current===ctl)pending.current=null;if(!ctl.signal.aborted)setBusy(false);}
  }
  if(toDetail){setDetailId(record.id);setDrawer(null);setTab("overview");}else setDrawer(record);
 }
 const update=(change:Partial<BoTableState>)=>{setTable(old=>({...old,...change}));setPage(1);setActiveView(null);};
 const applyView=(v:BoSavedView|null)=>{setTable(v?.state??initial());setPage(1);setActiveView(v?.id??null);};
 if(detail)return <DetailFrame title={detail.fullName} mobileMenu={menu?.("detail-menu-btn")} onBack={()=>{setDetailId(null);setTab("overview");}} tabs={[{id:"overview",label:"Tổng quan"},{id:"history",label:"Lịch sử"}]} selected={tab} onSelect={setTab}>
  {tab==="overview"?<>
    {detail.simulated&&<p role="status">Bản xem thử — tài khoản chưa lưu vào hệ thống.</p>}
    <PropertySections variant="detail" fields={personAccountDirectory.fields} record={asRecord(detail)} sections={overview}/>
    <section className="property-section" aria-label="Điều kiện đăng nhập">
      <h3>Điều kiện đăng nhập</h3>
      <p>Điện thoại: {detail.loginReadiness.mobileVerified?"Đã xác minh":"Chưa xác minh"}</p>
      <p>Credential: {detail.loginReadiness.credentialReady?"Sẵn sàng":"Chưa cấp"}</p>
      <p>Tạo tài khoản không tự cấp PIN hoặc phiên đăng nhập.</p>
    </section>
    {detail.roles.includes("Parent")&&detail.status==="ACTIVE"&&detail.loginReadiness.mobileVerified&&detail.loginReadiness.credentialReady&&
      <div className="afterschool-detail-actions"><button type="button" className="secondary-btn" disabled aria-describedby="pin-unavailable">Cấp lại PIN</button><p id="pin-unavailable" className="settings-hint">Luồng PIN riêng, không thực hiện trong bản xem thử.</p></div>}
  </>:<p role="status">Chưa có dữ liệu lịch sử trong bản xem thử.</p>}
 </DetailFrame>;
 const createFields:Record<string,CreateDrawerField>={name:{id:"person-account-person",label:"Chọn Person",value:personId,required:true,onChange:setPersonId,control:<select id="person-account-person" className="edit-input" value={personId} required onChange={e=>setPersonId(e.target.value)}><option value="">Chọn Person</option>{candidates.map(p=><option key={p.personId} value={p.personId}>{pickerLabel(p)}</option>)}</select>}};
 return <section id="list-screen" aria-label="Tài khoản" data-pap-task="PAP-2816">
  <div className="page-heading"><div className="page-heading-left">{menu?.("menu-btn")}<h1>Tài khoản</h1></div><div className="heading-actions"><button type="button" className="primary-btn" disabled={busy||Boolean(hosted&&!hosted.canCreate)} onClick={()=>{setNotice("");setDrawer(null);setPersonId("");setCreateOpen(true);}}>Tạo tài khoản</button></div></div>
  {notice&&<p role="status">{notice}</p>}
  {readError&&<p role="alert">{readError}</p>}
  <BoDataTable module={personAccountDirectory} rows={rows} loadState="ready" value={table} update={update} page={page} setPage={setPage} onOpen={record=>{void openRecord(record)}} selected={drawer?.id} onSettings={setSettings} filterOpen={filterOpen} setFilterOpen={setFilterOpen} views={views} changeViews={setViews} activeView={activeView} applyView={applyView} reset={()=>applyView(null)} undo={()=>{}} canUndo={false}/>
  {drawer&&<BoQuickView module={personAccountDirectory} record={drawer} onClose={()=>{pending.current?.abort();pending.current=null;setBusy(false);setDrawer(null);}} onDetail={()=>{void openRecord(drawer,true)}}/>}
  {settings&&<BoTableSettings screen={settings} setScreen={setSettings} onClose={()=>setSettings(null)} fields={personAccountDirectory.fields} rows={rows} value={table} update={update} views={views} setViews={setViews} applyView={applyView}/>}
  {createOpen&&<DrawerFrame title="Tạo tài khoản từ Person" path="Học viên · Tài khoản" onClose={closeCreate} footer={<><button type="button" className="secondary-btn" onClick={closeCreate} disabled={busy}>Hủy</button><button type="button" onClick={createAccount} className="primary-btn" disabled={!selected||busy}>Tạo tài khoản</button></>}>
    <div id="person-account-create-fields">
     <PropertySections variant="drawer" fields={personAccountDirectory.fields} record={candidateRecord(selected)} sections={overview} createFields={createFields}/>
     <p className="settings-hint">Tài khoản mới hoạt động ngay. Điều kiện đăng nhập và cấp PIN là nghiệp vụ riêng.</p>
     {!candidates.length&&<p role="status">Không còn Person đủ điều kiện chưa có tài khoản.</p>}
     {error&&<p role="alert">{error}</p>}
    </div>
  </DrawerFrame>}
 </section>;
}
