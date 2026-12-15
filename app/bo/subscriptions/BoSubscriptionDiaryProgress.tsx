"use client";
import {useEffect,useState} from "react";
import {PropertySections} from "@/app/components/workspace-renderer/Properties";
import type {BoField,BoRecord} from "@/lib/bo-registration";
import {BoApiError} from "@/lib/bo-api-error";
import {readSubscriptionDiaryConsumption,type DiaryConsumption} from "@/lib/bo-subscription-contractual-api";

const fields:BoField[]=[{key:"consumedSessions",label:"Số buổi đã học",type:"number",icon:"#",w:140,readonly:true}];
const sections=[{id:"diary-consumption",label:"Tiến độ học tập",fields:["consumedSessions"]}];
type Load={state:"loading"}|{state:"ready";value:DiaryConsumption}|{state:"error";message:string};
export function BoSubscriptionDiaryProgress({record,centerId,subscriptionId}:{record:BoRecord;centerId:string;subscriptionId:string}){
 const [load,setLoad]=useState<Load>({state:"loading"});
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  const ctl=new AbortController();
  queueMicrotask(()=>{if(!ctl.signal.aborted)setLoad({state:"loading"});});
  if(record.id!==subscriptionId||record.centerId!==centerId){
   queueMicrotask(()=>{if(!ctl.signal.aborted)setLoad({state:"error",message:"Gói học không thuộc cơ sở đã xác thực."});});
   return()=>ctl.abort();
  }
  void readSubscriptionDiaryConsumption(subscriptionId,centerId,ctl.signal).then(value=>{
   if(!ctl.signal.aborted)setLoad({state:"ready",value});
  }).catch(cause=>{
   if(!ctl.signal.aborted)setLoad({state:"error",message:cause instanceof BoApiError&&[401,403].includes(cause.status)?"Không đủ quyền xem tiến độ học tập.":"Chưa thể xác minh tiến độ học tập từ Core."});
  });
  return()=>ctl.abort();
 },[record.id,record.centerId,subscriptionId,centerId,revision]);
 if(load.state==="loading")return <p role="status">Đang xác minh số buổi đã học từ Nhật ký…</p>;
 if(load.state==="error")return <p role="alert">{load.message} <button type="button" className="secondary-btn" onClick={()=>setRevision(n=>n+1)}>Thử lại</button></p>;
 if(load.value.status==="UNAVAILABLE")return <p role="status">Chưa có ngày bắt đầu dịch vụ để xác định số buổi đã học.</p>;
 const projection=load.value;
 return <section aria-label="Tiến độ học tập theo Nhật ký" data-pap1351-diary-consumption="">
  <PropertySections variant="detail" fields={fields} record={{...record,consumedSessions:projection.consumedSessions}} sections={sections} canEdit={()=>false}/>
  <p className="v24-audit-empty">Theo Nhật ký thực tế và lịch sử xếp lớp; không phải số buổi còn lại.</p>
  {projection.ambiguous>0||projection.unallocated>0?<p role="status">Nhật ký chưa xác định được gói học: {projection.unallocated}; trùng phạm vi hợp đồng này: {projection.ambiguous}. Các bản ghi chưa xác định không được tính vào số buổi đã học.</p>:null}
 </section>;
}
