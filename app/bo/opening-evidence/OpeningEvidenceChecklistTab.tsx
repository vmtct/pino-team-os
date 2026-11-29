"use client";
// PAP-2439 / PAP-759: immutable Opening Evidence checklist receipt presentation.
import {Suspense} from "react";
import {OpeningEvidencePhotoViewer} from "./OpeningEvidencePhotoViewer";
import {BusinessDataGrid} from "@/app/components/workspace-renderer/Slots";
import type {ChecklistPhoto,ChecklistReceipt,ChecklistRequirement} from "@/lib/pap2439-checklist-fixture";
type Row=ChecklistRequirement&{order:number;checked:boolean;photo?:ChecklistPhoto};
export function OpeningEvidenceChecklistTab({receipt,photoSources={}}:{receipt:ChecklistReceipt;photoSources?:Readonly<Record<string,string>>}){
 const rows:Row[]=receipt.requirements.map((item,index)=>{
  const answer=receipt.answers.find(value=>value.itemId===item.id);
  return {...item,order:index+1,checked:answer?.checked===true,...(answer?.photo?{photo:answer.photo}:{})};
 });
 const renderPhoto=(photo:ChecklistPhoto|undefined,label:string)=>{
  if(!photo)return "—";
  const src=photoSources[photo.id];
  // Local-only fixture images; no live URLs, persistence or network.
  if(!src||!/^data:image\/(?:jpeg|png|webp);base64,/.test(src))return "Có ảnh · dữ liệu mẫu";
  return <OpeningEvidencePhotoViewer key={photo.id} src={src} label={label} compact/>;
 };
 const columns=[
  {key:"name",header:"Checklist Item",render:(r:Row)=>r.label,sticky:true,minWidth:220},
  {key:"order",header:"Thứ tự",render:(r:Row)=>r.order,minWidth:80},
  {key:"mode",header:"Yêu cầu",render:(r:Row)=>r.mode==="CHECK_PHOTO"?"Checkbox + ảnh":"Checkbox",minWidth:150},
  {key:"result",header:"Kết quả",render:(r:Row)=>r.checked?"Đã hoàn thành":"Chưa hoàn thành",minWidth:150},
  {key:"photo",header:"Ảnh minh chứng",render:(r:Row)=>renderPhoto(r.photo,r.label),minWidth:140},
  ...["Created Time","Created By","Last Modified Time","Last Modified By"].map((header,index)=>({key:["createdAt","createdBy","updatedAt","updatedBy"][index],header,render:()=>"—",minWidth:145})),
 ];
 return <section className="v24-prop-section" aria-label="Checklist đã thực hiện">
  <div className="v24-section-heading"><h4>Checklist đã thực hiện</h4></div>
  <p role="status">M1 · Snapshot mẫu tại thời điểm mở lớp. Không thay đổi khi sửa danh mục.</p>
  <Suspense fallback={<p role="status">Đang tải kết quả…</p>}><BusinessDataGrid caption="Kết quả Checklist" rows={rows} columns={columns} rowKey={row=>row.id} showToolbar={false} emptyTitle="Không có mục checklist" emptyMessage="Buổi học này không có yêu cầu checklist đã xuất bản."/></Suspense>
  {receipt.setupPhoto&&<section aria-label="Ảnh setup lịch sử"><h4>Ảnh setup lịch sử (trước Checklist)</h4>{renderPhoto(receipt.setupPhoto,"Ảnh setup lịch sử")}</section>}
 </section>;
}
