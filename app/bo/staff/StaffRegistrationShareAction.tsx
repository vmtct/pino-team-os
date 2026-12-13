"use client";
import {useState} from "react";
import {copyStaffRegistrationShareUrl} from "./staff-registration-share";
import styles from "../bo.module.css";

export function StaffRegistrationShareAction({url,localPreview=false,onResult,disabled=false}:{
  url:string; localPreview?:boolean; onResult:(result:"copied"|"manual"|"preview")=>void; disabled?:boolean;
}){
  const [busy,setBusy]=useState(false);
  return <button type="button" className={styles.secondaryButton} disabled={disabled||busy}
    onClick={async()=>{
      if(busy)return;
      setBusy(true);
      try{
        let clipboard:Clipboard|undefined;
        if(!localPreview){try{clipboard=navigator.clipboard;}catch{/* selectable fallback */}}
        onResult(await copyStaffRegistrationShareUrl(url,clipboard,localPreview));
      }finally{setBusy(false);}
    }}>
    {"Sao ch\u00e9p link \u0111\u0103ng k\u00fd"}
  </button>;
}

export function StaffRegistrationShareFeedback({url,result}:{
  url:string;result:"copied"|"manual"|"preview"|null;
}){
  if(!result)return null;
  if(result==="copied")return <p role="status" className="settings-hint">{"\u0110\u00e3 sao ch\u00e9p link \u0111\u0103ng k\u00fd nh\u00e2n vi\u00ean"}</p>;
  return <div className={styles.field}>
    <p role="status" className="settings-hint">{result==="preview"?"B\u1ea3n xem tr\u01b0\u1edbc: ch\u01b0a sao ch\u00e9p v\u00e0o clipboard.":"Kh\u00f4ng th\u1ec3 sao ch\u00e9p t\u1ef1 \u0111\u1ed9ng. H\u00e3y ch\u1ecdn v\u00e0 sao ch\u00e9p link b\u00ean d\u01b0\u1edbi."}</p>
    <input aria-label={"Link \u0111\u0103ng k\u00fd nh\u00e2n vi\u00ean"} type="url" readOnly value={url} onFocus={event=>event.currentTarget.select()}/>
  </div>;
}