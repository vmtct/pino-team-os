"use client";
export function ChecklistPhaseTabs({closing,setClosing}:{closing:boolean;setClosing:(value:boolean)=>void}){return <div style={{display:"flex",gap:8,marginBottom:16}}>{["Mở lớp","Đóng lớp"].map((label,i)=><button type="button" key={label} aria-pressed={closing===!!i} className={closing===!!i?"primary-btn":"secondary-btn"} onClick={()=>setClosing(!!i)}>{label}</button>)}</div>}
