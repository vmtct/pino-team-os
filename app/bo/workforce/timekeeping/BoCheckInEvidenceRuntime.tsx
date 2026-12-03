"use client";
import {useState} from "react";
import {PayrollDsaReadTable} from "../../payroll-periods/PayrollNativeTable";
import {BoQuickView} from "@/app/bo/components/registration/BoQuickView";
import {DetailFrame} from "@/app/components/workspace-renderer/DetailFrame";
import {PropertySections} from "@/app/components/workspace-renderer/Properties";
import {checkInEvidenceModule} from "./check-in-evidence-presentation";
import {runtimeEvidenceRecord,selectedRuntimeEvidence,runtimeEvidenceMediaPath,type RuntimeEvidencePage,type RuntimeEvidenceRow} from "./check-in-evidence-runtime-presentation";
type Selection={id:string;surface:"drawer"|"detail";tab:"detail"|"photo"|"history"};
const fields=checkInEvidenceModule.fields;
function PhotoPhase({row,centerId,phase}:{row:RuntimeEvidenceRow;centerId:string;phase:"CHECK_IN"|"CHECK_OUT"}){
 const [show,setShow]=useState(false),[failed,setFailed]=useState(false);
 const checkout=phase==="CHECK_OUT",receipt=checkout?row.checkoutEvidence:row;
 const label=checkout?"Check-out":"Check-in";
 const boundAt=checkout?row.checkoutEvidence?.boundAt:row.checkInBoundAt;
 const path=runtimeEvidenceMediaPath(row,centerId,phase);
 return <section><h3>Ảnh bằng chứng {label}</h3>{receipt?<><p>{receipt.evidence}</p>{receipt.missingReason&&<p>{receipt.missingReason}</p>}{boundAt&&<p>Ghi nhận bằng chứng: {boundAt}</p>}</>:<p>{row.recorded.checkOutAt===null?"Chưa Check-out":"Chưa có dữ liệu bằng chứng Check-out"}</p>}{path&&(failed?<p role="alert">Không thể xác minh hoặc tải ảnh.</p>:show?<a href={path} target="_blank" rel="noopener noreferrer">
{/* eslint-disable-next-line @next/next/no-img-element -- private authenticated media must not use image optimization or caching */}
<img src={path} alt={"Ảnh bằng chứng "+label} onError={()=>setFailed(true)} style={{maxWidth:"100%",height:"auto"}}/></a>:<button type="button" className="secondary-btn" onClick={()=>setShow(true)}>Xem ảnh</button>)}</section>;
}
function Photo({row,centerId}:{row:RuntimeEvidenceRow;centerId:string}){
 return <><PhotoPhase key={row.id+":CHECK_IN:"+row.state+":"+row.checkInBoundAt} row={row} centerId={centerId} phase="CHECK_IN"/><PhotoPhase key={row.id+":CHECK_OUT:"+row.checkoutEvidence?.state+":"+row.checkoutEvidence?.boundAt} row={row} centerId={centerId} phase="CHECK_OUT"/></>;
}
/** Host owns authenticated fetch, selection, route and server paging. No fixture fallback. */
export function BoCheckInEvidenceRuntime({data,centerId,loadState,page,pageSize,selection,onSelect,onPageChange,onPageSizeChange,onReset,onBack}:{data:RuntimeEvidencePage|null;centerId:string;loadState:"loading"|"ready"|"error";page:number;pageSize:number;selection:Selection|null;onSelect:(s:Selection|null)=>void;onPageChange:(n:number)=>void;onPageSizeChange:(n:number)=>void;onReset:()=>void;onBack:()=>void}){
 const valid=loadState==="ready"&&data!==null&&Number.isInteger(pageSize)&&pageSize>=1&&pageSize<=25&&data.rows.length<=pageSize&&data.rows.every(row=>row.centerId===centerId)&&new Set(data.rows.map(r=>r.id)).size===data.rows.length;
 const shown=valid?data:null,selected=selectedRuntimeEvidence(shown,centerId,selection?.id??null);
 const record=selected?runtimeEvidenceRecord(selected):null;
 const photo=selected?<Photo key={selected.centerId+":"+selected.id+":"+selected.state} row={selected} centerId={centerId}/>:null;
 if(selection?.surface==="detail"&&selected&&record)return <DetailFrame title={record.name} subtitle={selected.workDate} tabs={[{id:"detail",label:"Thông tin"},{id:"photo",label:"Ảnh bằng chứng"},{id:"history",label:"Lịch sử"}]} selected={selection.tab} onSelect={tab=>{if(tab==="detail"||tab==="photo"||tab==="history")onSelect({...selection,tab});}} onBack={()=>onSelect(null)}>
  {selection.tab==="detail"?<PropertySections variant="detail" fields={fields} record={record} sections={[{id:"work",label:"Thông tin chấm công",fields:fields.slice(0,7).map(f=>f.key)},{id:"audit",label:"Lịch sử bản ghi",fields:fields.slice(7).map(f=>f.key)}]}/>:selection.tab==="photo"?photo:<section><h3>Lịch sử</h3><p>Chưa tải lịch sử sự kiện. Thông tin thời điểm và người tạo/cập nhật ở tab Thông tin.</p></section>}
 </DetailFrame>;
 return <section aria-label="Bằng chứng check-in"><div className="page-heading"><div className="page-heading-left"><h1>Bằng chứng check-in</h1></div><button type="button" className="secondary-btn" onClick={onBack}>Về chấm công</button></div>
 {loadState==="error"||loadState==="ready"&&!valid?<p role="alert">Không thể xác minh danh sách bằng chứng.</p>:null}
 <PayrollDsaReadTable module={checkInEvidenceModule} rows={shown?.rows.map(runtimeEvidenceRecord)??[]} loadState={valid?"ready":loadState==="loading"?"loading":"error"} onOpen={r=>{if(selectedRuntimeEvidence(shown,centerId,r.id))onSelect({id:r.id,surface:"drawer",tab:"detail"});}} selected={selection?.surface==="drawer"&&selected?selected.id:null} page={page} total={shown?.total??0} pageSize={pageSize} onPageChange={n=>{onSelect(null);onPageChange(n);}} onPageSizeChange={n=>{if(Number.isInteger(n)&&n>=1&&n<=25){onSelect(null);onPageSizeChange(n);}}} filterContent={<p>Phạm vi trung tâm và ngày công theo dữ liệu đã xác minh.</p>} onReset={()=>{onSelect(null);onReset();}}/>
 {selection?.surface==="drawer"&&selected&&record&&<BoQuickView module={checkInEvidenceModule} record={record} onClose={()=>onSelect(null)} onDetail={()=>onSelect({...selection,surface:"detail",tab:"detail"})} extraSection={photo}/>}
 </section>;
}
