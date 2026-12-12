"use client";
// Unmounted native-DS-oriented M1A fixture component. No API call or route.
import {useRef,useState} from "react";
import {PropertySections,type PropertyField} from "@pino/design-system/react";
import {canDraft,propose,proposalReadback,presentProjection,sample,sampleProjection,type Draft,type Fixture,type Projection,type Proposal} from "./staff-surface-entitlement-preview-model";
const fields:PropertyField[]=[
 {key:"account",label:"Tài khoản",type:"text",readOnly:true},
 {key:"ho",label:"HO · Head Office",type:"text",readOnly:true},
 {key:"bo",label:"BO · Back Office",type:"text",readOnly:true},
 {key:"tos",label:"TOS · Team Ops",type:"text",readOnly:true},
];
export function SurfaceEntitlementPreview({fixture=sample,projection=sampleProjection,at="2026-12-11T03:10:00.000Z"}:{fixture?:Fixture;projection?:Projection|null;at?:string}){
 return <FixtureEditor key={fixture.subjectId+":"+fixture.revision} fixture={fixture} projection={projection} at={at}/>;
}
function FixtureEditor({fixture,projection,at}:{fixture:Fixture;projection:Projection|null;at:string}){
 const [draft,setDraft]=useState<Draft>(()=>structuredClone(fixture.current));
 const [pending,setPending]=useState<Proposal|null>(null);
 const [notice,setNotice]=useState("");
 const local=useRef<Proposal|null>(null);
 const current=presentProjection(fixture,projection,at),editable=canDraft(fixture)&&current.known;
 const names=(xs:readonly string[])=>xs.map(id=>fixture.centers.find(c=>c.id===id)?.label??"Chưa xác minh").join(" · ")||"—";
 const setCenter=(kind:"boCenters"|"tosCenters",id:string,checked:boolean)=>setDraft(old=>({...old,[kind]:checked?[...old[kind],id]:old[kind].filter(c=>c!==id)}));
 const values={account:fixture.activeAccount?"Đang hoạt động":"Không hoạt động",ho:!current.known?"Chưa xác minh":current.ho?"Founder · Bảo vệ":"Không có quyền",bo:current.known?names(current.boCenters):"Chưa xác minh",tos:!current.known?"Chưa xác minh":current.tos?"Có quyền vào TOS":"Không có quyền"};
 function confirm(){if(!pending||!editable)return;local.current=structuredClone(pending);const ok=proposalReadback(fixture,pending,local.current);setNotice(ok?"Đề xuất mẫu đã xác nhận — chưa cấp quyền.":"Chưa xác minh được đề xuất mẫu.");setPending(null);}
 return <section aria-label="Quyền truy cập theo nền tảng">
  <p role="status">M1A · Dữ liệu mẫu · Không thay đổi quyền thực tế</p>
  <PropertySections recordKey={fixture.subjectId} fields={fields} values={values} sections={[{id:"acl-v2",label:"Quyền V2 giả định",fields:fields.map(f=>f.key)}]} variant="detail" surface="ho" canEdit={()=>false}/>
  <div className="dsa-detail-group-container"><div className="dsa-detail-group-grid">
   <div><h3>Đề xuất phạm vi truy cập</h3><p>{fixture.targetProtectedFounder?"Founder được bảo vệ, chỉ xem.":"Chọn từng cơ sở. Không cấp quyền toàn hệ thống."}</p>
   <fieldset disabled={!editable||!!pending}><legend>BO · Cơ sở quản lý</legend>{fixture.centers.map(c=><label className="property-row" key={"bo-"+c.id}><input type="checkbox" checked={draft.boCenters.includes(c.id)} disabled={!c.active} onChange={e=>setCenter("boCenters",c.id,e.target.checked)}/>{c.label}</label>)}</fieldset>
   <fieldset disabled={!editable||!!pending}><legend>TOS · Vận hành</legend><label className="property-row"><input type="checkbox" checked={draft.tosEntry} disabled={!fixture.activeStaff} onChange={e=>setDraft(d=>({...d,tosEntry:e.target.checked,tosCenters:e.target.checked?d.tosCenters:[]}))}/>Quyền vào TOS</label>
   {fixture.centers.map(c=><label className="property-row" key={"tos-"+c.id}><input type="checkbox" checked={draft.tosCenters.includes(c.id)} disabled={!c.active||!draft.tosEntry} onChange={e=>setCenter("tosCenters",c.id,e.target.checked)}/>{c.label}</label>)}
   <p>Ca làm, phân công và chứng nhận do Core xác minh riêng.</p></fieldset>
   <button className="primary-btn" type="button" disabled={!editable||!!pending} onClick={()=>{const p=propose(fixture,draft);setPending(p);setNotice(p?"":"Đề xuất không hợp lệ.");}}>Xem lại đề xuất</button>
   {pending&&<div role="group" aria-label="Xác nhận đề xuất mẫu"><p>BO: {names(pending.proposed.boCenters)}</p><p>TOS: {pending.proposed.tosEntry?"Có":"Không"} · {names(pending.proposed.tosCenters)}</p><p>V1 được giữ nguyên.</p><button className="secondary-btn" type="button" onClick={()=>setPending(null)}>Hủy</button><button className="primary-btn" type="button" onClick={confirm}>Xác nhận mẫu</button></div>}
   {notice&&<p role="status">{notice}</p>}</div>
   <div><h3>Phạm vi V2 mẫu</h3><p>BO · {names(current.boCenters)}</p><p>TOS · {current.selfService?"Có self-service":"Chưa có self-service"}</p><p>{current.duty.length?"Nhiệm vụ hiện tại":"Chưa có nhiệm vụ được xác minh"}</p>{current.duty.map((d,i)=><p key={d.centerId+":"+i}>{d.label} · {names([d.centerId])}</p>)}<h3>Vai trò V1 · giữ nguyên</h3>{fixture.legacyRoles.map(r=><p key={r}>{r}</p>)}<p>Đề xuất chưa thay đổi danh sách hoặc điều kiện truy cập.</p></div>
  </div></div>
 </section>;
}
