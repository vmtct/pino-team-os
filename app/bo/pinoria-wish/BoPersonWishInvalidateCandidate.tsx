"use client";
// PAP-2032: unmounted native Invalidate UI candidate. Existing DSA drawer,
// immutable impact preview and explicit recovery; no live host/route admission.
import {useEffect,useRef,useState} from "react";
import {DrawerFrame} from "@/app/components/workspace-renderer/DrawerFrame";
import type {PersonWishBoDetail} from "@/lib/person-pls-wish-bo-contract";
import type {NativeWishAttempt} from "@/lib/person-pls-wish-bo-action-contract";
import type {composeNativeWishReversal} from "@/lib/person-pls-wish-bo-reversal-composition";
type Host=ReturnType<typeof composeNativeWishReversal>;
type ViewProps={event:PersonWishBoDetail;open:boolean;checking:boolean;busy:boolean;reason:string;pending:NativeWishAttempt|null;error:string;blocked:boolean;onOpen:()=>void;onClose:()=>void;onReason:(value:string)=>void;onExecute:()=>void;onReload:()=>void};
export function BoPersonWishInvalidateView({event,open,checking,busy,reason,pending,error,blocked,onOpen,onClose,onReason,onExecute,onReload}:ViewProps){
 const disabled=busy||checking||blocked;
 return <>
 {event.status==="COMMITTED"&&<button type="button" className="secondary-btn" disabled={disabled||open||!!pending} onClick={onOpen}>Invalidate</button>}
 {checking&&<p role="status">{"\u0110ang \u0111\u1ed1i so\u00e1t journal."}</p>}
 {!open&&error&&<p role="alert">{error} <button type="button" className="secondary-btn" disabled={busy||checking} onClick={onReload}>{"T\u1ea3i l\u1ea1i \u0111\u1ec3 \u0111\u1ed1i so\u00e1t"}</button></p>}
 {open&&<DrawerFrame title="Invalidate Wish Event" path="Wish Events" onClose={()=>{if(!busy&&!checking&&!pending&&!blocked)onClose();}} footer={<>
 <button type="button" className="secondary-btn" disabled={busy||checking||!!pending||blocked} onClick={onClose}>{"H\u1ee7y"}</button>
 <button type="button" className="primary-btn" disabled={disabled||(!pending&&(event.status!=="COMMITTED"||!reason.trim()))} onClick={onExecute}>{pending?"\u0110\u1ed1i so\u00e1t y\u00eau c\u1ea7u":"X\u00e1c nh\u1eadn Invalidate"}</button>
 </>}>
 <p>{"Ho\u00e0n"} {event.spent} PLS, {"thu h\u1ed3i"} {event.outcomes.filter(o=>!o.duplicate).length} Item grant {"n\u1ebfu Core x\u00e1c nh\u1eadn \u0111\u1ee7 \u0111i\u1ec1u ki\u1ec7n. Gi\u1eef nguy\u00ean s\u1ef1 ki\u1ec7n g\u1ed1c."}</p>
 <label className="v24-prop-item">{"L\u00fd do"}<textarea className="edit-input" maxLength={1000} disabled={disabled||!!pending} value={pending?.reason??reason} onChange={e=>onReason(e.target.value)}/></label>
 {error&&<p role="alert">{error}</p>}
 {(pending||blocked)&&<button type="button" className="secondary-btn" disabled={busy||checking} onClick={onReload}>{"T\u1ea3i l\u1ea1i \u0111\u1ec3 \u0111\u1ed1i so\u00e1t"}</button>}
 </DrawerFrame>}
 </>;
}
type Props={event:PersonWishBoDetail;host?:Host;scopeKey:string;nonce:()=>string;onVerified:(event:PersonWishBoDetail)=>void;onReload:()=>void};
export function BoPersonWishInvalidateCandidate(props:Props){
 if(!props.host)return null;
 return <Admitted key={props.scopeKey+":"+props.event.centerId+":"+props.event.eventId+":"+props.event.status} {...props} host={props.host}/>;
}
function Admitted({event,host,nonce,onVerified,onReload}:Props&{host:Host}){
 const [checked,setChecked]=useState<{host:Host;event:PersonWishBoDetail}|null>(null),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[reason,setReason]=useState(""),[pending,setPending]=useState<NativeWishAttempt|null>(null),[error,setError]=useState(""),[blocked,setBlocked]=useState(false);
 const flight=useRef(false),lifetime=useRef<AbortController|null>(null); const checking=checked?.host!==host||checked?.event!==event;
 useEffect(()=>{
  const ctl=new AbortController();lifetime.current=ctl;
  void host.read(event,ctl.signal).then(a=>{if(!ctl.signal.aborted){setPending(a);setReason(a?.reason??"");setOpen(!!a);setBlocked(false);setError("");}}).catch(()=>{if(!ctl.signal.aborted){setBlocked(true);setError("Kh\u00f4ng th\u1ec3 \u0111\u1ed1i so\u00e1t journal.");}}).finally(()=>{if(!ctl.signal.aborted)setChecked({host,event});});
  return()=>{ctl.abort();if(lifetime.current===ctl)lifetime.current=null;};
 },[event,host]);
 async function execute(){
  const ctl=lifetime.current;if(!ctl||ctl.signal.aborted||flight.current||checking||blocked||(!pending&&(event.status!=="COMMITTED"||!reason.trim())))return;
  flight.current=true;setBusy(true);setError("");
  try{
   const result=pending?await host.reconcile(event,pending,ctl.signal):await host.start(event,reason,nonce(),ctl.signal);
   if(ctl.signal.aborted)return;
   setPending(null);setOpen(false);setReason("");onVerified(result.readback);
  }catch{
   if(ctl.signal.aborted)return;
   setError("Ch\u01b0a \u0111\u1ed1i so\u00e1t \u0111\u01b0\u1ee3c Invalidate. Kh\u00f4ng t\u1ea1o y\u00eau c\u1ea7u m\u1edbi.");
   try{const a=await host.read(event,ctl.signal);if(!ctl.signal.aborted){setPending(a);setBlocked(!a);if(a)setReason(a.reason);}}catch{if(!ctl.signal.aborted)setBlocked(true);}
  }finally{flight.current=false;if(!ctl.signal.aborted)setBusy(false);}
 }
 return <BoPersonWishInvalidateView event={event} open={open} checking={checking} busy={busy} reason={reason} pending={pending} error={error} blocked={blocked} onOpen={()=>{if(!checking&&!blocked&&!pending){setReason("");setError("");setOpen(true);}}} onClose={()=>{if(!flight.current&&!pending&&!blocked)setOpen(false);}} onReason={setReason} onExecute={()=>void execute()} onReload={onReload}/>;
}
