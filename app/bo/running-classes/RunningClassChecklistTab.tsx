"use client";
// PAP-2439 / PAP-759: native Running Class full-detail tab, local review adapter.
import {Suspense,useState} from "react";
import {BusinessDataGrid} from "@/app/components/workspace-renderer/Slots";
import type {ChecklistAssignmentReview} from "./checklist-assignment-review";
import type {ChecklistItem} from "@/lib/pap2439-checklist-fixture";

type Row=ChecklistItem&{order:number};
const modeLabel=(mode:ChecklistItem["mode"])=>mode==="CHECK_PHOTO"?"Checkbox + ảnh":"Checkbox";
const statusLabel=(status:ChecklistItem["status"])=>status==="PUBLISHED"?"Đã xuất bản":status==="RETIRED"?"Ngừng sử dụng":"Nháp";
export function RunningClassChecklistTab({classId,review}:{classId:string;review:ChecklistAssignmentReview}){
 const [assignment,setAssignment]=useState(()=>review.read(classId));
 const [candidate,setCandidate]=useState(""),[error,setError]=useState("");
 const available=review.catalog.filter(item=>item.status==="PUBLISHED"&&!assignment.itemIds.includes(item.id));
 const rows:Row[]=assignment.itemIds.flatMap((id,index)=>{const item=review.catalog.find(row=>row.id===id);return item?[{...item,order:index+1}]:[];});
 const save=(ids:readonly string[])=>{
  try{setAssignment(review.save(classId,ids,assignment.version));setCandidate("");setError("");}
  catch{setAssignment(review.read(classId));setError("Yêu cầu không còn hợp lệ hoặc dữ liệu đã thay đổi. Kiểm tra lại.");}
 };
 const move=(id:string,delta:number)=>{
  const ids=[...assignment.itemIds],index=ids.indexOf(id),next=index+delta;
  if(index<0||next<0||next>=ids.length)return;
  [ids[index],ids[next]]=[ids[next]!,ids[index]!];save(ids);
 };
 const columns=[
  {key:"name",header:"Checklist Item",render:(r:Row)=>r.label,sticky:true,minWidth:210},
  {key:"order",header:"Thứ tự",render:(r:Row)=>r.order,minWidth:80},
  {key:"mode",header:"Yêu cầu",render:(r:Row)=>modeLabel(r.mode),minWidth:145},
  {key:"status",header:"Trạng thái",render:(r:Row)=>statusLabel(r.status),minWidth:135},
  ...["Created Time","Created By","Last Modified Time","Last Modified By"].map((header,index)=>({key:["createdAt","createdBy","updatedAt","updatedBy"][index],header,render:()=>"—",minWidth:145})),
  {key:"actions",header:"Thao tác",minWidth:210,render:(r:Row)=><div className="heading-actions">
   <button type="button" className="secondary-btn" disabled={r.order===1} aria-label={"Đưa lên "+r.label} onClick={()=>move(r.id,-1)}>↑</button>
   <button type="button" className="secondary-btn" disabled={r.order===rows.length} aria-label={"Đưa xuống "+r.label} onClick={()=>move(r.id,1)}>↓</button>
   <button type="button" className="secondary-btn" aria-label={"Gỡ "+r.label} onClick={()=>save(assignment.itemIds.filter(id=>id!==r.id))}>Gỡ</button>
  </div>},
 ];
 return <section className="v24-prop-section" aria-label="Checklist của Running Class">
  <div className="v24-section-heading"><h4>Checklist</h4></div>
  <p role="status">M1 · Dữ liệu mô phỏng. Các yêu cầu áp dụng cho mọi buổi chưa mở của lớp.</p>
  <div className="heading-actions">
   <label htmlFor="running-class-checklist-item">Checklist Item</label>
   <select id="running-class-checklist-item" className="property-control pds-direct-field" data-pino-ds="bo" data-pds-appearance="underline" value={candidate} onChange={event=>setCandidate(event.target.value)}>
    <option value="">— Chọn yêu cầu —</option>{available.map(item=><option value={item.id} key={item.id}>{item.label} · {modeLabel(item.mode)}</option>)}
   </select>
   <button type="button" className="primary-btn" disabled={!available.some(item=>item.id===candidate)} onClick={()=>save([...assignment.itemIds,candidate])}>＋ Thêm yêu cầu</button>
  </div>
  {error&&<p role="alert">{error}</p>}
  <Suspense fallback={<p role="status">Đang tải Checklist…</p>}><BusinessDataGrid caption="Yêu cầu mở lớp" rows={rows} columns={columns} rowKey={row=>row.id} showToolbar={false} emptyTitle="Chưa có yêu cầu" emptyMessage="Thêm Checklist Item đã xuất bản từ danh mục HO."/></Suspense>
 </section>;
}
