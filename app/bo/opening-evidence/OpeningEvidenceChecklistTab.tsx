"use client";
// PAP-2439 / PAP-2504: shared immutable Checklist receipt presentation.
import {Suspense,type ReactNode} from "react";
import {OpeningEvidencePhotoViewer} from "./OpeningEvidencePhotoViewer";
import {PhotoPreview,EvidenceStatusPill} from "./OpeningEvidenceGallery";
import styles from "./OpeningEvidencePresentation.module.css";
import {BusinessDataGrid} from "@/app/components/workspace-renderer/Slots";
import type {ChecklistPhoto,ChecklistReceipt} from "@/lib/pap2439-checklist-fixture";
import type {EvidenceDetail,OpeningEvidenceRow} from "@/lib/bo-opening-evidence-api";
import type {VerifiedChecklistEvidence,VerifiedChecklistItem} from "@/lib/checklist-evidence-projection";
import {openingReviewActorLabel} from "@/lib/opening-review-actor-label";
type Row={id:string;label:string;order:number;mode:"CHECK"|"CHECK_PHOTO";checked:boolean;photo:ReactNode};
export function ChecklistResultGrid({rows}:{rows:Row[]}){
 const columns=[
  {key:"name",header:"Checklist Item",render:(r:Row)=>r.label,sticky:true,minWidth:220},
  {key:"order",header:"Thứ tự",render:(r:Row)=>r.order,minWidth:80},
  {key:"mode",header:"Yêu cầu",render:(r:Row)=>r.mode==="CHECK_PHOTO"?"Checkbox + ảnh":"Checkbox",minWidth:150},
  {key:"result",header:"Kết quả",render:(r:Row)=>r.checked?"Đã hoàn thành":"Chưa hoàn thành",minWidth:150},
  {key:"photo",header:"Ảnh minh chứng",render:(r:Row)=>r.photo,minWidth:140},
  ...["Created Time","Created By","Last Modified Time","Last Modified By"].map((header,index)=>({key:["createdAt","createdBy","updatedAt","updatedBy"][index],header,render:()=>"—",minWidth:145})),
 ];
 return <Suspense fallback={<p role="status">Đang tải kết quả…</p>}><BusinessDataGrid caption="Kết quả Checklist" rows={rows} columns={columns} rowKey={row=>row.id} showToolbar={false} emptyTitle="Không có mục checklist" emptyMessage="Buổi học này không có yêu cầu checklist đã xuất bản."/></Suspense>;
}
export function OpeningEvidenceChecklistTab({receipt,photoSources={}}:{receipt:ChecklistReceipt;photoSources?:Readonly<Record<string,string>>}){
 const renderPhoto=(photo:ChecklistPhoto|undefined,label:string)=>{
  if(!photo)return "—";
  const src=photoSources[photo.id];
  // Local-only fixture images; no live URLs, persistence or network.
  if(!src||!/^data:image\/(?:jpeg|png|webp);base64,/.test(src))return "Có ảnh · dữ liệu mẫu";
  return <OpeningEvidencePhotoViewer key={photo.id} src={src} label={label} compact/>;
 };
 const rows:Row[]=receipt.requirements.map((item,index)=>{
  const answer=receipt.answers.find(value=>value.itemId===item.id);
  return {id:item.id,label:item.label,mode:item.mode,order:index+1,checked:answer?.checked===true,photo:renderPhoto(answer?.photo,item.label)};
 });
 return <section className="v24-prop-section" aria-label="Checklist đã thực hiện">
  <div className="v24-section-heading"><h4>Checklist đã thực hiện</h4></div>
  <p role="status">M1 · Snapshot mẫu tại thời điểm mở lớp. Không thay đổi khi sửa danh mục.</p>
  <ChecklistResultGrid rows={rows}/>
  {receipt.setupPhoto&&<section aria-label="Ảnh setup lịch sử"><h4>Ảnh setup lịch sử (trước Checklist)</h4>{renderPhoto(receipt.setupPhoto,"Ảnh setup lịch sử")}</section>}
 </section>;
}
function privateRow(row:OpeningEvidenceRow,item:VerifiedChecklistItem,order:number,assetId:string|null):Row{
 return {id:item.itemId,label:item.label,order,mode:item.mode,checked:item.checked,photo:assetId?<PhotoPreview key={JSON.stringify([row.centerId,row.openingReceiptId,row.version,assetId])} row={row} assetId={assetId} label={item.label} compact/>:"—"};
}
/** Native detail uses only the cross-validated Core projection and canonical private photo API. */
export function RuntimeOpeningEvidenceChecklistTab({data,checklist,formatTime}:{data:EvidenceDetail;checklist:VerifiedChecklistEvidence;formatTime:(value:string)=>string}){
 const {row,history}=data,original=checklist.original.items;
 const rows=original.map((item,index)=>privateRow(row,item,index+1,item.privateAssetId));
 return <section className="v24-prop-section" aria-label="Checklist đã thực hiện">
  <div className="v24-section-heading"><h4>Checklist đã thực hiện</h4></div>
  <p role="status">Snapshot tại thời điểm mở lớp. Không thay đổi khi sửa danh mục.</p>
  <ChecklistResultGrid rows={rows}/>
  {checklist.history.map((event,index)=>{
   if(index===0||event.kind!=="SUBMISSION")return null;
   const entry=history[index],review=history[index+1]?.kind==="REVIEW"&&history[index+1]?.roundId===event.roundId?history[index+1]:undefined;
   const correctionRows=event.items.flatMap(media=>{
    const itemIndex=original.findIndex(item=>item.itemId===media.itemId),item=original[itemIndex];
    return item?[privateRow(row,item,itemIndex+1,media.privateAssetId)]:[];
   });
   return <article className={"v24-prop-section "+styles.round} key={event.eventId}>
    <header className="v24-section-heading"><div><h4>Bổ sung ảnh</h4><p>{entry?.actorLegalFullName??"—"} · {formatTime(event.occurredAt)}</p></div><EvidenceStatusPill status={review?.verdict??"PENDING"}/></header>
    <ChecklistResultGrid rows={correctionRows}/>
    {event.note?<div className={styles.note}><strong>Ghi chú</strong><p>{event.note}</p></div>:null}
    {review?<div className={styles.decision}><p>{openingReviewActorLabel(review.actorLegalFullName,review.reviewAccountRecorded)} · {formatTime(review.occurredAt)}</p>{review.reason?<div className={styles.note}><strong>Lý do</strong><p>{review.reason}</p></div>:null}</div>:null}
   </article>;
  })}
 </section>;
}
