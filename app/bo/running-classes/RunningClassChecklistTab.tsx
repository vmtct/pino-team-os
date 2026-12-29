"use client";
// PAP-2439 / PAP-759: native Running Class full-detail tab, local review adapter.
import {Suspense,useEffect,useId,useLayoutEffect,useRef,useState,type PointerEvent} from "react";
import {reorderChecklistItems} from "./checklist-reorder";
import styles from "./RunningClassChecklistTab.module.css";
import {BusinessDataGrid} from "@/app/components/workspace-renderer/Slots";
import type {ChecklistAssignmentReview} from "./checklist-assignment-review";
import type {ChecklistItem,ChecklistAssignment} from "@/lib/pap2439-checklist-fixture";
import {parseAssignmentConfiguration,type AssignmentConfiguration,type ClassScope} from "@/lib/checklist-configuration-contract";
import {assignmentPresentation,saveVerifiedAssignment,type AssignmentPorts} from "@/lib/checklist-assignment-runtime";

type Row=ChecklistItem&{order:number};
const modeLabel=(mode:ChecklistItem["mode"])=>mode==="CHECK_PHOTO"?"Checkbox + ảnh":"Checkbox";
const statusLabel=(status:ChecklistItem["status"])=>status==="PUBLISHED"?"Đã xuất bản":status==="RETIRED"?"Ngừng sử dụng":"Nháp";
export function RunningClassChecklistTab({classId,review}:{classId:string;review:ChecklistAssignmentReview}){
 const [assignment,setAssignment]=useState(()=>review.read(classId)),[error,setError]=useState("");
 return <RunningClassChecklistFields assignment={assignment} catalog={review.catalog} sample writable busy={false} error={error} onSave={ids=>{try{setAssignment(review.save(classId,ids,assignment.version));setError("");return true;}catch{setAssignment(review.read(classId));setError("Yêu cầu không còn hợp lệ hoặc dữ liệu đã thay đổi. Kiểm tra lại.");return false;}}}/>;
}
type FieldsProps={closing?:boolean;assignment:ChecklistAssignment;catalog:readonly ChecklistItem[];sample:boolean;writable:boolean;busy:boolean;error:string;onSave:(ids:readonly string[])=>boolean|Promise<boolean>;copyPanel?:React.ReactNode};
export function RunningClassChecklistFields({closing=false,assignment,catalog,sample,writable,busy,error,onSave,copyPanel}:FieldsProps){
 const [candidate,setCandidate]=useState("");
 const pending=useRef(false);
 const [saving,setSaving]=useState(false);
 const disabled=!writable||busy||saving;
 const [query,setQuery]=useState(""),[open,setOpen]=useState(false),[active,setActive]=useState(0);
 const [bulkOpen,setBulkOpen]=useState(false),[bulkSelected,setBulkSelected]=useState<readonly string[]>([]);
 const inputId=useId()+"-checklist-item";
 const listId=inputId+"-options";
 const sectionRef=useRef<HTMLElement>(null);
 const searchInputRef=useRef<HTMLInputElement>(null);
 const drag=useRef<{sourceId:string;kind:"pointer"|"touch";id:number;handle:HTMLButtonElement;startX:number;startY:number;version:number;moved:boolean}|null>(null);
 const [dragging,setDragging]=useState<string|null>(null),[dropTarget,setDropTarget]=useState<string|null>(null);
 const norm=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/Đ/g,"D").toLowerCase().trim();
 const available=catalog.filter(item=>item.status==="PUBLISHED"&&!assignment.itemIds.includes(item.id));
 const selected=available.find(item=>item.id===candidate);
 const results=available.filter(item=>norm(item.label+" "+modeLabel(item.mode)).includes(norm(query)));
 const visible=open&&!selected&&!disabled;
 const activeIndex=Math.min(active,Math.max(0,results.length-1));
 const choose=(item:ChecklistItem)=>{setCandidate(item.id);setQuery("");setOpen(false);setActive(0);};
 const rows:Row[]=assignment.itemIds.flatMap((id,index)=>{const item=catalog.find(row=>row.id===id);return item?[{...item,order:index+1}]:[];});
 const save=(ids:readonly string[])=>{
  if(disabled||pending.current)return;
  const reset=()=>{setCandidate("");setQuery("");setOpen(false);setActive(0);setBulkSelected([]);queueMicrotask(()=>searchInputRef.current?.focus({preventScroll:true}));};
  const result=onSave(ids);
  if(typeof result==="boolean"){if(result)reset();return;}
  pending.current=true;setSaving(true);
  void result.then(ok=>{if(ok)reset();}).catch(()=>{/* Caller retains authoritative state and reports failure. */}).finally(()=>{pending.current=false;setSaving(false);});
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
 const startDrag=(handle:HTMLButtonElement,sourceId:string,kind:"pointer"|"touch",id:number,x:number,y:number)=>{
  handle.focus({preventScroll:true});
  drag.current={sourceId,kind,id,handle,startX:x,startY:y,version:assignment.version,moved:false};
 };
 const updateDrag=(kind:"pointer"|"touch",id:number,x:number,y:number)=>{
  const current=drag.current;
  if(!current||current.kind!==kind||current.id!==id)return;
  if(!current.moved&&Math.hypot(x-current.startX,y-current.startY)<5)return;
  current.moved=true;setDragging(current.sourceId);
  const target=dragTarget(current.handle,x,y);
  setDropTarget(target!==current.sourceId?target:null);
 };
 const completeDrag=(kind:"pointer"|"touch",id:number,x:number,y:number)=>{
  const current=drag.current;
  if(!current||current.kind!==kind||current.id!==id)return;
  const target=current.moved?dragTarget(current.handle,x,y):null;
  clearDrag();
  if(target&&current.version===assignment.version)reorder(current.sourceId,target);
 };
 const beginDrag=(event:PointerEvent<HTMLButtonElement>,row:Row)=>{
  if(disabled||event.pointerType==="touch"||event.button!==0||!event.isPrimary||drag.current||rows.length<2)return;
  event.preventDefault();
  event.currentTarget.setPointerCapture(event.pointerId);
  startDrag(event.currentTarget,row.id,"pointer",event.pointerId,event.clientX,event.clientY);
 };
 const trackDrag=(event:PointerEvent<HTMLButtonElement>)=>{
  if(event.pointerType!=="touch")updateDrag("pointer",event.pointerId,event.clientX,event.clientY);
 };
 const finishDrag=(event:PointerEvent<HTMLButtonElement>)=>{
  if(event.pointerType==="touch")return;
  completeDrag("pointer",event.pointerId,event.clientX,event.clientY);
  if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
 };
 const cancelDrag=(event:PointerEvent<HTMLButtonElement>)=>{
  if(drag.current?.kind==="pointer"&&drag.current.id===event.pointerId)clearDrag();
 };
 // The canonical DS owns appearance. Non-passive native touch handlers are
 // installed only on this checklist section; normal scrolling remains intact.
 // Rebind after render so the completion handler always sees current CAS state.
 useEffect(()=>{
  const root=sectionRef.current;
  if(!root)return;
  const findTouch=(event:TouchEvent,id:number)=>Array.from(event.changedTouches).find(t=>t.identifier===id);
  const start=(event:TouchEvent)=>{
   if(drag.current?.kind==="touch"&&event.touches.length!==1){clearDrag();return;}
   if(disabled||drag.current||event.touches.length!==1||rows.length<2||!event.cancelable)return;
   const handle=event.target instanceof Element?event.target.closest<HTMLButtonElement>("button[data-checklist-drag-id]"):null;
   const t=event.changedTouches[0],sourceId=handle?.dataset.checklistDragId;
   if(!handle||handle.disabled||!root.contains(handle)||!sourceId||!t)return;
   event.preventDefault();
   startDrag(handle,sourceId,"touch",t.identifier,t.clientX,t.clientY);
  };
  const move=(event:TouchEvent)=>{
   const current=drag.current;
   if(current?.kind!=="touch")return;
   if(event.touches.length!==1||!event.cancelable){clearDrag();return;}
   const t=findTouch(event,current.id);
   if(!t)return;
   event.preventDefault();updateDrag("touch",t.identifier,t.clientX,t.clientY);
  };
  const end=(event:TouchEvent)=>{
   const current=drag.current;
   if(current?.kind!=="touch")return;
   const t=findTouch(event,current.id);
   if(!t)return;
   if(event.cancelable)event.preventDefault();
   completeDrag("touch",t.identifier,t.clientX,t.clientY);
  };
  const cancel=()=>{if(drag.current?.kind==="touch")clearDrag();};
  const options={passive:false};
  root.addEventListener("touchstart",start,options);
  root.addEventListener("touchmove",move,options);
  root.addEventListener("touchend",end,options);
  root.addEventListener("touchcancel",cancel,options);
  return ()=>{
   root.removeEventListener("touchstart",start);
   root.removeEventListener("touchmove",move);
   root.removeEventListener("touchend",end);
   root.removeEventListener("touchcancel",cancel);
  };
 });
 const columns=[
  {key:"actions",header:"Thao tác",width:"1%",sticky:true,render:(r:Row)=><div className={"property-item "+styles.actionGroup+(dropTarget===r.id?" drag-hover":"")} data-dragging={dragging===r.id||undefined} data-drop-target={dropTarget===r.id||undefined}>
   <button type="button" className={styles.grip} data-checklist-drag-id={r.id}
    aria-label={"Sắp xếp "+r.label} title="Kéo thả đổi thứ tự; dùng phím mũi tên khi tập trung" disabled={disabled||rows.length<2}
    onPointerDown={event=>beginDrag(event,r)} onPointerMove={trackDrag} onPointerUp={finishDrag}
    onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag}
    onKeyDown={event=>{
     if(event.key==="Escape"&&drag.current){event.preventDefault();clearDrag();return;}
     if(drag.current||!["ArrowUp","ArrowDown"].includes(event.key))return;
     event.preventDefault();const target=rows[r.order-1+(event.key==="ArrowUp"?-1:1)];
     if(target)reorder(r.id,target.id);
    }}><span aria-hidden="true" className="drag-grip">⠿</span></button>
   <button type="button" className={styles.remove} aria-label={"Gỡ "+r.label} disabled={disabled} onClick={()=>save(assignment.itemIds.filter(id=>id!==r.id))}>Gỡ</button>
  </div>},
  {key:"name",header:"Checklist Item",render:(r:Row)=>r.label,minWidth:210},
  {key:"order",header:"Thứ tự",render:(r:Row)=>r.order,minWidth:80},
  {key:"mode",header:"Yêu cầu",render:(r:Row)=>modeLabel(r.mode),minWidth:145},
  {key:"status",header:"Trạng thái",render:(r:Row)=>statusLabel(r.status),minWidth:135},
  ...["Created Time","Created By","Last Modified Time","Last Modified By"].map((header,index)=>({key:["createdAt","createdBy","updatedAt","updatedBy"][index],header,render:()=>"—",minWidth:145})),
 ];
 return <section ref={sectionRef} className="v24-prop-section" aria-label="Checklist của Running Class">
  <div className="v24-section-heading"><h4>Checklist</h4></div>
  <p role="status">{sample?"M1 · Dữ liệu mô phỏng. ":""}{closing?"Áp dụng khi kết thúc từng buổi học.":"Các yêu cầu áp dụng cho mọi buổi chưa mở của lớp."}</p>
  <div className={styles.assignmentForm}><label className="pds-property-label" htmlFor={inputId}>Checklist Item</label><div className={styles.assignmentBar}>
   <div className={styles.field} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setOpen(false);}}>

    <input ref={searchInputRef} id={inputId} className="edit-input edit-search" type="search" role="combobox" autoComplete="off"
     aria-autocomplete="list" aria-haspopup="listbox" aria-expanded={visible} aria-controls={visible?listId:undefined}
     aria-activedescendant={visible&&results.length?listId+"-"+activeIndex:undefined}
     placeholder="Tìm Checklist Item..." disabled={disabled} value={selected?.label??query}
     onFocus={()=>{if(!disabled&&!selected)setOpen(true);}} onChange={event=>{setCandidate("");setQuery(event.target.value);setActive(0);setOpen(true);}}
     onKeyDown={event=>{if(disabled)return;if(event.key==="Escape"){setOpen(false);return;}if(event.key==="ArrowDown"&&!visible&&!selected){event.preventDefault();setOpen(true);setActive(0);return;}if(!visible||!results.length)return;if(event.key==="ArrowDown"){event.preventDefault();setActive((activeIndex+1)%results.length);}else if(event.key==="ArrowUp"){event.preventDefault();setActive((activeIndex+results.length-1)%results.length);}else if(event.key==="Enter"){event.preventDefault();choose(results[activeIndex]!);}}}/>
    {visible&&<div id={listId} role="listbox" aria-label="Checklist Item khả dụng" className={"option-list "+styles.results}>
      {results.length?results.map((item,index)=><button id={listId+"-"+index} type="button" role="option" tabIndex={-1} aria-selected={activeIndex===index} aria-pressed={activeIndex===index} className={"option-item "+styles.option} key={item.id} onMouseDown={event=>event.preventDefault()} onClick={()=>choose(item)}><span>{item.label}</span><small className="datatag tag-blue">{modeLabel(item.mode)}</small></button>):<p role="status">{available.length?"Không tìm thấy yêu cầu phù hợp.":"Đã gán tất cả Checklist Item đã xuất bản."}</p>}
    </div>}
   </div>
   <button type="button" className={"primary-btn "+styles.addAction} disabled={disabled||!selected} onClick={()=>save([...assignment.itemIds,candidate])}>＋ Thêm yêu cầu</button>
  </div>
  {writable&&available.length>1&&<div className={styles.bulkBox}>
   <div className={styles.bulkHeader}>
    <button type="button" className="secondary-btn" disabled={disabled} aria-expanded={bulkOpen} onClick={()=>{setBulkOpen(v=>!v);if(bulkOpen)setBulkSelected([]);}}>
     {bulkOpen?"Ẩn chọn nhiều":"Chọn nhiều ("+available.length+")"}
    </button>
    {bulkOpen&&<>
     <button type="button" className="secondary-btn" disabled={disabled} onClick={()=>setBulkSelected(bulkSelected.length===available.length?[]:available.map(i=>i.id))}>
      {bulkSelected.length===available.length?"Bỏ chọn tất cả":"Chọn tất cả"}
     </button>
     <button type="button" className="primary-btn" disabled={disabled||bulkSelected.length===0} onClick={()=>{const valid=available.filter(i=>bulkSelected.includes(i.id)).map(i=>i.id);if(valid.length)save([...assignment.itemIds,...valid]);}}>
      ＋ Thêm {bulkSelected.length||""} yêu cầu đã chọn
     </button>
    </>}
   </div>
   {bulkOpen&&<div className={styles.bulkList} role="group" aria-label="Chọn nhiều Checklist Item">
    {available.map(item=>{
     const checked=bulkSelected.includes(item.id);
     return <label key={item.id} className={"option-item "+styles.option+" "+styles.bulkItem}>
      <input type="checkbox" disabled={disabled} checked={checked} onChange={()=>setBulkSelected(prev=>prev.includes(item.id)?prev.filter(id=>id!==item.id):[...prev,item.id])}/>
      <span>{item.label}</span>
      <small className="datatag tag-blue">{modeLabel(item.mode)}</small>
     </label>;
    })}
   </div>}
  </div>}
  {copyPanel}
  </div>
  {error&&<p role="alert">{error}</p>}
  <Suspense fallback={<p role="status">Đang tải Checklist…</p>}><BusinessDataGrid caption={closing?"Yêu cầu đóng lớp":"Yêu cầu mở lớp"} rows={rows} columns={columns} rowKey={row=>row.id} showToolbar={false} emptyTitle="Chưa có yêu cầu" emptyMessage="Thêm Checklist Item đã xuất bản từ danh mục HO."/></Suspense>
 </section>;
}

/** Caller provides the actual scoped configuration and authorized command
 * ports. A refresh epoch changes only on a newly verified provider read. */
type RuntimeProps={closing?:boolean;scope:ClassScope;configuration:unknown;refreshEpoch:number;writable:boolean;ports:AssignmentPorts;onVerified:(value:AssignmentConfiguration)=>void;actorId?:string};
export function RuntimeRunningClassChecklistTab(props:RuntimeProps){
 let verified:AssignmentConfiguration;
 try{verified=parseAssignmentConfiguration(props.configuration,props.scope);}catch{return <p role="alert">Chưa xác minh được Checklist của lớp.</p>;}
 return <RuntimeAssignmentSession key={JSON.stringify([props.scope,props.refreshEpoch,verified,props.writable])} {...props} configuration={verified}/>;
}
function RuntimeAssignmentSession({closing=false,scope,configuration,writable,ports,onVerified,actorId}:Omit<RuntimeProps,"configuration">&{configuration:AssignmentConfiguration}){
 const [current,setCurrent]=useState(configuration),[busy,setBusy]=useState(false),[error,setError]=useState(""),[blocked,setBlocked]=useState(false);
 const [copyOpen,setCopyOpen]=useState(false),[copyLoading,setCopyLoading]=useState(false),[copyError,setCopyError]=useState(""),[sourceClasses,setSourceClasses]=useState<{id:string;name:string}[]>([]),[sourceClassId,setSourceClassId]=useState("");
 const lifecycle=useRef<AbortController|null>(null),lock=useRef(false);
 useLayoutEffect(()=>{const controller=new AbortController();lifecycle.current=controller;return()=>{controller.abort();lifecycle.current=null;};},[]);
 const view=assignmentPresentation(current,scope);
 const save=async(ids:readonly string[])=>{
  const signal=lifecycle.current?.signal;
  if(!signal||signal.aborted||!writable||blocked||lock.current)return false;
  lock.current=true;setBusy(true);setError("");
  try{
   const verified=await saveVerifiedAssignment(scope,current,ids,ports,signal);
   signal.throwIfAborted();
   setCurrent(verified);onVerified(verified);
   return true;
  }catch{
   if(!signal.aborted){setBlocked(true);setError("Chưa xác minh được kết quả lưu. Tải lại dữ liệu trước khi thử lại.");}
   return false;
  }finally{lock.current=false;if(!signal.aborted)setBusy(false);}
 };
 const toggleCopy=async()=>{
  if(copyOpen){setCopyOpen(false);setCopyError("");return;}
  setCopyOpen(true);setCopyError("");
  if(sourceClasses.length>0)return;
  const signal=lifecycle.current?.signal;
  if(!signal||signal.aborted)return;
  setCopyLoading(true);
  try{
   const res=await fetch("/api/bo/delivery/bootstrap-state?centerId="+encodeURIComponent(scope.centerId),{method:"GET",credentials:"same-origin",cache:"no-store",signal});
   if(!res.ok)throw Error("Không tải được danh sách lớp trong cơ sở.");
   const json=await res.json() as {data?:{runningClasses?:{id?:unknown;operationalName?:unknown;centerId?:unknown}[]}};
   const rows=(json.data?.runningClasses??[]).filter(r=>r&&typeof r.id==="string"&&typeof r.operationalName==="string"&&r.centerId===scope.centerId&&r.id!==scope.runningClassId).map(r=>({id:r.id as string,name:r.operationalName as string})).sort((a,b)=>a.name.localeCompare(b.name,"vi"));
   if(!signal.aborted){setSourceClasses(rows);setSourceClassId(rows[0]?.id??"");}
  }catch(e){
   if(!signal.aborted)setCopyError(e instanceof Error?e.message:"Không tải được danh sách lớp.");
  }finally{if(!signal.aborted)setCopyLoading(false);}
 };
 const applyCopy=async()=>{
  if(!sourceClassId||!actorId||busy||blocked||copyLoading)return;
  const signal=lifecycle.current?.signal;
  if(!signal||signal.aborted)return;
  setCopyLoading(true);setCopyError("");
  try{
   const headers:Record<string,string>={accept:"application/json","x-pino-expected-checklist-principal":actorId};
   if(closing)headers["x-pino-checklist-phase"]="CLOSING";
   const res=await fetch("/api/bo/delivery/running-classes/"+encodeURIComponent(sourceClassId)+"/checklist?centerId="+encodeURIComponent(scope.centerId),{method:"GET",credentials:"same-origin",cache:"no-store",headers,signal});
   if(!res.ok)throw Error("Không đọc được Checklist của lớp nguồn.");
   const json=await res.json() as {data?:{assignment?:{itemIds?:unknown}}};
   const sourceIds=Array.isArray(json.data?.assignment?.itemIds)?(json.data!.assignment!.itemIds as unknown[]).filter((x):x is string=>typeof x==="string"):[];
   const published=new Set(current.catalog.filter(i=>i.status==="PUBLISHED").map(i=>i.itemId));
   const existing=new Set(current.assignment.itemIds);
   const toAdd=sourceIds.filter(id=>published.has(id)&&!existing.has(id));
   if(!toAdd.length){setCopyError("Lớp nguồn không có yêu cầu mới nào chưa gắn.");return;}
   const ok=await save([...current.assignment.itemIds,...toAdd]);
   if(ok&&!signal.aborted){setCopyOpen(false);setCopyError("");}
  }catch(e){
   if(!signal.aborted)setCopyError(e instanceof Error?e.message:"Không sao chép được Checklist.");
  }finally{if(!signal.aborted)setCopyLoading(false);}
 };
 const copyPanel=writable&&actorId?<div className={styles.bulkBox}>
  <div className={styles.bulkHeader}>
   <button type="button" className="secondary-btn" disabled={busy||blocked||copyLoading} aria-expanded={copyOpen} onClick={()=>{void toggleCopy();}}>
    {copyOpen?"Ẩn sao chép từ lớp khác":"Sao chép từ lớp khác"}
   </button>
   {copyOpen&&sourceClasses.length>0&&<>
    <select aria-label="Chọn lớp nguồn" className="edit-input" disabled={busy||blocked||copyLoading} value={sourceClassId} onChange={e=>setSourceClassId(e.target.value)}>
     {sourceClasses.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
    <button type="button" className="primary-btn" disabled={busy||blocked||copyLoading||!sourceClassId} onClick={()=>{void applyCopy();}}>
     {copyLoading?"Đang sao chép…":"Áp dụng sao chép"}
    </button>
   </>}
  </div>
  {copyOpen&&copyLoading&&sourceClasses.length===0&&<p role="status">Đang tải danh sách lớp…</p>}
  {copyOpen&&!copyLoading&&sourceClasses.length===0&&!copyError&&<p role="status">Không có lớp khác trong cơ sở.</p>}
  {copyOpen&&copyError&&<p role="alert">{copyError}</p>}
 </div>:null;
 return <RunningClassChecklistFields closing={closing} assignment={view.assignment} catalog={view.catalog} sample={false} writable={writable&&!blocked} busy={busy} error={error} onSave={save} copyPanel={copyPanel}/>;
}
