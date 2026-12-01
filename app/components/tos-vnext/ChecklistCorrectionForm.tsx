"use client";
// PAP-2439: controlled item-bound correction. Existing proof is never edited.
import {FontAwesomeIcon,faCamera} from "./classroom-icons";
import type {CorrectionDraft} from "@/lib/tos-checklist-runtime-presentation";
import {correctionDraftView} from "@/lib/tos-checklist-runtime-presentation";
type Props={styles:Readonly<Record<string,string>>;slot:(classes:string|undefined|null)=>string;draft:CorrectionDraft;admitted:boolean;busy:boolean;note:string;rejected:boolean;onPhoto:(itemId:string,file:File|undefined)=>void;onRemove:(itemId:string)=>void;onNote:(note:string)=>void;onSubmit:()=>void;onCancel:()=>void};
export function ChecklistCorrectionForm({styles,slot,draft,admitted,busy,note,rejected,onPhoto,onRemove,onNote,onSubmit,onCancel}:Props){
 const view=correctionDraftView(draft),disabled=!admitted||busy,ready=!disabled&&view.ready&&note.trim().length<=1000;
 return <section className={styles.proofComposer} data-tos-slot={slot(styles.proofComposer)}>
  <h3>Bổ sung ảnh Checklist</h3><p>Chọn các mục cần bổ sung. Checklist ban đầu và lịch sử duyệt được giữ nguyên.</p>
  {!admitted&&<p role="alert">Checklist hoặc quyền bổ sung đã thay đổi. Hủy bản nháp và kiểm tra lại.</p>}
  {view.rows.map(row=><section key={row.itemId} aria-label={row.label}>
   <div className={styles.step} data-tos-slot={slot(styles.step)}><div><strong>{row.label}</strong></div></div>
   <label className={styles.photoPicker} data-tos-slot={slot(styles.photoPicker)}><FontAwesomeIcon icon={faCamera}/> {row.photo?"Thay ảnh":"Chụp / chọn ảnh"}<input aria-label={"Ảnh bổ sung "+row.label} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={disabled} onChange={event=>{if(!disabled)onPhoto(row.itemId,event.target.files?.[0]);event.target.value="";}}/></label>
   {row.pending!==null&&<p role="status">Đang đọc ảnh…</p>}
   {row.invalidPhoto&&<p role="alert">Ảnh không hợp lệ. Vui lòng chọn lại.</p>}
   {row.photo&&(
    // eslint-disable-next-line @next/next/no-img-element
    <img className={styles.openPreview} data-tos-slot={slot(styles.openPreview)} src={row.photo.data} alt={"Ảnh bổ sung "+row.label}/>
   )}
   {(row.photo||row.pending!==null||row.invalidPhoto)&&<button type="button" className={styles.cancel} data-tos-slot={slot(styles.cancel)} disabled={busy} onClick={()=>{if(!busy)onRemove(row.itemId);}}>Bỏ ảnh {row.label}</button>}
  </section>)}
  {view.overCapacity&&<p role="alert">Tổng dung lượng ảnh không được vượt 10 MB.</p>}
  <label className={styles.field} data-tos-slot={slot(styles.field)}>Ghi chú (tùy chọn)<textarea maxLength={1000} aria-label="Ghi chú ảnh Checklist bổ sung" value={note} disabled={disabled} onChange={event=>{if(!disabled)onNote(event.target.value);}}/></label>
  <button type="button" className={styles.primaryButtonWide} data-tos-slot={slot(styles.primaryButtonWide)} disabled={!ready} onClick={()=>{if(ready)onSubmit();}}>{busy?"Đang xử lý ảnh…":rejected?"Gửi bổ sung để duyệt lại":"Gửi ảnh Checklist bổ sung"}</button>
  <button type="button" className={styles.cancel} data-tos-slot={slot(styles.cancel)} disabled={busy} onClick={()=>{if(!busy)onCancel();}}>Hủy bổ sung</button>
 </section>;
}
