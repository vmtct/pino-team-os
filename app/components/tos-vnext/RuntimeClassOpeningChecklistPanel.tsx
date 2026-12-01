"use client";
// PAP-2439: actual admitted requirements use the same native form as M1.
// This component does not create a receipt or send requests; its parent
// supplies the existing scoped Core confirmation callback.
import {useEffect,useRef,useState} from "react";
import {ChecklistOpeningForm} from "./ChecklistOpeningForm";
import styles from "./classroom.module.css";
import {createSlotKeys} from "../tos-ds";
import {syncChecklistDraft,tickChecklistItem,beginChecklistPhoto,finishChecklistPhoto,checklistDraftView,checklistDraftAnswers,type ChecklistDraft} from "@/lib/tos-checklist-runtime-presentation";
import type {ClassOpeningScope} from "@/lib/tos-class-opening-client";
import type {ChecklistAnswer,Requirements} from "@/lib/tos-checklist-opening-contract";
const slot=createSlotKeys(styles);
export function RuntimeClassOpeningChecklistPanel({scope,requirements,admitted,busy,error,onConfirm,onCancel}:{scope:ClassOpeningScope;requirements:Requirements;admitted:boolean;busy:boolean;error:string;onConfirm:(answers:readonly ChecklistAnswer[])=>void;onCancel:()=>void}){
 const [draft,setDraft]=useState(()=>syncChecklistDraft(null,scope,requirements));
 const current=useRef(draft),mounted=useRef(false);
 const [localError,setLocalError]=useState("");
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const update=(next:ChecklistDraft)=>{if(!mounted.current)return;current.current=next;setDraft(next);};
 const valid=admitted&&draft.requirements.fingerprint===requirements.fingerprint;
 const photo=(itemId:string,file:File|undefined)=>{
  if(!file||!valid||busy)return;
  const next=beginChecklistPhoto(current.current,itemId);
  update(next.draft);setLocalError("");
  const finish=(data:string|null)=>{if(!mounted.current)return;const value=finishChecklistPhoto(current.current,next.selection,data);if(value!==current.current)update(value);};
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size<1||file.size>2*1024*1024){finish(null);return;}
  const reader=new FileReader();
  reader.onerror=()=>finish(null);
  reader.onabort=()=>finish(null);
  reader.onload=()=>{
   if(!mounted.current)return;
   if(typeof reader.result!=="string"){finish(null);return;}
   const src=reader.result,image=new Image();
   image.onload=()=>finish(image.naturalWidth&&image.naturalHeight?src:null);
   image.onerror=()=>finish(null);image.src=src;
  };
  reader.readAsDataURL(file);
 };
 const view=checklistDraftView(draft);
 return <ChecklistOpeningForm styles={styles} slot={slot} rows={view.rows} sample={false} admitted={valid} busy={busy} overCapacity={view.overCapacity} error={error||localError} onTick={(itemId,checked)=>{if(valid&&!busy){update(tickChecklistItem(current.current,itemId,checked));setLocalError("");}}} onPhoto={photo} onConfirm={()=>{if(!valid||busy)return;try{onConfirm(checklistDraftAnswers(current.current,scope,requirements));}catch{setLocalError("Checklist đã thay đổi hoặc chưa đủ yêu cầu. Kiểm tra lại.");}}} onCancel={onCancel}/>;
}
