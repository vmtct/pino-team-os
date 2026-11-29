"use client";
// PAP-2439 / PAP-759: local TOS opening Checklist controls; no live mutation transport.
import {useRef,useState} from "react";
import {FontAwesomeIcon,faCamera,faCheck} from "./classroom-icons";
import styles from "./classroom.module.css";
import {createSlotKeys} from "../tos-ds";
import {checklistFingerprint,openChecklistFixture,requirementsFor,type ChecklistFixture,type OpeningContext,type ChecklistPhoto} from "@/lib/pap2439-checklist-fixture";
const slot=createSlotKeys(styles);
type LocalPhoto={photo:ChecklistPhoto;preview:string};
export function ClassOpeningChecklistPanel({fixture,context,onOpened,onCancel}:{fixture:ChecklistFixture;context:OpeningContext;onOpened:(next:ChecklistFixture,photoSources:Readonly<Record<string,string>>)=>void;onCancel:()=>void}){
 const [requirements]=useState(()=>requirementsFor(fixture,context));
 const [answers,setAnswers]=useState<Record<string,boolean>>({});
 const [photos,setPhotos]=useState<Record<string,LocalPhoto>>({});
 const [pending,setPending]=useState<Record<string,boolean>>({});
 const [error,setError]=useState("");
 const generations=useRef<Record<string,number>>({}), photoSequence=useRef(0), submitting=useRef(false);
 const photoRequired=requirements.some(item=>item.mode==="CHECK_PHOTO");
 const setupKey="__setup";
 const ready=requirements.every(item=>answers[item.id]&&(item.mode!=="CHECK_PHOTO"||photos[item.id]))&&(photoRequired||Boolean(photos[setupKey]))&&!Object.values(pending).some(Boolean);
 const choosePhoto=(key:string,file:File|undefined)=>{
  if(!file)return;
  const generation=(generations.current[key]??0)+1;generations.current[key]=generation;
  setPhotos(prev=>{const next={...prev};delete next[key];return next;});
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size<1||file.size>2*1024*1024){setError("Chọn ảnh JPEG, PNG hoặc WebP không quá 2 MB.");setPending(prev=>({...prev,[key]:false}));return;}
  setError("");setPending(prev=>({...prev,[key]:true}));
  const reader=new FileReader();
  reader.onload=()=>{
   if(generations.current[key]!==generation)return;
   if(typeof reader.result!=="string"){setPending(prev=>({...prev,[key]:false}));setError("Không đọc được ảnh.");return;}
   const src=reader.result,image=new Image();
   image.onload=()=>{if(generations.current[key]!==generation)return;setPending(prev=>({...prev,[key]:false}));if(!image.naturalWidth||!image.naturalHeight){setError("Không đọc được ảnh.");return;}setPhotos(prev=>({...prev,[key]:{preview:src,photo:{id:"local-photo-"+context.occurrenceId+"-"+(++photoSequence.current),itemId:key===setupKey?null:key,centerId:context.centerId,occurrenceId:context.occurrenceId,actorId:context.openerId}}}));};
   image.onerror=()=>{if(generations.current[key]===generation){setPending(prev=>({...prev,[key]:false}));setError("Ảnh không hợp lệ.");}};image.src=src;
  };
  reader.onerror=()=>{if(generations.current[key]===generation){setPending(prev=>({...prev,[key]:false}));setError("Không đọc được ảnh.");}};
  reader.readAsDataURL(file);
 };
 const photoControl=(key:string,label:string)=><>
  <label className={styles.photoPicker} data-tos-slot={slot(styles.photoPicker)}><FontAwesomeIcon icon={faCamera}/>{photos[key]?"Thay ảnh":"Chụp / chọn ảnh"}<input aria-label={label} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={event=>choosePhoto(key,event.target.files?.[0])}/></label>
  {pending[key]&&<p role="status">Đang đọc ảnh…</p>}
  {photos[key]?(
   // eslint-disable-next-line @next/next/no-img-element
   <img className={styles.openPreview} data-tos-slot={slot(styles.openPreview)} src={photos[key].preview} alt={label}/>
  ):<div className={styles.photoPlaceholder} data-tos-slot={slot(styles.photoPlaceholder)}><FontAwesomeIcon icon={faCamera}/> Chưa có ảnh</div>}
 </>;
 const submit=()=>{
  if(!ready||submitting.current)return;
  submitting.current=true;
  try{
   const next=openChecklistFixture(fixture,context,{fingerprint:checklistFingerprint(requirements),answers:requirements.map(item=>({itemId:item.id,checked:answers[item.id]===true,...(photos[item.id]?{photo:photos[item.id].photo}:{})})),...(!photoRequired&&photos[setupKey]?{setupPhoto:photos[setupKey].photo}:{})},context);
   onOpened(next,Object.fromEntries(Object.values(photos).map(entry=>[entry.photo.id,entry.preview])));
  }catch{setError("Checklist hoặc điều kiện mở lớp đã thay đổi. Quay lại để kiểm tra lại.");submitting.current=false;}
 };
 if(context.diaryOnly)return <p role="status">Buổi chỉ ghi Nhật ký không cần checklist mở lớp.</p>;
 return <div className={styles.openPanel} data-tos-slot={slot(styles.openPanel)}>
  <div className={styles.step} data-tos-slot={slot(styles.step)}><span>1</span><div><strong>Checklist mở lớp</strong><p>Hoàn thành mọi yêu cầu trước khi mở lớp. Dữ liệu mẫu, không gửi hệ thống.</p></div></div>
  {requirements.map(item=><section key={item.id} aria-label={item.label}>
   <label className={styles.step} data-tos-slot={slot(styles.step)}><input type="checkbox" checked={answers[item.id]??false} onChange={event=>setAnswers(prev=>({...prev,[item.id]:event.target.checked}))}/><div><strong>{item.label}</strong><p>{item.mode==="CHECK_PHOTO"?"Bắt buộc có ảnh riêng":"Xác nhận đã kiểm tra"}</p></div></label>
   {item.mode==="CHECK_PHOTO"&&photoControl(item.id,"Ảnh "+item.label)}
  </section>)}
  {!photoRequired&&<section aria-label="Ảnh setup chung"><strong>Ảnh setup phòng học</strong>{photoControl(setupKey,"Ảnh setup lớp")}</section>}
  <div className={styles.step} data-tos-slot={slot(styles.step)}><span>2</span><div><strong>Xác nhận mở lớp</strong><p>{requirements.filter(item=>answers[item.id]&&(item.mode!=="CHECK_PHOTO"||photos[item.id])).length}/{requirements.length} yêu cầu đã hoàn thành.</p></div></div>
  {error&&<p role="alert">{error}</p>}
  <button type="button" className={styles.primaryButtonWide} data-tos-slot={slot(styles.primaryButtonWide)} disabled={!ready} onClick={submit}>Xác nhận mở lớp <FontAwesomeIcon icon={faCheck}/></button>
  <button type="button" className={styles.cancel} data-tos-slot={slot(styles.cancel)} onClick={onCancel}>Quay lại danh sách lớp</button>
 </div>;
}
