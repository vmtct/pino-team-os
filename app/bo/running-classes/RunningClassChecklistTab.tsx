"use client";
// PAP-2439 / PAP-759: native Running Class full-detail tab, local review adapter.
import {Suspense,useId,useState} from "react";
import styles from "./RunningClassChecklistTab.module.css";
import {BusinessDataGrid} from "@/app/components/workspace-renderer/Slots";
import type {ChecklistAssignmentReview} from "./checklist-assignment-review";
import type {ChecklistItem} from "@/lib/pap2439-checklist-fixture";

type Row=ChecklistItem&{order:number};
const modeLabel=(mode:ChecklistItem["mode"])=>mode==="CHECK_PHOTO"?"Checkbox + ảnh":"Checkbox";
const statusLabel=(status:ChecklistItem["status"])=>status==="PUBLISHED"?"Đã xuất bản":status==="RETIRED"?"Ngừng sử dụng":"Nháp";
export function RunningClassChecklistTab({classId,review}:{classId:string;review:ChecklistAssignmentReview}){
 const [assignment,setAssignment]=useState(()=>review.read(classId));
 const [candidate,setCandidate]=useState(""),[error,setError]=useState("");
 const [query,setQuery]=useState(""),[open,setOpen]=useState(false),[active,setActive]=useState(0);
 const listId=useId()+"-checklist-options";
 const norm=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/Đ/g,"D").toLowerCase().trim();
 const available=review.catalog.filter(item=>item.status==="PUBLISHED"&&!assignment.itemIds.includes(item.id));
 const selected=available.find(item=>item.id===candidate);
 const results=available.filter(item=>norm(item.label+" "+modeLabel(item.mode)).includes(norm(query)));
 const visible=open&&!selected;
 const choose=(item:ChecklistItem)=>{setCandidate(item.id);setQuery("");setOpen(false);setActive(0);};
 const rows:Row[]=assignment.itemIds.flatMap((id,index)=>{const item=review.catalog.find(row=>row.id===id);return item?[{...item,order:index+1}]:[];});
 const save=(ids:readonly string[])=>{
  try{setAssignment(review.save(classId,ids,assignment.version));setCandidate("");setQuery("");setOpen(false);setActive(0);setError("");}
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
  <div className={styles.assignmentForm}><label className="pds-property-label" htmlFor="running-class-checklist-item">Checklist Item</label><div className={styles.assignmentBar}>
   <div className={styles.field} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setOpen(false);}}>

    <input id="running-class-checklist-item" className="edit-input edit-search" type="search" role="combobox" autoComplete="off"
     aria-autocomplete="list" aria-haspopup="listbox" aria-expanded={visible} aria-controls={visible?listId:undefined}
     aria-activedescendant={visible&&results.length?listId+"-"+Math.min(active,results.length-1):undefined}
     placeholder="Tìm Checklist Item..." value={selected?.label??query}
     onFocus={()=>{if(!selected)setOpen(true);}} onChange={event=>{setCandidate("");setQuery(event.target.value);setActive(0);setOpen(true);}}
     onKeyDown={event=>{if(event.key==="Escape"){setOpen(false);return;}if(event.key==="ArrowDown"&&!visible&&!selected){event.preventDefault();setOpen(true);setActive(0);return;}if(!visible||!results.length)return;if(event.key==="ArrowDown"){event.preventDefault();setActive(i=>(i+1)%results.length);}else if(event.key==="ArrowUp"){event.preventDefault();setActive(i=>(i+results.length-1)%results.length);}else if(event.key==="Enter"){event.preventDefault();choose(results[Math.min(active,results.length-1)]!);}}}/>
    {visible&&<div id={listId} role="listbox" aria-label="Checklist Item khả dụng" className={"option-list "+styles.results}>
      {results.length?results.map((item,index)=><button id={listId+"-"+index} type="button" role="option" aria-selected={active===index} aria-pressed={active===index} className={"option-item "+styles.option} key={item.id} onMouseDown={event=>event.preventDefault()} onClick={()=>choose(item)}><span>{item.label}</span><small className="datatag tag-blue">{modeLabel(item.mode)}</small></button>):<p role="status">{available.length?"Không tìm thấy yêu cầu phù hợp.":"Đã gán tất cả Checklist Item đã xuất bản."}</p>}
    </div>}
   </div>
   <button type="button" className={"primary-btn "+styles.addAction} disabled={!selected} onClick={()=>save([...assignment.itemIds,candidate])}>＋ Thêm yêu cầu</button>
  </div>
  </div>
  {error&&<p role="alert">{error}</p>}
  <Suspense fallback={<p role="status">Đang tải Checklist…</p>}><BusinessDataGrid caption="Yêu cầu mở lớp" rows={rows} columns={columns} rowKey={row=>row.id} showToolbar={false} emptyTitle="Chưa có yêu cầu" emptyMessage="Thêm Checklist Item đã xuất bản từ danh mục HO."/></Suspense>
 </section>;
}
