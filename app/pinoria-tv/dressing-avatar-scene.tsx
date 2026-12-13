"use client";
import { useState } from "react";
import type { DressingItem } from "@/lib/pinoria-tv-dressing-read";
import styles from "./dressing-avatar-scene.module.css";
import { HOUSE_ASSETS } from "./ambient-house-runtime";
import "../components/tos-ds/tokens.css";

/** PAP-2041 approved display-only scene. Failed images are omitted, never substituted. */
export function DressingAvatarScene({name,items,giftReceipt}:{name:string;items:readonly DressingItem[];giftReceipt?:DressingItem|null}) {
  const [failed,setFailed]=useState<ReadonlySet<string>>(()=>new Set());
  const visible=items.filter(item=>!failed.has(item.itemId));
  // Receipt is a separately authorized, exact Visit projection, never a local selection.
  const received=giftReceipt?visible.find(item=>item.itemId===giftReceipt.itemId&&item.displayName===giftReceipt.displayName&&item.image.mimeType===giftReceipt.image.mimeType&&item.image.bytesBase64===giftReceipt.image.bytesBase64):undefined;
  const presented=received?[received]:visible;
  return <section data-tos-system="" data-dressing-avatar="" className={styles.scene} aria-label="Dressing Avatar">
    <div className={styles.houseBackdrop} aria-hidden="true">
      {[HOUSE_ASSETS.back,HOUSE_ASSETS.mid,HOUSE_ASSETS.front].map(src=><img key={src} src={src} alt="" draggable={false}/>)}
    </div>
    <div className={styles.frame} data-empty={visible.length===0}>
      <header className={styles.copy}>
      <span className={styles.eyebrow}>DRESSING AVATAR</span>
      {received?<h1>Chúc mừng {name}!</h1>:<h1>Nay {name} mặc gì đi học?</h1>}
      <p>{received?"Con đã nhận "+received.displayName+"!":visible.length?"Những vật phẩm Avatar con chưa sở hữu.":"Hôm nay không có vật phẩm mới rồi!"}</p>
      </header>
      {presented.length>0?<div className={styles.items} data-item-count={presented.length} data-gift-received={received?"true":undefined}>
        {presented.map(item=><div key={item.itemId} data-dressing-item-id={item.itemId} className={styles.card}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={"data:"+item.image.mimeType+";base64,"+item.image.bytesBase64} alt="" onError={()=>setFailed(previous=>new Set([...previous,item.itemId]))} />
          <strong>{item.displayName}</strong>
        </div>)}
      </div>:null}
    </div>
  </section>;
}
