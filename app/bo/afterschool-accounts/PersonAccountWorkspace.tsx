"use client";
/** PAP-2816 / PLT-PERSON — native TDD Person Account experience, M1-A local only.
 * Shared renderer components, typed review adapter, no HTTP/write or credentials.
 */
import {useContext,useState,type FormEvent} from "react";
import {BoApplicationShellContext} from "@/app/bo/shell/BoApplicationShellContext";
import {BoDataTable} from "@/app/bo/components/registration/BoDataTable";
import {BoQuickView} from "@/app/bo/components/registration/BoQuickView";
import {BoTableSettings,type BoSavedView} from "@/app/bo/components/registration/BoTableSettings";
import {DetailFrame} from "@/app/components/workspace-renderer/DetailFrame";
import {DrawerFrame} from "@/app/components/workspace-renderer/DrawerFrame";
import {PropertySections,type CreateDrawerField} from "@/app/components/workspace-renderer/Properties";
import {defaultTable,type BoModule,type BoRecord,type BoTableState} from "@/lib/bo-registration";
import {accountLabels,roleLabels,availablePeople,createReviewAccount,loginReadinessLabel,pickerLabel,readReviewState,type PersonAccount,type PersonCandidate} from "./person-account-review-model";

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
 return {id:a.personId,name:a.fullName,mobile:a.mobileDisplay??"—",roles:a.roles.map(r=>roleLabels[r]).join(" · "),accountStatus:accountLabels[a.status],loginReadiness:loginReadinessLabel(a),createdAt:a.createdAt,createdBy:a.createdBy};
}
function candidateRecord(p:PersonCandidate|null):BoRecord{
 return {id:p?.personId??"",name:p?.fullName??"",mobile:p?.mobileDisplay??"—",roles:p?.roles.map(r=>roleLabels[r]).join(" · ")??"—",accountStatus:p?"Hoạt động":"—",loginReadiness:p?"Chưa sẵn sàng":"—",createdAt:null,createdBy:null};
}
export function PersonAccountWorkspace({centerId}:{centerId:string}){
 const menu=useContext(BoApplicationShellContext);
 const [state,setState]=useState(()=>readReviewState(centerId));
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
 const candidates=availablePeople(state);
 const selected=candidates.find(p=>p.personId===personId)??null;
 const detail=state.accounts.find(a=>a.personId===detailId)??null;
 function closeCreate(){setCreateOpen(false);setPersonId("");setError("");}
 function createAccount(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(!selected)return;
  try{
   const next=createReviewAccount(state,centerId,{personId:selected.personId,expectedPersonVersion:selected.personVersion});
   setState(next);setPage(1);setNotice("Đã tạo tài khoản. Chưa cấp PIN hoặc phiên đăng nhập.");closeCreate();
  }catch{setError("Person không còn đủ điều kiện. Vui lòng chọn lại.");}
 }
 const update=(change:Partial<BoTableState>)=>{setTable(old=>({...old,...change}));setPage(1);setActiveView(null);};
 const applyView=(v:BoSavedView|null)=>{setTable(v?.state??initial());setPage(1);setActiveView(v?.id??null);};
 if(detail)return <DetailFrame title={detail.fullName} mobileMenu={menu?.("detail-menu-btn")} onBack={()=>{setDetailId(null);setTab("overview");}} tabs={[{id:"overview",label:"Tổng quan"},{id:"history",label:"Lịch sử"}]} selected={tab} onSelect={setTab}>
  {tab==="overview"?<>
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
  <div className="page-heading"><div className="page-heading-left">{menu?.("menu-btn")}<h1>Tài khoản</h1></div><div className="heading-actions"><button type="button" className="primary-btn" onClick={()=>{setNotice("");setDrawer(null);setPersonId("");setCreateOpen(true);}}>Tạo tài khoản</button></div></div>
  {notice&&<p role="status">{notice}</p>}
  <BoDataTable module={personAccountDirectory} rows={rows} loadState="ready" value={table} update={update} page={page} setPage={setPage} onOpen={setDrawer} selected={drawer?.id} onSettings={setSettings} filterOpen={filterOpen} setFilterOpen={setFilterOpen} views={views} changeViews={setViews} activeView={activeView} applyView={applyView} reset={()=>applyView(null)} undo={()=>{}} canUndo={false}/>
  {drawer&&<BoQuickView module={personAccountDirectory} record={drawer} onClose={()=>setDrawer(null)} onDetail={()=>{setDetailId(drawer.id);setDrawer(null);setTab("overview");}}/>}
  {settings&&<BoTableSettings screen={settings} setScreen={setSettings} onClose={()=>setSettings(null)} fields={personAccountDirectory.fields} rows={rows} value={table} update={update} views={views} setViews={setViews} applyView={applyView}/>}
  {createOpen&&<DrawerFrame title="Tạo tài khoản từ Person" path="Học viên · Tài khoản" onClose={closeCreate} footer={<><button type="button" className="secondary-btn" onClick={closeCreate}>Hủy</button><button type="submit" form="person-account-create-form" className="primary-btn" disabled={!selected}>Tạo tài khoản</button></>}>
    <form id="person-account-create-form" onSubmit={createAccount}>
     <PropertySections variant="drawer" fields={personAccountDirectory.fields} record={candidateRecord(selected)} sections={overview} createFields={createFields}/>
     <p className="settings-hint">Tài khoản mới hoạt động ngay. Điều kiện đăng nhập và cấp PIN là nghiệp vụ riêng.</p>
     {!candidates.length&&<p role="status">Không còn Person đủ điều kiện chưa có tài khoản.</p>}
     {error&&<p role="alert">{error}</p>}
    </form>
  </DrawerFrame>}
 </section>;
}
