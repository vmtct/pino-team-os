"use client";
import {useRef,useState} from "react";
import {confirmedGiftItem,giftIntent,visibleGiftTurn,type GiftIntent,type GiftScope,type GiftTurn} from "@/lib/pap2768-student-house-gift";
import ops from "./ops.module.css";
import styles from "./station-house-gift.module.css";

/** PAP-2768. The optional host adapter is supplied only after authorization. No API or persistence in M1. */
export type StationGiftAdapter=Readonly<{turn:unknown;canChoose:boolean;submit:(intent:GiftIntent)=>Promise<void>;presentation?:"ASYNC_WEARING"}>;

export function StationHouseGift({adapter,centerId,authorizedCenterIds}:{adapter:StationGiftAdapter;centerId:string|null;authorizedCenterIds:readonly string[]}){
 const scope={centerId,authorizedCenterIds,canChoose:adapter.canChoose};
 const turn=visibleGiftTurn(adapter.turn,scope);
 const asyncWearing=adapter.presentation==="ASYNC_WEARING";
 if(!turn||turn.status==="CLOSED"||(asyncWearing&&turn.status!=="OPEN"))return null;
 return <GiftPanel key={turn.centerId+":"+turn.visitId+":"+turn.offerRevision} turn={turn} scope={scope} submit={adapter.submit} asyncWearing={asyncWearing}/>;
}
function GiftPanel({turn,scope,submit,asyncWearing}:{turn:GiftTurn;scope:GiftScope;submit:StationGiftAdapter["submit"];asyncWearing:boolean}){
 const [selected,setSelected]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState(false);
 const pending=useRef(false);
 const confirmed=confirmedGiftItem(turn);
 const open=turn.status==="OPEN";
 const intent=giftIntent(turn,scope,"SELECT",selected);
 const send=async(action:"SELECT"|"SKIP")=>{
  if(pending.current)return;
  const next=giftIntent(turn,scope,action,action==="SELECT"?selected:null);
  if(!next)return;
  pending.current=true;setBusy(true);setError(false);
  // A successful submission is not itself a grant receipt. Keep the intent locked until the adapter supplies a new authoritative turn.
  try{await submit(next);}catch{pending.current=false;setBusy(false);setError(true);}
 };
 return <section className={ops.panel} data-tos-ops="panel" data-student-house-gift="" aria-label="Quà check-in Pinoria">
  <div className={ops.panelTitle} data-tos-ops="panelTitle"><h3>Quà check-in Pinoria</h3><span>Miễn phí · 1 món / lượt</span></div>
  <p className={styles.name}>{turn.learnerName}</p>
  {open?<><p className={ops.meta}>{asyncWearing?"Xác nhận món học viên chọn, hoặc bỏ qua. Avatar sẽ tự cập nhật trang bị khi hệ thống xử lý.":"Xác nhận món học viên chọn trên TV, hoặc bỏ qua. Không thay đổi trang bị Avatar."}</p>
   {turn.items.length?<div className={styles.options} role="group" aria-label="Vật phẩm có thể nhận">
    {turn.items.map(item=><button type="button" className={ops.option+" "+styles.option} key={item.itemId} aria-pressed={selected===item.itemId} disabled={busy} onClick={()=>{setSelected(item.itemId);setError(false);}}>
     {/* eslint-disable-next-line @next/next/no-img-element */}
     <img alt="" draggable={false} src={"data:"+item.image.mimeType+";base64,"+item.image.bytesBase64}/><strong>{item.displayName}</strong>
    </button>)}
   </div>:<p className={ops.empty}>Không có vật phẩm mới cho lượt này.</p>}
   {error?<p role="alert" className={ops.callout}>{asyncWearing?"Chưa xác nhận được việc tiếp nhận yêu cầu. Kiểm tra lại trước khi thử lại; vẫn có thể check-out.":"Chưa xác nhận được kết quả. Kiểm tra lại trước khi thử lại; vẫn có thể check-out."}</p>:null}
   <div className={styles.actions}><button type="button" className={ops.secondary} disabled={busy} onClick={()=>void send("SKIP")}>Bỏ qua</button>
    <button type="button" className={ops.primary} disabled={busy||!intent} onClick={()=>void send("SELECT")}>{busy?(asyncWearing?"Đang gửi yêu cầu…":"Đang xác nhận…"):"Xác nhận nhận quà"}</button></div>
   <span role="status" className={ops.meta}>{busy?(asyncWearing?"Đang chờ tiếp nhận yêu cầu.":"Đang chờ xác nhận hệ thống."):"TV chỉ trình chiếu; check-in/out vẫn độc lập."}</span>
  </>:<p role="status" className={ops.callout}>{confirmed?"Đã nhận: "+confirmed.displayName:"Đã bỏ qua quà check-in."}</p>}
 </section>;
}
