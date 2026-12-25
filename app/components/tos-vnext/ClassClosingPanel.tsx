"use client";
import {formatPinoDateTime} from "@/lib/pino-datetime";
import {useEffect,useRef,useState} from "react";
import {prepareEvidence} from "@/lib/tos-photo-recovery";
import {parseClosing,closeLabels,type ClosingReceipt} from "@/lib/class-closing";
import {parseRequirements,type Requirements} from "@/lib/tos-checklist-opening-contract";
import type {ClassOpeningScope} from "@/lib/tos-class-opening-client";
import {ChecklistOpeningForm,type ChecklistOpeningFormRow as Row} from "./ChecklistOpeningForm";
import styles from "./classroom.module.css";
import {createSlotKeys} from "../tos-ds";
const slot=createSlotKeys(styles);
const root="/api/workforce/class-closing";
async function request(path:string,signal:AbortSignal,body?:object){
 const response=await fetch(root+path,{cache:"no-store",credentials:"same-origin",signal,...(body?{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)}:{})});
 if(response.status===403)throw Error("NO_ACCESS");
 if(!response.ok)throw Error("Không thể xác minh đóng lớp.");
 return (await response.json()).data;
}
export function ClassClosingPanel({scope,openingReceiptId:knownId}:{scope:ClassOpeningScope;openingReceiptId?:string}){
 const {centerId,runningClassId,localDate}=scope;
 const [openingReceiptId,setOpeningReceiptId]=useState(knownId);
 const [receipt,setReceipt]=useState<ClosingReceipt|null>(null),[requirements,setRequirements]=useState<Requirements|null>(null);
 const [rows,setRows]=useState<Row[]>([]),[editing,edit]=useState(false),[error,fail]=useState(""),[busy,setBusy]=useState(false),[retry,reload]=useState(0);
 const controller=useRef<AbortController|null>(null),lock=useRef(false),versions=useRef<Record<string,number>>({}),original=useRef<Row[]>([]);
 useEffect(()=>{
  const c=new AbortController();controller.current=c;
  const query=new URLSearchParams({centerId,runningClassId,localDate});
  setReceipt(null);setRequirements(null);edit(false);fail("");
  void (async()=>{
   const result=await request("?"+query,c.signal);
   const id=result.openingReceiptId;
   if(typeof id!=="string"||!/^([0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/.test(id)||(knownId&&id!==knownId))throw Error();
   const r=result.receipt?parseClosing(result.receipt,centerId,id):null;
   const req=r?null:parseRequirements(result.requirements,{centerId,runningClassId,localDate});
   const initial:Row[]=[];
   for(const item of r?.checklist??req?.requirements??[]){
    let photoPreview:string|null=null;
    if("assetId" in item&&item.assetId){
     const img=await request("/photo?"+query+"&assetId="+encodeURIComponent(String(item.assetId)),c.signal);
     if(!["image/png","image/jpeg","image/webp"].includes(img.mimeType)||!img.base64)throw Error();
     photoPreview="data:"+img.mimeType+";base64,"+img.base64;
    }
    initial.push({itemId:item.itemId,label:item.label,mode:item.mode,checked:!!r,photoPreview,pending:false});
   }
   if(!c.signal.aborted){setOpeningReceiptId(id);original.current=initial;setRows(initial);setReceipt(r);setRequirements(req)}
  })().catch(e=>{if(!c.signal.aborted&&e?.message!=="NO_ACCESS")fail("Chưa tải được thông tin đóng lớp.")});
  return ()=>c.abort();
 },[centerId,runningClassId,localDate,knownId,retry]);
 const patch=(id:string,delta:Partial<Row>)=>setRows(prev=>prev.map(r=>r.itemId===id?{...r,...delta}:r));
 function choose(id:string,file?:File){
  const v=versions.current[id]=(versions.current[id]??0)+1;
  fail("");patch(id,{pending:!!file,photoPreview:null,invalidPhoto:false});
  if(file)void prepareEvidence(file,"checklist").then(uri=>{if(v===versions.current[id])patch(id,{photoPreview:uri,pending:false})},()=>{if(v===versions.current[id])patch(id,{invalidPhoto:true,pending:false})});
 }
 const changed=(r:Row,i:number)=>r.photoPreview&&r.photoPreview!==original.current[i]?.photoPreview;
 async function confirm(){
  if(!openingReceiptId||!controller.current||lock.current)return;
  if(receipt&&!rows.some(changed)){fail("Hãy thay ảnh cần bổ sung.");return}
  lock.current=true;setBusy(true);fail("");
  try{
   const answers=rows.map((r,i)=>{
    const match=changed(r,i)&&r.photoPreview?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
    if(changed(r,i)&&!match)throw Error();
    return {itemId:r.itemId,checked:r.checked,...(match?{photo:{mimeType:match[1],base64:match[2]}}:{})};
   });
   const next=parseClosing(await request("",controller.current.signal,{...scope,openingReceiptId,expectedVersion:receipt?.version??0,fingerprint:requirements?.fingerprint,answers}),centerId,openingReceiptId);
   if(next.version!==(receipt?.version??0)+1)throw Error();
   edit(false);reload(v=>v+1);
  }catch{fail("Chưa xác nhận được kết quả. Tải lại để kiểm tra.")}
  finally{setBusy(false);lock.current=false}
 }
 if(!receipt&&!requirements)return error?<button type="button" className={styles.cancel} onClick={()=>reload(n=>n+1)}>{error} Thử lại</button>:null;
 if(editing)return <><ChecklistOpeningForm closing correction={!!receipt} styles={styles} slot={slot} rows={rows} sample={false} admitted busy={busy} overCapacity={rows.reduce((n,r,i)=>n+(changed(r,i)?(r.photoPreview?.length??0)*.75:0),0)>10486000} error={error} onTick={(id,checked)=>patch(id,{checked})} onPhoto={choose} onConfirm={confirm} onCancel={()=>{for(const k of Object.keys(versions.current))versions.current[k]++;setRows(original.current);fail("");edit(false)}}/>{error&&<button className={styles.cancel} onClick={()=>reload(n=>n+1)}>Tải lại</button>}</>;
 if(!receipt)return <button className={styles.primaryButtonWide} data-tos-slot={slot(styles.primaryButtonWide)} onClick={()=>edit(true)}>Đóng lớp</button>;
 return <section className={styles.openPanel} data-tos-slot={slot(styles.openPanel)}><h3>Đã đóng lớp · {formatPinoDateTime(receipt.closedAt)}</h3>
 <p>{receipt.closedByName??"—"} · {closeLabels[receipt.status]}</p>{receipt.reason&&<p role="alert">{receipt.reason}</p>}
 {receipt.canCorrect&&<button className={styles.primaryButtonWide} onClick={()=>edit(true)}>Bổ sung ảnh</button>}
 <details><summary>{rows.length} yêu cầu đã hoàn thành</summary>{rows.map(r=><div key={r.itemId}><strong>✓ {r.label}</strong>{r.photoPreview&&<img src={r.photoPreview} alt={r.label} className={styles.openPreview}/>}</div>)}</details></section>
}
