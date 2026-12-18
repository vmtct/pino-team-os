"use client";
import { useState } from "react";
import type { DressingItem } from "@/lib/pinoria-tv-dressing-read";
import styles from "./dressing-avatar-scene.module.css";
import { HOUSE_ASSETS } from "./ambient-house-runtime";
import "../components/tos-ds/tokens.css";

/** Stable positions keep the sparkle pattern identical across scene transitions. */
export function TvSparkles() {
  return <div className={styles.sparkles} aria-hidden="true">
    {Array.from({length:44},(_,i)=><i key={i} style={{
      left:(i*61)%99+"%", top:(i*47)%98+"%", fontSize:9+i%14, animationDelay:-i*.31+"s",
    }}>✦</i>)}
  </div>;
}

function giftLabel(label:string) {
  switch(label.trim().toLowerCase()){
    case "birthday-hat": return "Mũ tiệc";
    case "conical-hat": return "Nón lá";
    case "hologram-wings": return "Cánh tiên";
    default: return label;
  }
}

/** PAP-2041 approved display-only scene. Failed images are omitted, never substituted. */
export function DressingAvatarScene({name,items,giftReceipt}:{name:string;items:readonly DressingItem[];giftReceipt?:DressingItem|null}) {
  const [failed,setFailed]=useState<ReadonlySet<string>>(()=>new Set());
  const visible=items.filter(item=>!failed.has(item.itemId));
  // Receipt is a separately authorized, exact Visit projection, never a local selection.
  const received=giftReceipt?visible.find(item=>item.itemId===giftReceipt.itemId&&item.displayName===giftReceipt.displayName&&item.image.mimeType===giftReceipt.image.mimeType&&item.image.bytesBase64===giftReceipt.image.bytesBase64):undefined;
  const presented=received?[received]:visible;
  return <section data-tos-system="" data-dressing-avatar="" className={styles.scene} aria-label="Dressing Avatar">
    <div className={styles.houseBackdrop} aria-hidden="true">
      <div className={styles.houseLayers}>
      {[HOUSE_ASSETS.back,HOUSE_ASSETS.mid,HOUSE_ASSETS.front].map(src=><img key={src} src={src} alt="" draggable={false}/>)}
      </div>
    </div>
    <TvSparkles/>
    <div className={styles.frame} data-empty={visible.length===0}>
      <header className={styles.copy}>
      {received?<h1>Chúc mừng {name}!</h1>:<h1>{visible.length ? "Chọn một món quà nhé!" : "Hôm nay không có vật phẩm mới rồi!"}</h1>}
      {received && <p>Con đã nhận {giftLabel(received.displayName)}!</p>}
      </header>
      {presented.length>0?<div className={styles.items} data-item-count={presented.length} data-gift-received={received?"true":"false"}>
        {presented.map(item=><div key={item.itemId} data-dressing-item-id={item.itemId} className={styles.card}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={"data:"+item.image.mimeType+";base64,"+item.image.bytesBase64} alt="" onError={()=>setFailed(previous=>new Set([...previous,item.itemId]))} />
          <strong>{giftLabel(item.displayName)}</strong>
        </div>)}
      </div>:null}
    </div>
  </section>;
}
