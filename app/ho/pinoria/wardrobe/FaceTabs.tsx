"use client";
import {useEffect,useId,useState,type ReactNode} from "react";
import {FacePreview} from "./FacePreview";
import {assetUrl,getWearableItem,saveFaceCloseEye,type HoItem} from "./item-client";
import styles from "./FacePreview.module.css";

export function FaceTabs({children,base,eye,onEye,disabled,actions,busy=false}:{
  children:ReactNode;base:File|string|null;eye:File|string|null;onEye:(f:File|null)=>void;disabled:boolean;actions?:ReactNode;busy?:boolean;
}){
  const [selected,setSelected]=useState(0);
  const id=useId();
  return <div className={styles.panel}>
    <div role="tablist" aria-label="Ảnh khuôn mặt" className={styles.actions+" ho-pi-base-controls"}>
      {["Default","Close Eye"].map((label,i)=><button key={label} id={id+"t"+i} role="tab"
        aria-controls={id+"p"+i} aria-selected={selected===i} tabIndex={selected===i?0:-1}
        type="button" disabled={busy} className={selected===i?"primary-btn":"secondary-btn"} onClick={()=>setSelected(i)}
        onKeyDown={e=>{
          if(!["ArrowRight","ArrowLeft","Home","End"].includes(e.key))return;
          e.preventDefault();
          const next=e.key==="Home"?0:e.key==="End"?1:1-i;
          setSelected(next);document.getElementById(id+"t"+next)?.focus();
        }}>{label}</button>)}
    </div>
    <div role="tabpanel" hidden={selected!==0} id={id+"p0"} aria-labelledby={id+"t0"}>{children}</div>
    <div role="tabpanel" hidden={selected!==1} id={id+"p1"} aria-labelledby={id+"t1"}>
      {selected===1&&<><FacePreview base={base} eye={eye} onEye={onEye} disabled={disabled}/>{actions}</>}
    </div>
  </div>;
}

export function ExistingFace({itemId,children,canManage}:{itemId:string;children:(onChange:()=>void)=>ReactNode;canManage:boolean}){
  const [record,setRecord]=useState<HoItem|null>(null),[change,setChange]=useState<File|null|undefined>(undefined);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[generation,setGeneration]=useState(0);
  useEffect(()=>{const ctrl=new AbortController();getWearableItem(itemId,ctrl.signal).then(item=>{if(!ctrl.signal.aborted){setRecord(item);setChange(undefined);setError("");}}).catch(()=>{if(!ctrl.signal.aborted)setError("Kh\u00f4ng t\u1ea3i \u0111\u01b0\u1ee3c Item.");});return()=>ctrl.abort();},[itemId,generation]);
  const reload=()=>{setChange(undefined);setGeneration(g=>g+1);};
  const source=record?.pendingDraft??record;
  const base=record&&source&&assetUrl(source.asset,record.id,Boolean(record.pendingDraft));
  const eyeUrl=record&&source?.closeEyeAsset&&assetUrl(source.closeEyeAsset,record.id,Boolean(record.pendingDraft),true);
  const eye=change===undefined?(eyeUrl?eyeUrl+"?revision="+record?.revision:null):change;
  const editable=canManage&&(record?.status==="DRAFT"||record?.status==="PUBLISHED");
  async function save(){if(!record||!editable||busy||change===undefined)return;setBusy(true);setError("");try{const next=await saveFaceCloseEye(record.id,record.revision,change);setRecord(next);setChange(undefined);}catch(e){setError(e instanceof Error?e.message:"Close Eye save failed");}finally{setBusy(false);}}
  if(!record||!base||source?.slot!=="FACE")return <>{error&&<p role="alert">{error}</p>}{children(reload)}</>;
  return <FaceTabs base={base+"?revision="+record.revision} eye={eye} onEye={setChange} disabled={!editable||busy} busy={busy} actions={<><button type="button" className="primary-btn" disabled={!editable||busy||change===undefined} onClick={()=>void save()}>{"L\u01b0u Close Eye"}</button><button type="button" className="secondary-btn" disabled={busy} onClick={reload}>{"T\u1ea3i l\u1ea1i"}</button>{error&&<p role="alert">{error}</p>}{record.status==="PUBLISHED"&&record.pendingDraft&&<small>{"Publish Revision \u0111\u1ec3 c\u1eadp nh\u1eadt b\u1ea3n c\u00f4ng b\u1ed1."}</small>}</>}><div key={record.revision}>{children(reload)}</div></FaceTabs>;
}
