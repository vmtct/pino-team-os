"use client";
/** PAP-2134 / PAP-2172: native approved Media slot; session owns retained command. */
import {useCallback,useEffect,useRef,useState} from "react";
import {privateMediaSlot,validatePrivateMediaSelection,type PrivateMediaShellState,type PrivateMediaShellActions,type PostReviewPresentation} from "./private-media-shell";
import type {DraftRuntimeSession} from "./post-preview-session";
import type {NativeDraftSession} from "./native-draft-session";
import {CoreDraftRequestError,type CoreDraftRow} from "./core-draft-client";
import {verifiedSubmittedOrder} from "./native-review-order";
import {BoPostRecall} from "./BoPostRecall";
import {NativeReviewFilmstrip} from "./NativeReviewFilmstrip";
import {NativeDiarySources} from "./NativeDiarySources";
import {readVerifiedMediaRecord} from "./private-media-controller";
type MediaPanelSession=Pick<DraftRuntimeSession,"recall"|"mediaController"|"canEditMedia"|"context"|"composer"|"submitReview"|"canSubmit"|"canPublish"|"diaryComposer"|"canCompose"|"workflowRead"|"diaryUpload"|"compoundPending">&{controller:Pick<NativeDraftSession["controller"],"detail">};
type Controller=ReturnType<NativeDraftSession["mediaController"]>;
type Listing=Awaited<ReturnType<Controller["list"]>>;
function MediaShell({state,actions}:{state:PrivateMediaShellState;actions:PrivateMediaShellActions}){return <>{privateMediaSlot(state,actions)}</>;}
export function NativePrivateMediaPanel({session,postId,onVerified,readOnly=false,review,afterschool=false}:{session:MediaPanelSession;postId:string;onVerified:(row:CoreDraftRow)=>void;readOnly?:boolean;review?:PostReviewPresentation;afterschool?:boolean}){
 const [listing,setListing]=useState<Listing|null>(null),[status,setStatus]=useState<"loading"|"ready"|"denied"|"error">("loading"),[busy,setBusy]=useState(false),[pending,setPending]=useState(false),[error,setError]=useState(""),[preview,setPreview]=useState<{id:string;url:string}|undefined>();
 const [authoredOrder,setAuthoredOrder]=useState<{signature:string;ids:string[]}|null>(null),[workflowPending,setWorkflowPending]=useState<{pending:boolean;retryPostId:string|null}|null>(null);
 const [reviewController,setReviewController]=useState<Controller|null>(null);
 const [reviewImage,setReviewImage]=useState<string|undefined>();
 const [compoundPending,setCompoundPending]=useState(false);
 const [submittedOrder,setSubmittedOrder]=useState<{version:number;ids:string[];label?:string}|null>(null);
 const controllerRef=useRef<Controller|null>(null),active=useRef<AbortController|null>(null),callback=useRef(onVerified);
 useEffect(()=>{callback.current=onVerified;},[onVerified]);
 const pendingOrder=useCallback(async(data:Listing,row:CoreDraftRow,signal:AbortSignal)=>{
  if(row.status!=="Chờ duyệt"||!session.workflowRead)return null;
  const value=session.canSubmit?.()?await session.workflowRead.submissionState(postId,signal):afterschool&&session.canCompose?.()?await session.workflowRead.state(postId,signal):null;
  if(!value){
   const label=await session.submitReview?.publicationState?.(postId,row.version,signal);
   return label?{version:row.version,label,ids:[]}:null;
  }
  if(value.status!=="PENDING_APPROVAL"||value.version!==row.version)throw Error("Post đã thay đổi.");
  const label=await session.submitReview?.publicationState?.(postId,row.version,signal);
  return {version:value.version,...(label?{label}:{}),ids:verifiedSubmittedOrder(value.submittedAttachmentIds,value.version,data)};
 },[session,postId,afterschool]);
 async function accept(data:Listing,signal:AbortSignal){
  const row=await readVerifiedMediaRecord(data,postId,session.controller.detail,signal);
  const immutable=await pendingOrder(data,row,signal);signal.throwIfAborted();setPending(controllerRef.current?.hasPending()??false);setSubmittedOrder(immutable);setListing(data);setStatus("ready");callback.current(row);
 }
 function failure(e:unknown){
  controllerRef.current?.closePreview();setPreview(undefined);
  setError(e instanceof CoreDraftRequestError&&e.status===409?"Post đã thay đổi. Tải lại trước khi thao tác tiếp.":"Không thể xác minh kết quả thao tác ảnh.");
  if(!session.context.authorize("piner.post.view")||e instanceof CoreDraftRequestError&&[401,403,404].includes(e.status)){setListing(null);setStatus("denied");}
  else if(!listing)setStatus("error");
 }
 useEffect(()=>{
  const ctl=new AbortController();active.current=ctl;let controller:Controller|null=null;
  void Promise.resolve().then(async()=>{
   ctl.signal.throwIfAborted();controller=session.mediaController(postId);controllerRef.current=controller;
   const data=await controller.list(ctl.signal);
   const row=await readVerifiedMediaRecord(data,postId,session.controller.detail,ctl.signal);
   const recovery=session.submitReview&&session.canPublish?.()?await session.submitReview.pending(ctl.signal):null;
   const compound=await session.compoundPending?.(ctl.signal)??false;ctl.signal.throwIfAborted();setCompoundPending(compound);setReviewController(controller);
   const immutable=await pendingOrder(data,row,ctl.signal);ctl.signal.throwIfAborted();setSubmittedOrder(immutable);setListing(data);setStatus("ready");setPending(controller.hasPending());setWorkflowPending(recovery);callback.current(row);
  }).catch(()=>{if(!ctl.signal.aborted){setPending(controller?.hasPending()??false);setStatus(session.context.authorize("piner.post.view")?"error":"denied");}}).finally(()=>{if(active.current===ctl)active.current=null;});
  return()=>{active.current?.abort();active.current=null;controller?.closePreview();controllerRef.current=null;};
 },[session,postId,pendingOrder]);
 const run=(operation:(c:Controller,s:AbortSignal)=>Promise<void>)=>{
  const c=controllerRef.current;if(!c||active.current)return;const ctl=new AbortController();active.current=ctl;setBusy(true);setError("");
  void operation(c,ctl.signal).catch(e=>{if(!ctl.signal.aborted)failure(e);}).finally(()=>{if(active.current===ctl){active.current=null;if(!ctl.signal.aborted){setPending(c.hasPending());setBusy(false);}}});
 };
 const refresh=()=>run(async(c,s)=>{c.closePreview();setPreview(undefined);await accept(await c.list(s),s);});
 const nativeReview=session.submitReview&&session.canPublish?.()?session.submitReview:null;
 const signature=listing?.attachments.map(a=>a.id).sort().join(",")??"";
 const order=readOnly?(submittedOrder?.version===listing?.postVersion?submittedOrder?.ids??[]:[]):authoredOrder?.signature===signature?authoredOrder.ids:listing?.attachments.map(a=>a.id)??[];
 const canEdit=!readOnly&&session.canEditMedia()&&!workflowPending?.pending&&!compoundPending;const composer=session.composer?.(postId);
 const submitNative=(retry:boolean)=>run(async(c,s)=>{
  if(!nativeReview||!listing)return;
  try{const row=retry?await nativeReview.retry(postId,s):await nativeReview.submit(postId,listing.postVersion,order,s);s.throwIfAborted();await accept(await c.list(s),s);callback.current(row);}
  finally{if(!s.aborted){try{const state=await nativeReview.pending(s);s.throwIfAborted();setWorkflowPending(state);}catch{if(!s.aborted)setWorkflowPending({pending:true,retryPostId:null});}}}
 });
 const moveImage=(id:string,delta:number)=>{const next=[...order],i=next.indexOf(id),j=i+delta;if(i<0||j<0||j>=next.length||busy||readOnly||compoundPending||workflowPending?.pending)return;[next[i],next[j]]=[next[j]!,next[i]!];setAuthoredOrder({signature,ids:next});};
 const state:PrivateMediaShellState=status!=="ready"||!listing?{status:status==="ready"?"loading":status}:{status:"ready",rows:listing.attachments.map((a,index)=>({id:a.id,name:"Ảnh "+(index+1),bytes:a.byteSize,state:"ready"})),canEdit:canEdit&&!pending,busy,error,preview,composer:composer?.snapshot(),review};
 const source=<>{afterschool&&session.diaryComposer&&session.canCompose?.()&&listing&&status==="ready"?<NativeDiarySources key={postId+":"+listing.postVersion} port={session.diaryComposer} upload={session.diaryUpload&&session.canEditMedia()?session.diaryUpload:undefined} onCompoundPending={setCompoundPending} postId={postId} listing={listing} readOnly={readOnly} blocked={busy||pending||compoundPending||Boolean(workflowPending?.pending)} onChanged={async signal=>{const c=controllerRef.current;if(!c)throw Error("Media unavailable");await accept(await c.list(signal),signal);if(nativeReview){const state=await nativeReview.pending(signal);signal.throwIfAborted();setWorkflowPending(state);}}}/>:null}<MediaShell state={state} actions={{
  select:files=>{if(!listing)return;const invalid=validatePrivateMediaSelection(files,listing.mediaCount);if(invalid){setError(invalid);return;}run(async(c,s)=>{setPreview(undefined);for(const file of files){s.throwIfAborted();await accept(await c.upload(file,s),s);}});},
  preview:id=>run(async(c,s)=>{setPreview(undefined);const p=await c.openPreview(id,s);s.throwIfAborted();setPreview(p);}),
  closePreview:()=>{controllerRef.current?.closePreview();setPreview(undefined);},
  remove:id=>run(async(c,s)=>{setPreview(undefined);await accept(await c.remove(id,s),s);}),
  ...(composer?{toggleDiary:(id:string)=>run(async(_c,s)=>{setPreview(undefined);await accept(await composer.toggle(id,s),s);}),reorder:(id:string,offset:number)=>run(async(_c,s)=>{setPreview(undefined);await accept(await composer.reorder(id,offset,s),s);}),sourceDiary:(id:string)=>{composer.source(id);setListing(old=>old?{...old}:old);}}:{}),
  retry:refresh
 }}/></>;
 if(readOnly&&nativeReview&&session.recall&&submittedOrder?.label&&["Đã đăng riêng tư","Đã ẩn"].includes(submittedOrder.label)){
  return <BoPostRecall key={postId} session={session} postId={postId} refresh={refresh}/>;
 }
 return <>{nativeReview&&status==="ready"&&listing&&review?<div className="pap2337-bo-reviewGrid"><div className="pap2337-bo-sourceColumn">{source}</div><section className="pap2337-bo-reviewCard" aria-label="Xem trước bài đăng">
 <div className="v24-section-heading"><h4>Xem trước &amp; đăng bài</h4></div>
 <div className="pap2337-bo-reviewHeading"><span className="pap2337-bo-draftLabel">{readOnly?(submittedOrder?.label??"Đang xác minh"):"Nháp"}</span><small>{order.length}/5 ảnh</small></div>
 {order.length&&reviewController?<NativeReviewFilmstrip controller={reviewController} version={listing.postVersion} ids={order} selected={reviewImage} onSelect={setReviewImage} busy={busy}/>:<p>{readOnly?"Chưa xác minh được thứ tự ảnh đã gửi.":"Chưa có ảnh."}</p>}
 <div className="pap2337-bo-captionPreview"><strong>Caption</strong><p>{review.caption.trim()||"Chưa có caption."}</p></div>
 {readOnly?<p role="status">{submittedOrder?.label??"Chưa xác minh được trạng thái."}</p>:<><ol aria-label="Thứ tự ảnh đăng bài">{order.map((id,index)=><li key={id}><span>Ảnh {listing.attachments.findIndex(a=>a.id===id)+1}{index===0?" · Ảnh bìa":""}</span>{" "}<button className="secondary-btn" type="button" disabled={busy||compoundPending||Boolean(workflowPending?.pending)||index===0} aria-label={"Chuyển ảnh "+(index+1)+" lên"} onClick={()=>moveImage(id,-1)}>↑</button>{" "}<button className="secondary-btn" type="button" disabled={busy||compoundPending||Boolean(workflowPending?.pending)||index===order.length-1} aria-label={"Chuyển ảnh "+(index+1)+" xuống"} onClick={()=>moveImage(id,1)}>↓</button></li>)}</ol>
 <button className="primary-btn" type="button" disabled={busy||pending||compoundPending||workflowPending===null||workflowPending.pending||!order.length||!review.caption.trim()} onClick={()=>submitNative(false)}>Đăng bài</button></>}
 {workflowPending?.pending&&!compoundPending?<><p role="status">Yêu cầu trước chưa rõ kết quả. Cần xác minh trước khi thao tác tiếp.</p>{workflowPending.retryPostId===postId?<button className="secondary-btn" type="button" disabled={busy} onClick={()=>submitNative(true)}>Thử lại yêu cầu đăng bài</button>:<p>Không có yêu cầu gốc trong phiên này. Không gửi lại tự động.</p>}</>:null}
 </section></div>:source}{compoundPending?<p role="status">Cần xác minh ảnh Diary trước khi thay đổi Post.</p>:null}{pending&&!compoundPending&&status!=="loading"&&status!=="denied"?<section className="v24-prop-section"><p role="status">Ảnh trước chưa rõ kết quả. Thử lại đúng yêu cầu cũ trước khi thêm hoặc gỡ ảnh.</p>{canEdit?<button type="button" className="secondary-btn" disabled={busy} onClick={()=>run(async(c,s)=>{setPreview(undefined);await accept(await c.retry(s),s);})}>Thử lại thao tác</button>:null}</section>:null}{status==="ready"&&error&&!pending?<button type="button" className="secondary-btn" disabled={busy} onClick={refresh}>Tải lại ảnh</button>:null}</>;
}
