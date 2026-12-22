"use client";
/** PAP-2031 / PNR-WISH — committed-result media is optional, never a second draw. */
import {useEffect,useState} from "react";
import {WishReveal} from "@/app/pinoria-tv/wish-shell/WishReveal"
import {valid,type Scene} from "@/app/pinoria-tv/wish-shell/model"
import styles from "./wish-reveal.module.css";
import {TosVNextButton,TosVNextCard} from "../tos-ds";
import {type CommittedWish,type WishRevealScope} from "@/lib/pls-wish-reveal-contract";
export type WishRevealLoader=(scope:WishRevealScope,signal:AbortSignal)=>Promise<unknown>;
export function TosWishReveal({receipt,centerId,learnerId,load,onDone}:{receipt:CommittedWish;centerId:string;learnerId:string;load?:WishRevealLoader;onDone:()=>void}){
 const [ready,setReady]=useState(receipt.replayed)
 const [scene,setScene]=useState<Scene|null>(null)
 useEffect(()=>{
 const c=new AbortController()
 const timeout=setTimeout(()=>c.abort(),8000)
 const timer=setTimeout(()=>setReady(true),1600)
 if(load)void Promise.resolve().then(()=>load({centerId,learnerId,eventId:receipt.eventId},c.signal)).then(raw=>{
 const r=(raw as {scene?:Scene})?.scene
 if(!c.signal.aborted&&r&&valid(r,centerId)&&r.eventId===receipt.eventId&&r.outcomes.length===receipt.count&&r.outcomes.every((x,i)=>{
 const o=receipt.outcomes[i];return x.itemId===o.itemId&&x.itemRevision===o.itemRevision&&x.rarity===o.rarity&&x.duplicate===o.duplicate
 }))setScene(r)
 }).catch(()=>{})
 return ()=>{c.abort();clearTimeout(timer);clearTimeout(timeout)}
 },[centerId,learnerId,receipt,load])
 return <TosVNextCard aria-label="Kết quả Wish">
 {!ready?<><div role="status" className={styles.crystal}>Wish đã xác nhận</div><TosVNextButton type="button" onClick={()=>setReady(true)}>Bỏ qua hiệu ứng</TosVNextButton></>:<>
 <strong>Kết quả {receipt.count} Wish</strong><p>Số dư còn lại: {receipt.balanceAfter} PLS</p>
 {scene?<div className="revealNative"><WishReveal receipt={scene} p={scene} summaryOnly done={onDone}/></div>:<>
 <ol>{receipt.outcomes.map(o=><li key={o.ordinal}>{o.rarity}★ · {o.itemId} · {o.duplicate?'Trùng':'Mới'}</li>)}</ol>
 <TosVNextButton type="button" onClick={onDone}>Hoàn tất</TosVNextButton></>}
 </>}
 </TosVNextCard>
}
