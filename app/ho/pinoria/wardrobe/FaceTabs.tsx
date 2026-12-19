"use client";
import {useEffect,useId,useState,type ReactNode} from "react";
import {FacePreview} from "./FacePreview";
import {assetUrl,getWearableItem} from "./item-client";
import styles from "./FacePreview.module.css";

export function FaceTabs({children,base,eye,onEye,disabled}:{
  children:ReactNode;base:File|string|null;eye:File|null;onEye:(f:File|null)=>void;disabled:boolean;
}){
  const [selected,setSelected]=useState(0);
  const id=useId();
  return <div className={styles.panel}>
    <div role="tablist" aria-label="Ảnh khuôn mặt" className={styles.actions+" ho-pi-base-controls"}>
      {["Default","Close Eye"].map((label,i)=><button key={label} id={id+"t"+i} role="tab"
        aria-controls={id+"p"+i} aria-selected={selected===i} tabIndex={selected===i?0:-1}
        type="button" className={selected===i?"primary-btn":"secondary-btn"} onClick={()=>setSelected(i)}
        onKeyDown={e=>{
          if(!["ArrowRight","ArrowLeft","Home","End"].includes(e.key))return;
          e.preventDefault();
          const next=e.key==="Home"?0:e.key==="End"?1:1-i;
          setSelected(next);document.getElementById(id+"t"+next)?.focus();
        }}>{label}</button>)}
    </div>
    <div role="tabpanel" hidden={selected!==0} id={id+"p0"} aria-labelledby={id+"t0"}>{children}</div>
    <div role="tabpanel" hidden={selected!==1} id={id+"p1"} aria-labelledby={id+"t1"}>
      {selected===1&&<FacePreview base={base} eye={eye} onEye={onEye} disabled={disabled}/>}
    </div>
    {eye&&selected===0&&<small>Ảnh Close Eye chỉ dùng để xem trước. {typeof base!=="string"&&"Xóa ảnh trong tab Close Eye trước khi tạo bản nháp."}</small>}
  </div>;
}

export function ExistingFace({itemId,children,canManage}:{itemId:string;children:ReactNode;canManage:boolean}){
  const [eye,setEye]=useState<File|null>(null);
  const [base,setBase]=useState<string|null>(null);
  const [editable,setEditable]=useState(false);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const ctrl=new AbortController();
    getWearableItem(itemId,ctrl.signal).then(item=>{
      if(ctrl.signal.aborted)return;
      const url=assetUrl(item.pendingDraft?.asset??item.asset,item.id,Boolean(item.pendingDraft));
      if(!url||item.slot!=="FACE"){setFailed(true);return;}
      setEditable(item.status==="DRAFT"||item.status==="PUBLISHED");
      setBase(url+"?revision="+item.revision);
    }).catch(()=>{if(!ctrl.signal.aborted)setFailed(true);});
    return ()=>ctrl.abort();
  },[itemId]);
  if(!base)return <>{failed&&<p role="alert">Không tải được ảnh xem trước.</p>}{children}</>;
  return <FaceTabs base={base} eye={eye} onEye={setEye} disabled={!canManage||!editable}>{children}</FaceTabs>;
}
