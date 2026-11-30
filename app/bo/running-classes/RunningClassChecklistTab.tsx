"use client";
// PAP-2439 / PAP-759: native Running Class full-detail tab, local review adapter.
import {Suspense,useId,useRef,useState,type PointerEvent} from "react";
import {reorderChecklistItems} from "./checklist-reorder";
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
 const drag=useRef<{sourceId:string;pointerId:number;startX:number;startY:number;version:number;moved:boolean}|null>(null);
 const [dragging,setDragging]=useState<string|null>(null),[dropTarget,setDropTarget]=useState<string|null>(null);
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
 const reorder=(sourceId:string,targetId:string)=>{
  const ids=reorderChecklistItems(assignment.itemIds,sourceId,targetId);
  if(ids!==assignment.itemIds)save(ids);
 };
 const dragTarget=(handle:HTMLButtonElement,x:number,y:number)=>{
  const table=handle.closest("table"),row=document.elementFromPoint(x,y)?.closest("tr");
  if(!table||!row||row.closest("table")!==table)return null;
  return row.querySelector<HTMLButtonElement>("[data-checklist-drag-id]")?.dataset.checklistDragId??null;
 };
 const clearDrag=()=>{
  drag.current=null;setDragging(null);setDropTarget(null);
 };
 const beginDrag=(event:PointerEvent<HTMLButtonElement>,row:Row)=>{
  if(event.button!==0||!event.isPrimary||drag.current||rows.length<2)return;
  event.preventDefault();
  event.currentTarget.focus({preventScroll:true});
  event.currentTarget.setPointerCapture(event.pointerId);
  drag.current={sourceId:row.id,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,version:assignment.version,moved:false};
 };
 const trackDrag=(event:PointerEvent<HTMLButtonElement>)=>{
  const current=drag.current;
  if(!current||current.pointerId!==event.pointerId)return;
  if(!current.moved&&Math.hypot(event.clientX-current.startX,event.clientY-current.startY)<5)return;
  current.moved=true;setDragging(current.sourceId);
  const target=dragTarget(event.currentTarget,event.clientX,event.clientY);
  setDropTarget(target!==current.sourceId?target:null);
 };
 const finishDrag=(event:PointerEvent<HTMLButtonElement>)=>{
  const current=drag.current;
  if(!current||current.pointerId!==event.pointerId)return;
  const target=current.moved?dragTarget(event.currentTarget,event.clientX,event.clientY):null;
  clearDrag();
  if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
  if(target&&current.version===assignment.version)reorder(current.sourceId,target);
 };
 const cancelDrag=(event:PointerEvent<HTMLButtonElement>)=>{
  if(drag.current?.pointerId===event.pointerId)clearDrag();
 };
 const columns=[
  {key:"actions",header:"Thao tác",width:"1%",sticky:true,render:(r:Row)=><div className={styles.actionGroup} data-dragging={dragging===r.id||undefined} data-drop-target={dropTarget===r.id||undefined}>
   <button type="button" className={"secondary-btn "+styles.grip} data-checklist-drag-id={r.id}
    aria-label={"Sắp xếp "+r.label} title="Kéo thả đổi thứ tự; dùng phím mũi tên khi tập trung" disabled={rows.length<2}
    onPointerDown={event=>beginDrag(event,r)} onPointerMove={trackDrag} onPointerUp={finishDrag}
    onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag}
    onKeyDown={event=>{
     if(event.key==="Escape"&&drag.current){event.preventDefault();clearDrag();return;}
     if(drag.current||!["ArrowUp","ArrowDown"].includes(event.key))return;
     event.preventDefault();const target=rows[r.order-1+(event.key==="ArrowUp"?-1:1)];
     if(target)reorder(r.id,target.id);
    }}><span aria-hidden="true" className="drag-grip">⠿</span></button>
   <button type="button" className={"secondary-btn "+styles.remove} aria-label={"Gỡ "+r.label} onClick={()=>save(assignment.itemIds.filter(id=>id!==r.id))}>Gỡ</button>
  </div>},
  {key:"name",header:"Checklist Item",render:(r:Row)=>r.label,minWidth:210},
  {key:"order",header:"Thứ tự",render:(r:Row)=>r.order,minWidth:80},
  {key:"mode",header:"Yêu cầu",render:(r:Row)=>modeLabel(r.mode),minWidth:145},
  {key:"status",header:"Trạng thái",render:(r:Row)=>statusLabel(r.status),minWidth:135},
  ...["Created Time","Created By","Last Modified Time","Last Modified By"].map((header,index)=>({key:["createdAt","createdBy","updatedAt","updatedBy"][index],header,render:()=>"—",minWidth:145})),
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
