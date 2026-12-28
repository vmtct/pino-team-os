"use client";
// PAP-2439: one native Checklist renderer for fixture and admitted runtime.
// The caller owns current admission, image decoding, and actual receipt writes.
import {FontAwesomeIcon,faCamera,faCheck} from "./classroom-icons";
import {TosIntentButton} from "../tos-ds/TosActionFeedback";
export type ChecklistOpeningFormRow=Readonly<{itemId:string;label:string;mode:"CHECK"|"CHECK_PHOTO";checked:boolean;photoPreview:string|null;pending:boolean;invalidPhoto?:boolean}>;
type Props={closing?:boolean;correction?:boolean;
 styles:Readonly<Record<string,string>>;
 slot:(classes:string|undefined|null)=>string;
 rows:readonly ChecklistOpeningFormRow[];
 sample:boolean;admitted:boolean;busy:boolean;overCapacity:boolean;
 error:string;
 onTick:(itemId:string,checked:boolean)=>void;
 onPhoto:(itemId:string,file:File|undefined)=>void;
 onConfirm:()=>void;
 onCancel:()=>void;
};
export function ChecklistOpeningForm({correction=false,closing=false,styles,slot,rows,sample,admitted,busy,overCapacity,error,onTick,onPhoto,onConfirm,onCancel}:Props){
 const disabled=!admitted||busy;
 const complete=rows.filter(row=>row.checked&&(row.mode==="CHECK"||row.photoPreview!==null)).length;
 const ready=!disabled&&!overCapacity&&complete===rows.length&&!rows.some(row=>row.pending||row.invalidPhoto);
 const pendingGate=busy?{code:"ACTION_PENDING",message:"Yêu cầu trước đang được xác minh. Vui lòng chờ."}:undefined;
 const confirmGate=pendingGate??(!admitted?{code:"CHECKLIST_NOT_ADMITTED",message:"Chưa xác minh được quyền thao tác Checklist. Hãy tải lại."}:overCapacity?{code:"EVIDENCE_TOO_LARGE",message:"Tổng dung lượng ảnh không được vượt 10 MB."}:rows.some(row=>row.pending)?{code:"EVIDENCE_PENDING",message:"Ảnh đang được xử lý. Vui lòng chờ."}:rows.some(row=>row.invalidPhoto)?{code:"EVIDENCE_INVALID",message:"Có ảnh không hợp lệ. Hãy chọn lại."}:complete!==rows.length?{code:"CHECKLIST_INCOMPLETE",message:"Còn "+(rows.length-complete)+" yêu cầu chưa hoàn thành."}:undefined);
 const photoControl=(row:ChecklistOpeningFormRow,label:string)=><>
  <label className={styles.photoPicker} data-tos-slot={slot(styles.photoPicker)}><FontAwesomeIcon icon={faCamera}/>{row.photoPreview?"Thay ảnh":"Chụp / chọn ảnh"}<input aria-label={label} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" capture="environment" disabled={disabled} onChange={event=>{if(!disabled)onPhoto(row.itemId,event.target.files?.[0]);event.target.value="";}}/></label>
  {row.pending&&<p role="status">Đang đọc ảnh…</p>}
  {row.photoPreview?(
   // eslint-disable-next-line @next/next/no-img-element
   <img className={styles.openPreview} data-tos-slot={slot(styles.openPreview)} src={row.photoPreview} alt={label}/>
  ):<div className={styles.photoPlaceholder} data-tos-slot={slot(styles.photoPlaceholder)}><FontAwesomeIcon icon={faCamera}/> Chưa có ảnh</div>}
  {closing&&row.photoPreview&&<TosIntentButton actionCode="CHECKLIST_REMOVE_PHOTO" gate={pendingGate??(!admitted?{code:"CHECKLIST_NOT_ADMITTED",message:"Chưa xác minh được quyền thay đổi ảnh Checklist."}:undefined)} className={styles.cancel} onClick={()=>onPhoto(row.itemId,undefined)}>Gỡ ảnh</TosIntentButton>}
  {row.invalidPhoto&&<p role="alert">Ảnh không hợp lệ. Vui lòng chọn lại.</p>}
 </>;
 return <div className={styles.openPanel} data-tos-slot={slot(styles.openPanel)}>
  <div className={styles.step} data-tos-slot={slot(styles.step)}><span>1</span><div><strong>{closing?"Checklist đóng lớp":"Checklist mở lớp"}</strong><p>{correction?"Thay ảnh theo yêu cầu của quản lý.":closing?"Hoàn thành mọi yêu cầu trước khi đóng lớp.":"Hoàn thành mọi yêu cầu trước khi mở lớp."}{sample?" Dữ liệu mẫu, không gửi hệ thống.":""}</p></div></div>
  {rows.map(row=><section key={row.itemId} aria-label={row.label}>
   <label className={styles.step} data-tos-slot={slot(styles.step)}><input type="checkbox" checked={row.checked} disabled={disabled} onChange={event=>{if(!disabled)onTick(row.itemId,event.target.checked);}}/><div><strong>{row.label}</strong><p>{row.mode==="CHECK_PHOTO"?"Bắt buộc có ảnh riêng":"Xác nhận đã kiểm tra"}</p></div></label>
   {row.mode==="CHECK_PHOTO"&&photoControl(row,"Ảnh "+row.label)}
  </section>)}
  {!rows.length&&<p role="status">Buổi học này không có yêu cầu Checklist.</p>}
  <div className={styles.step} data-tos-slot={slot(styles.step)}><span>2</span><div><strong>{correction?"Gửi ảnh bổ sung":closing?"Xác nhận đóng lớp":"Xác nhận mở lớp"}</strong><p>{complete}/{rows.length} yêu cầu đã hoàn thành.</p></div></div>
  {overCapacity&&<p role="alert">Tổng dung lượng ảnh không được vượt 10 MB.</p>}
  {error&&<p role="alert">{error}</p>}
  <TosIntentButton actionCode={correction?"CHECKLIST_CORRECT":closing?"CLASS_CLOSE":"CLASS_OPEN"} gate={confirmGate} disabled={!ready} className={styles.primaryButtonWide} data-tos-slot={slot(styles.primaryButtonWide)} onClick={()=>{if(ready)onConfirm();}}>{correction?"Gửi ảnh bổ sung":closing?"Xác nhận đóng lớp":"Xác nhận mở lớp"} <FontAwesomeIcon icon={faCheck}/></TosIntentButton>
  <TosIntentButton actionCode="CHECKLIST_CANCEL" gate={pendingGate} className={styles.cancel} data-tos-slot={slot(styles.cancel)} onClick={()=>{if(!busy)onCancel();}}>{closing?"Hủy và quay lại lớp":"Quay lại danh sách lớp"}</TosIntentButton>
 </div>;
}
