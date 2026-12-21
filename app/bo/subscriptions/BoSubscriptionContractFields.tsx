"use client";
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from "react";
import {PropertySections} from "@/app/components/workspace-renderer/Properties";
import {BoValue} from "@/app/bo/components/registration/BoValue";
import {editorPosition,type BoField,type BoRecord} from "@/lib/bo-registration";
import {BoApiError} from "@/lib/bo-api-error";
import {readSubscriptionContractEnd,editSubscriptionContractEnd,assertContractEndReadback,type ContractEndState,type ContractEndEdit} from "@/lib/bo-subscription-contractual-api";

type Section={readonly id:string;readonly label:string;readonly fields:readonly string[];readonly collapsed?:boolean};
type Load={state:"loading"}|{state:"ready";value:ContractEndState}|{state:"error";message:string};
type Attempt={body:ContractEndEdit;key:string};
const day=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const dateField:BoField={key:"end",label:"Ngày kết thúc",type:"date",icon:"▦",w:148};
const timeField:BoField={key:"editedAt",label:"Thời điểm",type:"datetime",icon:"▦",w:170};
const actorLabels={STAFF:"Nhân viên",FOUNDER:"Founder",SYSTEM:"Hệ thống"} as const;

function ContractEditor({anchor,state,subscriptionId,centerId,onClose,onReload}:{anchor:HTMLButtonElement;state:ContractEndState;subscriptionId:string;centerId:string;onClose:()=>void;onReload:(notice:string)=>void}){
 const [date,setDate]=useState(state.contractualEndsOn??"");
 const [reason,setReason]=useState("");
 const [pending,setPending]=useState(false),[feedback,setFeedback]=useState("");
 const [uncertain,setUncertain]=useState(false);
 const attempt=useRef<Attempt|null>(null),fence=useRef(false),alive=useRef(true);
 const panel=useRef<HTMLFormElement>(null),control=useRef<HTMLInputElement>(null);
 const pendingController=useRef<AbortController|null>(null);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;pendingController.current?.abort();};},[]);
 useLayoutEffect(()=>{
  const node=panel.current;
  if(!node)return;
  const position=()=>{if(!anchor.isConnected)return;const pos=editorPosition(anchor.getBoundingClientRect(),node.getBoundingClientRect(),{width:document.documentElement.clientWidth,height:innerHeight});Object.assign(node.style,{left:pos.left+"px",top:pos.top+"px",bottom:"auto",maxHeight:pos.maxHeight+"px"});};
  position();control.current?.focus();
  const resize=new ResizeObserver(position);resize.observe(node);
  window.addEventListener("resize",position);window.addEventListener("scroll",position,true);
  return()=>{resize.disconnect();window.removeEventListener("resize",position);window.removeEventListener("scroll",position,true);if(anchor.isConnected)anchor.focus({preventScroll:true});};
 },[anchor]);
 const save=async()=>{
  if(fence.current||!state.canEdit||state.subscriptionId!==subscriptionId||state.centerId!==centerId)return;
  if(!attempt.current){
   if(!day(date)||date<state.minimumEndDate||date===state.contractualEndsOn||!reason.trim()||reason.trim().length>500){setFeedback("Nhập ngày kết thúc hợp lệ, khác ngày hiện tại, và lý do thay đổi.");return;}
   attempt.current={body:{contractualEndsOn:date,expectedVersion:state.version,reason:reason.trim()},key:crypto.randomUUID()};
  }
  const exact=attempt.current;fence.current=true;setPending(true);setFeedback("");
  const ctl=new AbortController();pendingController.current=ctl;
  let patchAccepted=false;
  try{
   const receipt=await editSubscriptionContractEnd(subscriptionId,centerId,exact.body,exact.key);
   patchAccepted=true;
   if(!alive.current||ctl.signal.aborted)return;
   const current=await readSubscriptionContractEnd(subscriptionId,centerId,ctl.signal);
   assertContractEndReadback(current,receipt);
   if(!alive.current||ctl.signal.aborted)return;
   onReload(current.version===receipt.version?"Đã lưu ngày kết thúc và xác minh lịch sử từ Core.":"Đã ghi nhận thay đổi; Core có phiên bản mới hơn. Đang tải lại gói học.");
  }catch(cause){
   if(!alive.current||ctl.signal.aborted)return;
   if(cause instanceof BoApiError&&[401,403,404,409].includes(cause.status)){
    onReload(cause.status===409?"Core báo xung đột trạng thái hoặc phiên bản. Đang xác minh lại; không ghi đè.":"Quyền hoặc phạm vi gói học đã thay đổi. Đang xác minh lại.");
   }else if(cause instanceof BoApiError&&cause.status===400&&!uncertain&&!patchAccepted){
    attempt.current=null;setFeedback(cause.message);
   }else{
    setUncertain(true);setFeedback("Chưa xác nhận được kết quả. Chỉ thử lại đúng yêu cầu này hoặc đóng để xác minh lại Core.");
   }
  }finally{
   fence.current=false;
   if(alive.current){setPending(false);pendingController.current=null;}
  }
 };
 const close=()=>{if(fence.current)return;if(uncertain)onReload("Đang xác minh trạng thái gói học từ Core.");else onClose();};
 return <form ref={panel} id="popover" className="edit-popover" role="dialog" aria-label="Sửa ngày kết thúc" aria-modal="false" data-pap1352-contract-editor="" onSubmit={event=>{event.preventDefault();void save();}} onKeyDown={event=>{if(event.key==="Escape"){event.stopPropagation();close();}}}>
  <div className="edit-group"><label htmlFor="pap1352-end-date">Ngày kết thúc</label><input ref={control} id="pap1352-end-date" className="edit-input" type="date" required min={state.minimumEndDate} value={date} disabled={pending||uncertain} onChange={event=>setDate(event.target.value)}/></div>
  <div className="edit-group"><label htmlFor="pap1352-end-reason">Lý do thay đổi</label><textarea id="pap1352-end-reason" className="edit-input" required maxLength={500} value={reason} disabled={pending||uncertain} onChange={event=>setReason(event.target.value)}/></div>
  {feedback?<div className="edit-error" role="alert">{feedback}</div>:null}
  <div className="editor-actions"><button type="button" disabled={pending} onClick={close}>Hủy</button><button type="submit" className="save" disabled={pending||(!uncertain&&(!day(date)||date===state.contractualEndsOn||date<state.minimumEndDate||!reason.trim()))}>{pending?"Đang xác minh…":uncertain?"Thử lại yêu cầu":"Lưu"}</button></div>
 </form>;
}

export function BoSubscriptionContractFields({record,fields,sections,centerId,subscriptionId,history,onReload}:{record:BoRecord;fields:readonly BoField[];sections:readonly Section[];centerId:string;subscriptionId:string;history:boolean;onReload:(notice:string)=>void}){
 const [load,setLoad]=useState<Load>({state:"loading"}),[revision,setRevision]=useState(0);
 const [anchor,setAnchor]=useState<HTMLButtonElement|null>(null);
 const close=useCallback(()=>setAnchor(null),[]);
 useEffect(()=>{
  const ctl=new AbortController();
  queueMicrotask(()=>{if(!ctl.signal.aborted){setLoad({state:"loading"});setAnchor(null);}});
  if(record.id!==subscriptionId||record.centerId!==centerId){
   queueMicrotask(()=>{if(!ctl.signal.aborted)setLoad({state:"error",message:"Gói học không thuộc cơ sở đã xác thực."});});
   return()=>ctl.abort();
  }
  void readSubscriptionContractEnd(subscriptionId,centerId,ctl.signal).then(value=>{
   if(!ctl.signal.aborted)setLoad({state:"ready",value});
  }).catch(cause=>{
   if(!ctl.signal.aborted)setLoad({state:"error",message:cause instanceof BoApiError&&[401,403].includes(cause.status)?"Không đủ quyền xem lịch sử ngày kết thúc.":"Chưa xác minh được dữ liệu hợp đồng từ Core."});
  });
  return()=>ctl.abort();
 },[record.id,record.centerId,record.version,record.end,subscriptionId,centerId,revision]);
 const state=load.state==="ready"?load.value:null;
 const attested=!!state&&state.version===record.version&&state.contractualEndsOn===(record.end||null)&&record.id===subscriptionId&&record.centerId===centerId;
 const editable=!history&&attested&&state.canEdit;
 return <>
  <PropertySections variant="detail" fields={fields} record={record} sections={sections} canEdit={field=>editable&&field.key==="end"} onEdit={(field,button)=>{if(editable&&field.key==="end")setAnchor(button);}}/>
  {load.state==="loading"?<p role="status">Đang xác minh hợp đồng từ Core…</p>:load.state==="error"?<p role="alert">{load.message} <button className="secondary-btn" type="button" onClick={()=>setRevision(n=>n+1)}>Thử lại</button></p>:!attested?<p role="alert">Hợp đồng đã thay đổi. <button type="button" className="secondary-btn" onClick={()=>onReload("Đang tải lại gói học.")}>Tải lại gói học</button></p>:null}
  {history&&attested&&state?<section className="v24-prop-section" aria-label="Lịch sử ngày kết thúc" data-pap1352-contract-history="">
   <div className="v24-section-heading"><h4>Lịch sử ngày kết thúc</h4></div>
   {state.history.length===0?<p className="v24-audit-empty" role="status">Chưa có thay đổi ngày kết thúc được xác minh.</p>:<div className="table-scroll"><table><thead><tr><th scope="col">Thời điểm</th><th scope="col">Ngày cũ</th><th scope="col">Ngày mới</th><th scope="col">Người thực hiện</th><th scope="col">Lý do</th></tr></thead><tbody>{state.history.map(event=><tr key={event.version}><td><BoValue field={timeField} value={event.editedAt}/></td><td><BoValue field={dateField} value={event.previousContractualEndsOn}/></td><td><BoValue field={dateField} value={event.contractualEndsOn}/></td><td>{actorLabels[event.actorLabel]}</td><td>{event.reason??"Chỉ người có quyền chỉnh sửa được xem lý do"}</td></tr>)}</tbody></table></div>}
   {state.historyTruncated?<p role="status">Hiển thị 50 thay đổi gần nhất.</p>:null}
  </section>:null}
  {anchor&&editable&&state?<ContractEditor anchor={anchor} state={state} subscriptionId={subscriptionId} centerId={centerId} onClose={close} onReload={onReload}/>:null}
 </>;
}
