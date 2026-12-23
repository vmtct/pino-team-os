"use client";
import {useEffect,useRef,useState} from "react";
import {projectReceptionDay,type ReceptionDayVisit} from "@/lib/tos-reception-day-api";
import {GIFT_STATION,createGiftCoreClient,parseGiftStation} from "@/lib/pap2768-student-house-core-client";
import {giftIntent,type GiftTurn} from "@/lib/pap2768-student-house-gift";
import {StationHouseGift,type StationGiftAdapter} from "./StationHouseGift";
import {giftChannel} from "@/lib/pap2768-center-gift";
import ops from "./ops.module.css";

export function CenterGift({centerId,localDate}:{centerId:string;localDate:string}){
 const [visits,setVisits]=useState<ReceptionDayVisit[]>([]);
 const [selected,select]=useState("");
 const [refresh,reload]=useState(0);
 const [adapter,show]=useState<StationGiftAdapter>();
 const [status,note]=useState("");
 const [busy,lock]=useState(false);
 const pending=useRef(false);
 useEffect(()=>{
  if(!adapter||!selected||typeof BroadcastChannel==="undefined")return;
  const channel=new BroadcastChannel(giftChannel(centerId));
  channel.postMessage(selected);
  const heartbeat=setInterval(()=>channel.postMessage(selected),12000);
  return ()=>{clearInterval(heartbeat);channel.close();};
 },[adapter,selected,centerId]);
 useEffect(()=>{
  const life=new AbortController(),{signal}=life;
  const options={signal,credentials:"same-origin",cache:"no-store",redirect:"error"} as const;
  const roster=async()=>{
   const r=await fetch("/api/tos-learning/arrival-desk?"+new URLSearchParams({centerId,localDate}),options);
   if(!r.ok)throw Error();
   const model=projectReceptionDay((await r.json()).data,centerId,localDate);
   signal.throwIfAborted();
   return Object.values(model.activeVisits).filter(v=>v.checkedOutAt===null);
  };
  async function read(){
   show(undefined);note("Đang kiểm tra lượt đến…");
   const rows=await roster();
   signal.throwIfAborted();
   setVisits(rows);
   const visit=rows.find(v=>v.id===selected);
   if(!visit){note(!rows.length?"Chưa có học viên tại PINO.":selected?"Lượt đã đóng. Hãy chọn lại học viên.":"");return;}
   const query={centerId,visitId:visit.id,policyRef:"tvp2-house-ambient-"+centerId};
   const r=await fetch("/api/tos-learning/"+GIFT_STATION+"?"+new URLSearchParams({...query,visitVersion:String(visit.version)}),options);
   signal.throwIfAborted();
   if(r.status===403){note("Bạn chưa có quyền xử lý quà cho lượt này.");return;}
   if(!r.ok)throw Error();
   const raw=await r.json();
   signal.throwIfAborted();
   // Only Core resolves the Avatar. Never send a caller-supplied Self.
   const scope={...query,visitVersion:visit.version,selfId:raw?.data?.scope?.selfId};
   const choice=parseGiftStation(raw,scope);
   if(!choice)throw Error();
   if(choice.phase==="RESOLVED"){note("Lượt này đã được xử lý.");return;}
   if(!choice.items.length){note("Không có quà mới cho lượt này.");return;}
   const turn:GiftTurn={centerId,visitId:visit.id,learnerName:visit.displayName,offerRevision:refresh+1,items:choice.items,status:"OPEN",awardedItemId:null};
   note("");
   show({turn,canChoose:true,presentation:"ASYNC_WEARING",async submit(intent){
    signal.throwIfAborted();
    const next=giftIntent(turn,{centerId,authorizedCenterIds:[centerId],canChoose:true},intent.action,intent.itemId);
    if(pending.current||!next||Object.keys(next).some(k=>next[k as keyof typeof next]!==intent[k as keyof typeof intent]))throw Error();
    pending.current=true;lock(true);
    try{
     const current=(await roster()).find(v=>v.id===visit.id);
     if(!current||current.studentProfileId!==visit.studentProfileId||current.version!==visit.version||current.checkedInAt!==visit.checkedInAt)throw Error();
     const key=["gift",visit.id,choice.offerToken,next.action,next.itemId??"skip"].join(":");
     const client=createGiftCoreClient(scope,{fetch:(input,init)=>window.fetch(input,init),verify:async()=>{signal.throwIfAborted();return scope;}});
     const receipt=await client.submit(choice,next.action,next.itemId,key,signal);
     signal.throwIfAborted();
     show(undefined);
     note(receipt.state==="SKIPPED"?"Đã bỏ qua.":receipt.state==="FAILED"?"Cấp quà thất bại.":"Đã tiếp nhận yêu cầu.");
    }catch{
     if(!signal.aborted){show(undefined);note("Chưa xác minh được kết quả. Hãy tải lại trước khi thử tiếp.");}
    }finally{pending.current=false;if(!signal.aborted)lock(false);}
   }});
  }
  void read().catch(()=>{if(!signal.aborted)note("Chưa tải được thông tin quà. Hãy thử lại.");});
  return ()=>life.abort();
 },[centerId,localDate,selected,refresh]);
 return <section className={ops.panel} aria-label="Quà cho học viên đang có mặt">
  <div className={ops.panelTitle}><h3>Quà check-in</h3>
   <button className={ops.secondary} disabled={busy} onClick={()=>{show(undefined);reload(n=>n+1);}}>Tải lại</button>
  </div>
  <select aria-label="Học viên đang ở PINO" className={ops.option} disabled={busy} value={selected} onChange={e=>{show(undefined);select(e.target.value);}}>
   <option value="">Chọn học viên đang ở PINO</option>
   {visits.map(v=><option key={v.id} value={v.id}>{v.displayName} · {new Date(v.checkedInAt).toLocaleTimeString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",hour:"2-digit",minute:"2-digit"})}</option>)}
  </select>
  {status&&<p role="status">{status}</p>}
  {adapter&&<StationHouseGift key={selected} adapter={adapter} centerId={centerId} authorizedCenterIds={[centerId]}/>}
 </section>;
}
