"use client";
// PAP-2439 / PAP-759: local TOS opening Checklist controls; no live mutation transport.
import {useRef,useState} from "react";
import {ChecklistOpeningForm} from "./ChecklistOpeningForm";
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
 const ready=requirements.every(item=>answers[item.id]&&(item.mode!=="CHECK_PHOTO"||photos[item.id]))&&!Object.values(pending).some(Boolean);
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
   image.onload=()=>{if(generations.current[key]!==generation)return;setPending(prev=>({...prev,[key]:false}));if(!image.naturalWidth||!image.naturalHeight){setError("Không đọc được ảnh.");return;}setPhotos(prev=>({...prev,[key]:{preview:src,photo:{id:"local-photo-"+context.occurrenceId+"-"+(++photoSequence.current),itemId:key,centerId:context.centerId,occurrenceId:context.occurrenceId,actorId:context.openerId}}}));};
   image.onerror=()=>{if(generations.current[key]===generation){setPending(prev=>({...prev,[key]:false}));setError("Ảnh không hợp lệ.");}};image.src=src;
  };
  reader.onerror=()=>{if(generations.current[key]===generation){setPending(prev=>({...prev,[key]:false}));setError("Không đọc được ảnh.");}};
  reader.readAsDataURL(file);
 };
 const submit=()=>{
  if(!ready||submitting.current)return;
  submitting.current=true;
  try{
   const next=openChecklistFixture(fixture,context,{fingerprint:checklistFingerprint(requirements),answers:requirements.map(item=>({itemId:item.id,checked:answers[item.id]===true,...(photos[item.id]?{photo:photos[item.id].photo}:{})}))},context);
   onOpened(next,Object.fromEntries(Object.values(photos).map(entry=>[entry.photo.id,entry.preview])));
  }catch{setError("Checklist hoặc điều kiện mở lớp đã thay đổi. Quay lại để kiểm tra lại.");submitting.current=false;}
 };
 if(context.diaryOnly)return <p role="status">Buổi chỉ ghi Nhật ký không cần checklist mở lớp.</p>;
 const rows=requirements.map(item=>({itemId:item.id,label:item.label,mode:item.mode,checked:answers[item.id]??false,photoPreview:photos[item.id]?.preview??null,pending:pending[item.id]??false}));
 return <ChecklistOpeningForm styles={styles} slot={slot} rows={rows} sample admitted busy={false} overCapacity={false} error={error} onTick={(itemId,checked)=>setAnswers(prev=>({...prev,[itemId]:checked}))} onPhoto={choosePhoto} onConfirm={submit} onCancel={onCancel}/>;
}
