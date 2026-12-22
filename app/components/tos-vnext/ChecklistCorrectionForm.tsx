"use client";
// PAP-2439: controlled item-bound correction. Existing proof is never edited.
import {useLayoutEffect,useRef,useState} from "react";
import {prepareEvidence} from "@/lib/tos-photo-recovery";
import {FontAwesomeIcon,faCamera} from "./classroom-icons";
import type {CorrectionDraft} from "@/lib/tos-checklist-runtime-presentation";
import {correctionDraftView} from "@/lib/tos-checklist-runtime-presentation";
type Props={styles:Readonly<Record<string,string>>;slot:(classes:string|undefined|null)=>string;draft:CorrectionDraft;admitted:boolean;busy:boolean;note:string;rejected:boolean;onPhoto:(itemId:string,file:File|undefined)=>void;onRemove:(itemId:string)=>void;onNote:(note:string)=>void;onSubmit:()=>void;onCancel:()=>void};
export function ChecklistCorrectionForm(props:Props){
 return <CorrectionEditor key={JSON.stringify([props.draft.key,props.admitted,props.busy])} {...props}/>;
}

function CorrectionEditor({styles,slot,draft,admitted,busy,note,rejected,onPhoto,onRemove,onNote,onSubmit,onCancel}:Props){
 const [processing,setProcessing]=useState("");
 const [failure,setFailure]=useState<{item:string;message:string}|null>(null);
 const active=useRef(false);
 useLayoutEffect(()=>{
  active.current=admitted&&!busy;
  return ()=>{ active.current=false; };
 },[admitted,busy]);
 const view=correctionDraftView(draft),disabled=!admitted||busy||!!processing,ready=!disabled&&view.ready&&note.trim().length<=1000;
 async function select(item:string,file?:File){
  if(!file||disabled||!active.current)return;
  setProcessing(item);
  setFailure(null);
  try {
   const uri=await prepareEvidence(file,"checklist");
   if(!active.current)return;
   const bytes=Uint8Array.from(atob(uri.split(",")[1]),ch=>ch.charCodeAt(0));
   onPhoto(item,new File([bytes],"checklist.jpg",{type:"image/jpeg"}));
  } catch(error) {
   if(!active.current)return;
   onRemove(item);
   setFailure({item,message:error instanceof Error?error.message:"Không đọc được ảnh. Vui lòng chọn lại."});
  } finally {
   if(active.current)setProcessing("");
  }
 }
 return <section className={styles.proofComposer} data-tos-slot={slot(styles.proofComposer)}>
  <h3>Bổ sung ảnh Checklist</h3><p>Chọn các mục cần bổ sung. Checklist ban đầu và lịch sử duyệt được giữ nguyên.</p>
  {!admitted&&<p role="alert">Checklist hoặc quyền bổ sung đã thay đổi. Hủy bản nháp và kiểm tra lại.</p>}
  {view.rows.map(row=><section key={row.itemId} aria-label={row.label}>
   <div className={styles.step} data-tos-slot={slot(styles.step)}><div><strong>{row.label}</strong></div></div>
   <label className={styles.photoPicker} data-tos-slot={slot(styles.photoPicker)}><FontAwesomeIcon icon={faCamera}/> {row.photo?"Thay ảnh":"Chụp / chọn ảnh"}<input aria-label={"Ảnh bổ sung "+row.label} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" capture="environment" disabled={disabled} onChange={event=>{void select(row.itemId,event.target.files?.[0]);event.target.value="";}}/></label>
   {processing===row.itemId&&<p role="status">Đang xử lý ảnh…</p>}
   {failure?.item===row.itemId&&<p role="alert">{failure.message}</p>}
   {row.pending!==null&&<p role="status">Đang đọc ảnh…</p>}
   {row.invalidPhoto&&<p role="alert">Ảnh không hợp lệ. Vui lòng chọn lại.</p>}
   {row.photo&&(
    // eslint-disable-next-line @next/next/no-img-element
    <img className={styles.openPreview} data-tos-slot={slot(styles.openPreview)} src={row.photo.data} alt={"Ảnh bổ sung "+row.label}/>
   )}
   {(row.photo||row.pending!==null||row.invalidPhoto)&&<button type="button" className={styles.cancel} data-tos-slot={slot(styles.cancel)} disabled={busy||!!processing} onClick={()=>{if(!busy&&!processing)onRemove(row.itemId);}}>Bỏ ảnh {row.label}</button>}
  </section>)}
  {view.overCapacity&&<p role="alert">Tổng dung lượng ảnh không được vượt 10 MB.</p>}
  <label className={styles.field} data-tos-slot={slot(styles.field)}>Ghi chú (tùy chọn)<textarea maxLength={1000} aria-label="Ghi chú ảnh Checklist bổ sung" value={note} disabled={disabled} onChange={event=>{if(!disabled)onNote(event.target.value);}}/></label>
  <button type="button" className={styles.primaryButtonWide} data-tos-slot={slot(styles.primaryButtonWide)} disabled={!ready} onClick={()=>{if(ready)onSubmit();}}>{busy?"Đang xử lý ảnh…":rejected?"Gửi bổ sung để duyệt lại":"Gửi ảnh Checklist bổ sung"}</button>
  <button type="button" className={styles.cancel} data-tos-slot={slot(styles.cancel)} disabled={busy} onClick={()=>{if(!busy)onCancel();}}>Hủy bổ sung</button>
 </section>;
}
