"use client";
import {formatPinoDateTime} from "@/lib/pino-datetime";
import {useEffect,useState,useRef} from "react";
import {type OpeningEvidenceRow} from "@/lib/bo-opening-evidence-api";
import {parseClosing,closeLabels,type ClosingReceipt} from "@/lib/class-closing";
import {ChecklistResultGrid} from "./OpeningEvidenceChecklistTab";

function Photo({url,label}:{url:string;label:string}){
 const [show,set]=useState(false);
 return <><button type="button" aria-label={"Xem "+label} style={{border:0,padding:2,cursor:"zoom-in",background:"none"}} onClick={()=>set(true)}><img width="108" alt={label} src={url} style={{borderRadius:6}}/></button>
 {show&&<dialog aria-label={label} ref={el=>{if(el&&!el.open)el.showModal()}} onClose={()=>set(false)}><img src={url} alt={label} style={{maxWidth:"75vw",maxHeight:"68vh"}}/><p><button className="primary-btn" onClick={()=>set(false)}>Đóng ảnh</button></p></dialog>}</>
}
export function ClosingEvidence({row,mode}:{row:OpeningEvidenceRow;mode:"drawer"|"detail"|"history"|"overview"}){
 const {openingReceiptId:id,centerId}=row;
 const root="/api/bo/opening-evidence/CLASS/"+id+"/closing",query="?centerId="+encodeURIComponent(centerId);
 const [data,set]=useState<ClosingReceipt|null>(),[retry,reload]=useState(0),[error,fail]=useState(""),[reason,note]=useState(""),[reject,ask]=useState(false),[busy,wait]=useState(false);
 const lock=useRef(false);
 useEffect(()=>{
  const c=new AbortController();set(undefined);fail("");
  void fetch(root+query,{signal:c.signal,cache:"no-store",credentials:"same-origin"}).then(async res=>{
   if(!res.ok)throw Error();const result=(await res.json()).data;
   if(!c.signal.aborted)set(result===null?null:parseClosing(result,centerId,id));
  }).catch(()=>{if(!c.signal.aborted)fail("Chưa tải được minh chứng đóng lớp.")});
  return ()=>c.abort();
 },[root,query,centerId,id,retry]);
 async function decide(verdict:"APPROVED"|"REJECTED"){
  if(!data?.canReview||lock.current)return;
  lock.current=true;wait(true);
  try{
   const response=await fetch(root+"/review",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify({centerId,expectedVersion:data.version,verdict,reason:verdict==="REJECTED"?reason.trim():""})});
   if(!response.ok)throw Error();
   const result=parseClosing((await response.json()).data,centerId,id);
   if(result.version!==data.version+1||result.status!==verdict)throw Error();
   ask(false);reload(n=>n+1);
  }catch{fail("Chưa xác minh được kết quả duyệt.")}
  finally{lock.current=false;wait(false)}
 }
 if(error)return <p role="alert">{error} <button type="button" className="secondary-btn" onClick={()=>reload(n=>n+1)}>Tải lại</button></p>;
 if(data===undefined)return <p role="status">Đang tải…</p>;
 if(!data)return <p>Chưa đóng lớp</p>;
 const preview=(i:ClosingReceipt["checklist"][number])=>i.assetId?<Photo key={i.assetId} label={i.label} url={root+"/photo/"+i.assetId+query}/>:"—";
 if(mode==="history")return <section><h3>Đóng lớp</h3>{data.history.map(e=><p key={e.version}>{formatPinoDateTime(e.at)} · {closeLabels[e.kind]} · {e.actorName??"—"} {e.reason}</p>)}</section>;
 return <section><h3>Đóng lớp · {closeLabels[data.status]}</h3><p>{formatPinoDateTime(data.closedAt)} · {data.closedByName??"—"}</p>
 {mode==="drawer"&&data.checklist.filter(i=>i.assetId).map(preview)}
 {mode==="detail"&&<><ChecklistResultGrid rows={data.checklist.map((i,j)=>({...i,id:i.itemId,order:j+1,photo:preview(i)}))}/>
 {data.reason&&<p>{data.reason}</p>}
 {data.canReview===true&&data.status==="PENDING"&&<div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:16}}>
 {reject?<><input disabled={busy} className="rule-value-input" aria-label="Lý do từ chối" maxLength={1000} placeholder="Lý do từ chối (ít nhất 8 ký tự)" value={reason} onChange={e=>note(e.target.value)}/><button className="primary-btn" disabled={busy||reason.trim().length<8} onClick={()=>decide("REJECTED")}>Xác nhận từ chối</button><button className="secondary-btn" disabled={busy} onClick={()=>ask(false)}>Hủy</button></>:<><button className="primary-btn" disabled={busy} onClick={()=>decide("APPROVED")}>Duyệt đóng lớp</button><button className="secondary-btn" disabled={busy} onClick={()=>ask(true)}>Từ chối</button></>}</div>}</>}
 </section>
}
