"use client";
import {useEffect,useRef,useState} from "react";
import type {DraftRuntimeSession} from "./post-preview-session";
import {NativeReviewFilmstrip} from "./NativeReviewFilmstrip";
type Port=Pick<DraftRuntimeSession,"recall"|"canPublish"|"mediaController">&{controller:Pick<DraftRuntimeSession["controller"],"detail">};
type Snapshot=Awaited<ReturnType<NonNullable<Port["recall"]>>>;
export function BoPostRecall({session,postId,refresh}:{session:Port;postId:string;refresh:()=>void}){
 const [state,setState]=useState<Snapshot>(),[recipient,setRecipient]=useState(""),[reason,setReason]=useState(""),[caption,setCaption]=useState("");
 const [selected,select]=useState<string>(),[ids,setIds]=useState<string[]>([]),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 const ctl=useRef<AbortController|null>(null);
 useEffect(()=>{
  const c=new AbortController();ctl.current=c;setError(false);setState(undefined);setConfirm(false);setReason("");setBusy(false);
  void Promise.all([session.recall!(postId,c.signal),session.controller.detail(postId,c.signal)]).then(([s,row])=>{
   if(c.signal.aborted)return;
   if(row.id!==postId||row.version!==s.submittedVersion||!row.name||row.name==="—")throw Error();
   setRecipient([row.name,row.programKey==="AFTERSCHOOL"?"Afterschool":"MyTime",row.center].join(" · "));
   setState(s);setIds(s.attachmentIds);setCaption(s.caption);select(s.attachmentIds[0]);
  }).catch(()=>{if(!c.signal.aborted)setError(true);});
  return ()=>c.abort();
 },[session,postId,retry]);
 if(error)return <div role="alert">Chưa xác minh được trạng thái bài. Hãy kiểm tra lại trước khi tiếp tục. <button type="button" className="secondary-btn" onClick={()=>setRetry(n=>n+1)}>Kiểm tra lại</button></div>;
 if(!state)return <p role="status">Đang kiểm tra phiên bản bài…</p>;
 const label=state.hidden?"Đăng lại":"Thu hồi bài";
 const apply=async()=>{
  const signal=ctl.current?.signal;
  if(!signal||signal.aborted||busy||!session.canPublish?.())return;
  if(!confirm){setConfirm(true);return;}
  setBusy(true);
  try{
   const common={version:state.version,key:crypto.randomUUID()};
   const next=await session.recall!(postId,signal,state.hidden?{...common,caption:caption.trim(),attachmentIds:ids}:{...common,reason:reason.trim()});
   if(signal.aborted)return;
   setState(next);setIds(next.attachmentIds);select(next.attachmentIds[0]);setCaption(next.caption);setReason("");setConfirm(false);refresh();
  }catch{if(!signal.aborted)setError(true);}finally{if(!signal.aborted)setBusy(false);}
 };
 const shown=confirm?ids:state.attachmentIds;
 return <section className="pap2337-bo-reviewCard" aria-label="Quản lý bài riêng tư">
  <div className="v24-section-heading"><h4>{state.hidden?"Đã thu hồi":"Đã đăng riêng tư"} · Phiên bản {state.version}</h4></div>
  <p>{recipient}</p>
  <NativeReviewFilmstrip key={state.version} controller={session.mediaController(postId)} version={state.submittedVersion} ids={shown} selected={selected} onSelect={select} busy={busy}/>
  {state.hidden&&!confirm?<><label>Nội dung đăng lại<textarea value={caption} disabled={busy} maxLength={2000} onChange={e=>setCaption(e.target.value)}/></label>
   {state.attachmentIds.map((id,i)=><label key={id}><input type="checkbox" disabled={busy} checked={ids.includes(id)} onChange={()=>setIds(prev=>state.attachmentIds.filter(x=>x===id?!prev.includes(x):prev.includes(x)))}/>Ảnh {i+1}</label>)}</>:<p>{caption}</p>}
  {!state.hidden?<><p>Bài sẽ bị ẩn và liên kết ảnh cũ sẽ hết hiệu lực. Ảnh đã tải về vẫn còn trên thiết bị.</p>
   {confirm?<p>Lý do thu hồi · {reason}</p>:<label>Lý do thu hồi<textarea required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>}</>:<p>Đăng lại cho cùng người nhận với phiên bản mới.</p>}
  {confirm?<button type="button" className="secondary-btn" disabled={busy} onClick={()=>setConfirm(false)}>Quay lại</button>:null}
  <button type="button" className="primary-btn" disabled={busy||(state.hidden?!caption.trim()||!ids.length:!reason.trim())} onClick={()=>{if(!ids.includes(selected??""))select(ids[0]);void apply();}}>{confirm?"Xác nhận · ":""}{label}</button>
 </section>;
}
