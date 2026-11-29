"use client";
// PAP-2439 / PAP-759: same evidence image, native modal; no URL navigation or new media read.
import {useId,useRef,useState} from "react";
import styles from "./OpeningEvidencePresentation.module.css";
import boStyles from "../bo.module.css";

export function OpeningEvidencePhotoViewer({src,label,compact=false}:{src:string;label:string;compact?:boolean}){
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const titleId=useId();
 const [failed,setFailed]=useState(false);
 if(failed)return <p role="status">Không thể tải ảnh minh chứng.</p>;
 const open=()=>{const node=dialog.current;if(node&&!node.open){node.classList.remove("hidden");node.showModal();}};
 const close=()=>dialog.current?.close();
 return <>
  <button ref={trigger} type="button" className={"secondary-btn "+styles.photoTrigger+(compact?" "+styles.photoTriggerCompact:"")} aria-haspopup="dialog" aria-label={"Mở ảnh minh chứng: "+label} onClick={open}>
   {/* eslint-disable-next-line @next/next/no-img-element */}
   <img src={src} alt={label} className={boStyles.mediaPreviewFrame} onError={()=>setFailed(true)}/>
  </button>
  <dialog ref={dialog} className={"edit-popover hidden "+styles.photoDialog} aria-labelledby={titleId} onKeyDown={event=>{if(event.key==="Escape"||event.key==="Tab")event.stopPropagation();}} onClose={event=>{event.currentTarget.classList.add("hidden");trigger.current?.focus();}} onClick={event=>{if(event.target===event.currentTarget)close();}}>
   <section className={styles.photoDialogContent}>
    <header className="v24-section-heading"><h4 id={titleId}>{label}</h4><button type="button" className="secondary-btn" autoFocus aria-label="Đóng ảnh minh chứng" onClick={close}>×</button></header>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={src} alt={label} className={styles.photoFullImage}/>
   </section>
  </dialog>
 </>;
}
