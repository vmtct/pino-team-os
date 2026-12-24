"use client";
import {useState,useRef} from "react";
import type {BoRecord} from "@/lib/bo-registration";
import styles from "./WorldStage.module.css";
import {assetUrl} from "./asset-url";
export function AvatarComposite({name="Avatar"}:{name?:string}){
 // Synthetic, transparent layered character for local review. Same source in World and Loadout fixture.
 return <svg className={styles.composite} viewBox="0 0 120 190" role="img" aria-label={name+" · Avatar"} data-world-avatar-composite><ellipse cx="60" cy="175" rx="42" ry="10" fill="#666" opacity=".16"/><g data-slot="AURA_BACK" opacity=".38" fill="#edc976"><circle cx="60" cy="77" r="47"/></g><g data-slot="BACK" fill="#c0d6dc"><path d="M43 94Q2 53 13 113L48 133M77 94Q118 53 107 113L72 133"/></g><g data-slot="CHAR_BASE" fill="#edc9a5"><circle cx="60" cy="55" r="30"/><rect x="44" y="83" width="32" height="63" rx="14"/><rect x="42" y="130" width="15" height="41" rx="7"/><rect x="63" y="130" width="15" height="41" rx="7"/></g><g data-slot="OUTFIT" fill="#487d83"><path d="M39 91Q60 102 81 91L90 143H30Z"/><path d="M39 93L18 122 29 130 47 105M81 93L102 122 91 130 73 105"/></g><g data-slot="HAIR" fill="#5c433d"><path d="M28 54Q26 13 62 15Q97 17 93 57L79 37 53 51 39 36Z"/><path d="M29 49Q18 68 35 83L40 69M91 49Q103 68 85 83L80 69"/></g><g data-slot="FACE" fill="#473c38"><circle cx="48" cy="60" r="3"/><circle cx="71" cy="60" r="3"/><path d="M55 71Q60 76 65 71" fill="none" stroke="#a85a57" strokeWidth="2"/></g><g data-slot="HEADWEAR" fill="#d4ab63"><path d="M46 25L37 8 54 15 60 3 68 15 84 8 75 25Z"/></g><g data-slot="PATH_MARK" fill="#e6be69"><circle cx="60" cy="113" r="5"/></g></svg>;
}
function Backdrop(){return <svg viewBox="0 0 960 540" aria-hidden="true" preserveAspectRatio="xMidYMid slice"><rect width="960" height="540" fill="#c5dce1"/><circle cx="740" cy="105" r="46" fill="#ffedbc"/><path d="M0 342Q145 190 310 345T630 320T960 300V540H0" fill="#9caf91"/><path d="M0 420Q240 300 468 440T960 390V540H0" fill="#789b80"/><path d="M0 500Q240 445 520 515T960 460V540H0" fill="#517968"/></svg>}
export function WorldStage({scene,layers,avatar,unlocked,empty="Chưa có cảnh",selected,onSelect,onCalibrate}:{scene?:BoRecord;layers:BoRecord[];avatar?:string;unlocked?:string[];empty?:string;selected?:string;onSelect?:(id:string)=>void;onCalibrate?:(id:string,x:number,y:number)=>void}){
 const [dimensions,setDimensions]=useState<Record<string,{w:number;h:number}>>({});
 const stage=useRef<SVGSVGElement>(null),drag=useRef<{id:string;px:number;py:number;x:number;y:number;w:number;h:number}|null>(null);
 const clamp=(n:number)=>Math.round(Math.max(0,Math.min(100,n))*10)/10;
 const cw=Number(scene?.canvasWidth)||1920,ch=Number(scene?.canvasHeight)||1080;
 if(!scene)return <p className="v24-audit-empty" role="status">{empty}</p>;
 return <svg ref={stage} className={styles.stage} viewBox={"0 0 "+cw+" "+ch} data-world-stage aria-label={String(scene.name)} role="group">
 <rect width={cw} height={ch} fill="var(--surface,#fff)"/>
 {layers.filter(l=>l.enabled!==false&&(l.kind!=="MEDIA"||!unlocked||unlocked.includes(l.id))).sort((a,b)=>Number(a.z)-Number(b.z)).map(l=>{
 const bg=l.kind==="BACKGROUND",character=l.kind==="CHARACTER",editable=!!onCalibrate&&!bg;
 const media=l.kind==="MEDIA"&&typeof l.mediaData==="string"&&/^data:image\/(?:png|gif);base64,/i.test(l.mediaData);
 const remote=assetUrl(l.assetKey),src=media?String(l.mediaData):remote,actual=src?dimensions[src]:undefined;
 const measure=(w:number,h:number)=>{if(!src||w<=0||h<=0)return;setDimensions(prev=>prev[src]?.w===w&&prev[src]?.h===h?prev:{...prev,[src]:{w,h}})};
 if(bg)return remote?<image key={l.id} data-layer-id={l.id} data-layer-kind="BACKGROUND" href={remote} width={cw} height={ch} preserveAspectRatio="xMidYMid meet"/>:<g key={l.id} data-layer-id={l.id} data-layer-kind="BACKGROUND"><svg width={cw} height={ch} viewBox="0 0 960 540"><Backdrop/></svg></g>;
 const w=character?cw*.2:Math.min(cw,Math.max(1,Number(l.mediaWidth??actual?.w??192))),h=character?ch*.58:Math.min(ch,Math.max(1,Number(l.mediaHeight??actual?.h??192)));
 const x=-w/2,y=l.anchor==="BOTTOM_CENTER"?-h:-h/2,scale=Number(l.scale??100)/100;
 const transform="translate("+(Number(l.x??50)*cw/100)+" "+(Number(l.y??50)*ch/100)+") rotate("+Number(l.rotation??0)+") scale("+scale+")";
 return <g key={l.id} data-layer-id={l.id} data-layer-kind={String(l.kind)} data-calibration-selected={selected===l.id} data-media-ready={media||!!actual||undefined} transform={transform} role={editable?"button":undefined} tabIndex={editable?0:undefined} aria-label={editable?"Calibrate "+l.name:undefined} aria-pressed={editable?selected===l.id:undefined}
 onPointerDown={editable?e=>{if(e.button!==0)return;const rect=stage.current?.getBoundingClientRect();if(!rect||!rect.width||!rect.height)return;e.preventDefault();e.currentTarget.focus({preventScroll:true});onSelect?.(l.id);drag.current={id:l.id,px:e.clientX,py:e.clientY,x:Number(l.x??50),y:Number(l.y??50),w:rect.width,h:rect.height};e.currentTarget.setPointerCapture(e.pointerId)}:undefined}
 onPointerMove={editable?e=>{const d=drag.current;if(d?.id===l.id&&e.currentTarget.hasPointerCapture(e.pointerId))onCalibrate?.(l.id,clamp(d.x+(e.clientX-d.px)/d.w*100),clamp(d.y+(e.clientY-d.py)/d.h*100))}:undefined}
 onPointerUp={editable?e=>{drag.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)}:undefined} onPointerCancel={()=>{drag.current=null}}
 onKeyDown={editable?e=>{const k=e.key,step=e.shiftKey?5:1;if(k==="Enter"||k===" "){e.preventDefault();onSelect?.(l.id);return}if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(k))return;e.preventDefault();onSelect?.(l.id);onCalibrate?.(l.id,clamp(Number(l.x??50)+(k==="ArrowLeft"?-step:k==="ArrowRight"?step:0)),clamp(Number(l.y??50)+(k==="ArrowUp"?-step:k==="ArrowDown"?step:0)))}:undefined}>
 {editable&&<rect x={x} y={y} width={w} height={h} fill="transparent" pointerEvents="all"/>}
 {character?<foreignObject x={x} y={y} width={w} height={h} pointerEvents="none">{avatar?<AvatarComposite name={avatar}/>:<div className={styles.anchor}><span className="datatag">Avatar Anchor</span></div>}</foreignObject>:src?<foreignObject x={x} y={y} width={w} height={h} pointerEvents="none">{l.mediaType==="WEBM"&&!media?<video className={styles.layerMedia} src={src} poster={assetUrl(l.posterAssetKey)??undefined} autoPlay loop muted playsInline onLoadedMetadata={e=>measure(e.currentTarget.videoWidth,e.currentTarget.videoHeight)}/>:<img className={styles.layerMedia} src={src} alt={String(l.name)} draggable={false} onLoad={e=>measure(e.currentTarget.naturalWidth,e.currentTarget.naturalHeight)}/>}</foreignObject>:<text x={0} y={0} textAnchor="middle" fill="currentColor" fontSize={ch/36}>{String(l.name)}</text>}
 {editable&&selected===l.id&&<rect x={x} y={y} width={w} height={h} stroke="var(--ds-primary,#812c4b)" strokeDasharray="6 5" fill="none" strokeWidth={2} vectorEffect="non-scaling-stroke" pointerEvents="none"/>}
 </g>})}
 </svg>
}
