"use client";
import {lazy,Suspense,useRef,useState} from "react";
const View=lazy(()=>import("./Garden").then(m=>({default:m.Garden})));
export function GardenEntry({surface}:{surface:"ho"|"bo"|"tos"}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [open,setOpen]=useState(false);
 return <>
  <button type="button" aria-haspopup="dialog" onClick={()=>{setOpen(true);dialog.current?.showModal()}}>Vườn Mây</button>
  <dialog ref={dialog} aria-label="Vườn Mây" onClose={()=>setOpen(false)}
    style={{margin:"auto",border:0,borderRadius:16,padding:10,width:"min(1080px,96vw)",maxHeight:"96dvh",background:"#f5f8fb",color:"#193447"}}>
   <button type="button" style={{float:"right",marginBottom:6}} onClick={()=>dialog.current?.close()}>Đóng</button>
   <div style={{clear:"both"}}>{open&&<Suspense fallback={<p role="status">Đang mở vườn…</p>}><View surface={surface}/></Suspense>}</div>
  </dialog>
 </>;
}
