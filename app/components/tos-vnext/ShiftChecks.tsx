"use client";
import {useRef,useState} from "react";
import StationChecklist from "./StationChecklist";
import type {Live} from "@/lib/shift-lead-live";
import {TosVNextButton,TosVNextHeading} from "../tos-ds";
import css from "./shift-lead-workspace.module.css";

type Props = {sample:true;locked:boolean} | {sample:false;live:Live|null;locked:boolean};
type Row={name:string;info:string;ok:boolean;details?:string[];manual?:boolean};
export default function ShiftChecks(props:Props){
 if(!props.sample){
  if(!props.live)return <TosVNextButton variant="secondary" onClick={()=>window.location.reload()}>Tải lại trạng thái ca</TosVNextButton>;
  return <StationChecklist live={props.live} locked={props.locked}/>;
 }
 return <PreviewChecks {...props}/>;
}
function PreviewChecks(props:Props){
 const dialog=useRef<HTMLDialogElement>(null);
 const [closing,setClosing]=useState(false);
 const [uniform,setUniform]=useState(false);
 const [opened,setOpened]=useState(false);
 const [closed,setClosed]=useState(false);
 const [scenario,setScenario]=useState("pending");
 const [message,setMessage]=useState("");
 const live=props.sample?null:props.live;
 const classes=live?.classes?.occurrences;
 const visits=live?.reception?.activeVisits;
 const pending=scenario==="pending";
 const unavailable=scenario==="unknown";
 const system=(name:string,count:string,missing:string[],observed?:string[]):Row=>{
   if(!props.sample)return {name,ok:false,info:"Chưa xác minh đủ phạm vi ca",details:observed};
   if(unavailable)return {name,ok:false,info:"Không tải được dữ liệu. Hãy thử lại."};
   const details=pending?missing:[];
   return {name,ok:!details.length,info:count,details};
 };
 const classNotes=classes?.filter(c=>closing?!c.dayStatus?.closedAt:!c.dayStatus?.openedAt).map(c=>c.operationalName);
 const rows:Row[]=closing?[
  system("Tất cả lớp đã đóng",pending?"2/3 lớp":"3/3 lớp",["Piano 1"],classNotes),
  system("Học viên đã checkout",pending?"17/18 học viên":"18/18 học viên",["Minh Anh (mẫu)"],visits&&Object.values(visits).map(v=>v.displayName)),
  system("Nhân sự đã checkout",pending?"3/4 nhân sự":"4/4 nhân sự",["Thanh Bình (mẫu)"])
 ]:[
  system("Các lớp đến giờ đã mở",pending?"2/3 lớp":"3/3 lớp",["Art 1"],classNotes),
  system("Nhân sự đã check-in","4/4 nhân sự",[]),
  {name:"Nhân sự mặc đúng đồng phục",info:"Trạm Trưởng kiểm tra trực tiếp",ok:uniform,manual:true}
 ];
 const final=closing?closed:opened;
 const title=closing?"Đóng ca":"Mở ca";
 function show(end:boolean){
  if(end!==closing)setScenario("pending");setClosing(end);setMessage("");dialog.current?.showModal();
 }
 function confirm(){
  if(props.locked||final)return setMessage("Ca đã xác nhận hoặc đang cập nhật.");
  if(!props.sample)return setMessage("Chưa có xác nhận toàn ca từ Core. Chưa ghi thay đổi.");
  if(closing&&!opened)return setMessage("Cần xác nhận mở ca trước.");
  const missing=rows.filter(r=>!r.ok);
  if(missing.length)return setMessage("Còn "+missing.length+" mục chưa đạt. Kiểm tra các mục bên dưới.");
  if(closing)setClosed(true);else{setOpened(true);setScenario("pending")}
  setMessage(closing?"Đã xác nhận đóng ca mẫu. Trạm Trưởng checkout sau cùng.":"Đã xác nhận mở ca mẫu.");
 }
 const phase=closed?"closed":opened?"close":"open";
 return <>
  <TosVNextButton variant={phase==="open"?"primary":"secondary"} className={`${css.headerShiftAction} ${phase==="open"?css.breathing:""}`} data-shift-phase={phase} aria-haspopup="dialog" title={props.sample?undefined:"Đối chiếu: chưa có trạng thái mở/đóng toàn ca từ Core"} onClick={()=>show(phase!=="open")}>{phase==="closed"?"Đã đóng ca":phase==="close"?"Đóng ca":"Mở ca"}</TosVNextButton>
  <dialog ref={dialog} aria-label={title} className={css.checkSheet}>
   <div className={css.top}><TosVNextHeading title={title} meta={rows.filter(r=>final||r.ok).length+"/"+rows.length+" mục đạt"}/>
   <TosVNextButton variant="secondary" onClick={()=>dialog.current?.close()}>Đóng</TosVNextButton></div>
   <div className={css.body}>
    <p>{closing?"Trạm Trưởng checkout sau cùng. Không tính nhân sự và học viên của ca kế tiếp.":"Chỉ tính lớp đã đến giờ mở trong ca."}</p>
    {props.sample&&!final&&!props.locked&&<label>Dữ liệu mẫu<select value={scenario} onChange={e=>{setScenario(e.target.value);setMessage("")}}>
     <option value="pending">Còn việc cần xử lý</option><option value="ready">Đủ điều kiện hệ thống</option><option value="unknown">Mất kết nối</option>
    </select></label>}
    {!props.sample&&<><p role="status">Danh sách trong ngày chỉ để đối chiếu. Chưa có dữ liệu tổng hợp và trạng thái mở/đóng toàn ca từ Core.</p><div className={css.reviewPhases} aria-label="Đối chiếu checklist"><TosVNextButton variant={!closing?"primary":"secondary"} aria-pressed={!closing} onClick={()=>{setClosing(false);setMessage("")}}>Xem mở ca</TosVNextButton><TosVNextButton variant={closing?"primary":"secondary"} aria-pressed={closing} onClick={()=>{setClosing(true);setMessage("")}}>Xem đóng ca</TosVNextButton></div></>}
    {message&&<p role="status">{message}</p>}
    {rows.map(r=><section key={r.name} className={css.checkRow}>
     <label><input type="checkbox" checked={final||r.ok} disabled={!r.manual||props.locked||final} onChange={e=>{setUniform(e.target.checked);setMessage("")}}/> <strong>{r.name}</strong></label>
     <small>{final?"Đã xác nhận trong ca mẫu":r.info}</small>
     {!final&&!!r.details?.length&&<details><summary>{props.sample?"Chưa hoàn tất":"Cần đối chiếu trong ngày"} ({r.details.length})</summary><ul>{r.details.map((s,i)=><li key={i}>{s}</li>)}</ul></details>}
    </section>)}
   </div>
   {!final&&<footer><TosVNextButton onClick={confirm}>Xác nhận {closing?"đóng":"mở"} ca</TosVNextButton></footer>}
  </dialog>
 </>
}
