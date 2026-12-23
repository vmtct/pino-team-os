"use client";
/** PAP-1356 / PAP-1456 / Epic PAP-1097 / PNR-WARD: shareable Core Self character composition.
 * PINO DS owns A/B responsive columns and chrome. Canvas owns ONLY dynamic pixels;
 * Feature CSS constrains display size only; no synthetic Item, arbitrary R2 key or z editing.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import {avatarItemGeometry,AVATAR_CANVAS} from "@/lib/pinoria-avatar-calibration";
import styles from "./SelfLoadoutPreview.module.css";
import {finishAtomicSelfFrame,type AtomicSelfFrame} from "./atomic-self-preview-plan";

const SLOTS=["AURA_GROUND","AURA_BACK","BACK","OUTFIT","HAIR","FACE","HEADWEAR","PATH_MARK"] as const;
type Slot=typeof SLOTS[number];
type Snapshot={headwearPaired?:boolean;itemId:string;displayName:string;positionX:number;positionY:number;scale:number;rotationDegrees:number|null};
type PreviewData={version:number;slots:Record<Slot,Snapshot|null>;renderStack:readonly string[]};
type SetPreviewData={setItemId:string;version:number;members:readonly (Snapshot & {slot:string})[]};
const isSlot=(layer:string):layer is Slot=>(SLOTS as readonly string[]).includes(layer);
const BASE_URL="https://assets.pinohouse.art/pinoria/char-base.png"; // S1 public asset: verified 200 image/png.
const {width:WIDTH,height:HEIGHT}=AVATAR_CANVAS; // Portrait 9:16; geometry is rendering, not DS color/style policy.

function safe(item:Snapshot):boolean {
  return Number.isFinite(item.positionX)&&item.positionX>=-1&&item.positionX<=1 &&
    Number.isFinite(item.positionY)&&item.positionY>=-1&&item.positionY<=1 &&
    Number.isFinite(item.scale)&&item.scale>0&&item.scale<=10 &&
    (item.rotationDegrees===null||(Number.isFinite(item.rotationDegrees)&&item.rotationDegrees>=-360&&item.rotationDegrees<=360));
}
function drawCalibratedItem(
  ctx:CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D,
  img:HTMLImageElement,
  item:Snapshot,
) {
  const geometry=avatarItemGeometry(item,{width:img.naturalWidth,height:img.naturalHeight});
  if(!geometry)return;
  ctx.save();
  ctx.translate(geometry.x,geometry.y);
  ctx.rotate(((item.rotationDegrees??0)*Math.PI)/180);
  ctx.scale(item.scale,item.scale);
  ctx.drawImage(img,geometry.imageX,geometry.imageY,geometry.width,geometry.height);
  ctx.restore();
}
function imageFrom(src:string,signal:AbortSignal):Promise<HTMLImageElement>{
  return new Promise((resolve,reject)=>{
    const img=new Image();
    img.decoding="async";
    const clear=()=>{img.onload=null;img.onerror=null;signal.removeEventListener("abort",abort);};
    const abort=()=>{clear();img.src="";reject(new Error("ABORTED"));};
    img.onload=()=>{clear();resolve(img);};
    img.onerror=()=>{clear();reject(new Error("MEDIA_UNAVAILABLE"));};
    signal.addEventListener("abort",abort,{once:true});
    if(signal.aborted){abort();return;}
    // Same-origin BO media carries Staff cookie automatically; public base is freely readable.
    img.src=src;
  });
}

/** Bounded, format-independent check of decoded foreground pixels (PNG/WebP/etc.).
 * Keep this canvas separate: the public CHAR_BASE can taint the display canvas.
 * This is a suitability sample, not a full-image transparency certification.
 */
function opaqueForeground(img:HTMLImageElement):boolean {
  // Offscreen sampling keeps image validation outside the approved TDD DOM shell.
  const sample=new OffscreenCanvas(8,8);
  const ctx=sample.getContext("2d",{willReadFrequently:true});
  if(!ctx)throw new Error("ALPHA_SAMPLE_UNAVAILABLE");
  ctx.drawImage(img,0,0,8,8);
  const pixels=ctx.getImageData(0,0,8,8).data;
  for(let alpha=3;alpha<pixels.length;alpha+=4){
    if(pixels[alpha]!==255)return false;
  }
  return true;
}

export function SelfLoadoutEditorLayout({preview,children}:{preview:ReactNode;children:ReactNode}){
  return <div className="pds-properties" data-pds-variant="detail">
    <div className="pds-property-grid">{preview}<div className="pds-property-section">{children}</div></div>
  </div>;
}

/** Render the immutable Core layer order. BO and TV may supply different authorized slot URLs. */
async function headwearPair(url:string,version:number,signal:AbortSignal){
  const u=new URL(url,window.location.href);
  if(u.origin!==window.location.origin)throw Error("INVALID_MEDIA_ORIGIN");
  const [back,front]=await Promise.all(["back","front"].map(layer=>{
    const part=new URL(u);part.searchParams.set("layer",layer);part.searchParams.set("version",String(version));
    return imageFrom(part.href,signal);
  }));
  signal.throwIfAborted();
  if(!back||!front||back.naturalWidth!==front.naturalWidth||back.naturalHeight!==front.naturalHeight||
     opaqueForeground(back)||opaqueForeground(front))throw Error("INVALID_HEADWEAR_PAIR");
  return {front,back};
}
export function SelfLoadoutPreview({loadout,mediaSrc,activeSet,setMemberSrc}:{
  loadout:PreviewData|null;mediaSrc:(slot:Slot)=>string;
  activeSet?:SetPreviewData|null;setMemberSrc?:(index:number)=>string;
}){
  const canvas=useRef<HTMLCanvasElement|null>(null);
  const [missing,setMissing]=useState<string[]>([]);
  const [mediaWarnings,setMediaWarnings]=useState<{opaque:string[];unchecked:string[]}>({opaque:[],unchecked:[]});
  useEffect(()=>{
    const target=canvas.current;
    if(!target)return;
    if(!loadout&&!activeSet){target.getContext("2d")?.clearRect(0,0,WIDTH,HEIGHT);return;}
    const ctx=target.getContext("2d");
    if(!ctx)return;
    const ctl=new AbortController();
    const draw=async()=>{
      ctx.clearRect(0,0,WIDTH,HEIGHT);
      const unavailable:string[]=[];
      const opaque:string[]=[],unchecked:string[]=[];
      let afterBase=false;
      // Active Set is a separate saved 9:16 composition, never the eight base slots.
      // Draw onto an opaque backing first, then commit the frame only when ALL
      // members are authorized, decoded and fit for alpha composition.
      if(activeSet){
        try{
          if(!setMemberSrc || !activeSet.members.length || activeSet.members.length>8)throw Error("SET_MEDIA_UNAVAILABLE");
          const backing=new OffscreenCanvas(WIDTH,HEIGHT);
          const painter=backing.getContext("2d");
          if(!painter)throw Error("SET_CANVAS_UNAVAILABLE");
          painter.fillStyle="white";painter.fillRect(0,0,WIDTH,HEIGHT);
          const hatIndex=activeSet.members.findIndex(m=>m.slot==="HEADWEAR"&&m.headwearPaired);
          const hat=activeSet.members[hatIndex];
          const pair=hat&&safe(hat)?await headwearPair(setMemberSrc(hatIndex),activeSet.version,ctl.signal):null;
          if(hat&&pair)drawCalibratedItem(painter,pair.back,hat);
          const base=await imageFrom(BASE_URL,ctl.signal);
          if(ctl.signal.aborted)return;
          painter.save();painter.globalAlpha=.35;painter.drawImage(base,0,0,WIDTH,HEIGHT);painter.restore();
          const seen=new Set<string>();
          for(let index=0;index<activeSet.members.length;index++){
            if(ctl.signal.aborted)return;
            const member=activeSet.members[index]!;
            if(!isSlot(member.slot) || seen.has(member.slot) || !safe(member))throw Error("SET_MEMBER_INVALID");
            seen.add(member.slot);
            const url=setMemberSrc(index);
            if(new URL(url,window.location.href).origin!==window.location.origin)throw Error("SET_ORIGIN_INVALID");
            const img=index===hatIndex&&pair?pair.front:await imageFrom(url,ctl.signal);
            if(ctl.signal.aborted)return;
            // Set members are calibrated transparent sprites. A fully opaque
            // member would hide other members and be an unapproved full-frame asset.
            if(opaqueForeground(img))throw Error("SET_MEMBER_OPAQUE");
            drawCalibratedItem(painter,img,member);
          }
          if(!["HAIR","FACE","OUTFIT"].every(slot=>seen.has(slot)))throw Error("SET_INCOMPLETE");
          ctx.drawImage(backing,0,0,WIDTH,HEIGHT);
          if(!ctl.signal.aborted){setMissing([]);setMediaWarnings({opaque:[],unchecked:[]});}
        }catch{
          if(ctl.signal.aborted)return;
          ctx.clearRect(0,0,WIDTH,HEIGHT);
          setMissing(["SET"]);setMediaWarnings({opaque:[],unchecked:[]});
        }
        return;
      }
      if(!loadout)return;
      const hat=loadout.slots.HEADWEAR;
      let pair:Awaited<ReturnType<typeof headwearPair>>|null=null;
      if(hat?.headwearPaired&&safe(hat)){
        try{pair=await headwearPair(mediaSrc("HEADWEAR"),loadout.version,ctl.signal)}
        catch{if(!ctl.signal.aborted)setMissing(["HEADWEAR"]);return}
      }
      for(const layer of loadout.renderStack){
        if(ctl.signal.aborted)return;
        const base=layer==="CHAR_BASE";
        if(base)afterBase=true;
        if(!base&&!isSlot(layer))continue;
        const item=base?null:loadout.slots[layer as Slot];
        if(!base&&!item)continue;
        if(item&&!safe(item)){unavailable.push(layer);continue;}
        try{
          const url=base?BASE_URL:mediaSrc(layer as Slot);
          // A renderer is never allowed to send session cookies to an unknown media host.
          if(!base&&new URL(url,window.location.href).origin!==window.location.origin){
            unavailable.push(layer);continue;
          }
          const img=layer==="HEADWEAR"&&pair?pair.front:await imageFrom(url,ctl.signal);
          if(ctl.signal.aborted)return;
          if(!base&&afterBase&&layer!=="AURA_GROUND"&&layer!=="AURA_BACK"){
            try{
              if(opaqueForeground(img)){opaque.push(layer);continue;}
            }catch{
              unchecked.push(layer);continue;
            }
          }
          if(base){
            ctx.save();
            if(hat&&pair)drawCalibratedItem(ctx,pair.back,hat);
            ctx.globalAlpha=.35; // S1 confirmed CHAR_BASE treatment.
            ctx.drawImage(img,0,0,WIDTH,HEIGHT);
            ctx.restore();
          } else if(item){
            drawCalibratedItem(ctx,img,item);
          }
        }catch{
          if(ctl.signal.aborted)return;
          unavailable.push(layer);
        }
      }
      if(!ctl.signal.aborted){setMissing(unavailable);setMediaWarnings({opaque,unchecked});}
    };
    void draw();
    return ()=>ctl.abort();
  },[loadout,mediaSrc,activeSet,setMemberSrc]);
  return <figure className="pds-property-section" aria-label="Composition Preview">
    <h3 className="pds-property-heading">Composition Preview</h3>
    <canvas className={styles.canvas} ref={canvas} width={WIDTH} height={HEIGHT} aria-label="Pinoria Self: 9:16 theo các lớp đã lưu">
      Không hỗ trợ Canvas để hiển thị Self.
    </canvas>
    <figcaption className="pds-property-text">
      Preview shows authorized saved media only.
      {missing.length>0&&<p role="alert">Chưa tải được: {missing.join(", ")} (authorized media unavailable).</p>}
      {mediaWarnings.opaque.length>0&&<p role="alert">Item media không phù hợp để ghép lớp (opaque: mẫu alpha không có vùng trong suốt): {mediaWarnings.opaque.join(", ")}. Đã bỏ qua hình trong preview để không che Self; trang bị đã lưu không thay đổi.</p>}
      {mediaWarnings.unchecked.length>0&&<p role="alert">Không kiểm tra được độ trong suốt của Item media: {mediaWarnings.unchecked.join(", ")}. Đã bỏ qua hình trong preview; trang bị đã lưu không thay đổi.</p>}
    </figcaption>
  </figure>;
}

/** PAP-2186: reuse the exact calibrated Self geometry, base treatment and alpha
 * checks above. Only validated blobs may enter this mode. Never fetch an
 * arbitrary layer URL or display a partially decoded private frame.
 */
export function SelfLoadoutAtomicPreview({frame,reattest}:{frame:AtomicSelfFrame;reattest:(signal:AbortSignal)=>Promise<void>}){
 const canvas=useRef<HTMLCanvasElement|null>(null);
 const [state,setState]=useState<"loading"|"ready"|"error">("loading");
 useEffect(()=>{
  const target=canvas.current;if(!target)return;
  const ctx=target.getContext("2d"),ctl=new AbortController();
  let active=true;
  const render=async()=>{
   if(!active)return;
   setState("loading");ctx?.clearRect(0,0,WIDTH,HEIGHT);
   try{
    if(!ctx)throw Error("CANVAS_UNAVAILABLE");
    const backing=new OffscreenCanvas(WIDTH,HEIGHT),painter=backing.getContext("2d");
    if(!painter)throw Error("CANVAS_UNAVAILABLE");
    if(frame.mode==="set"){painter.fillStyle="white";painter.fillRect(0,0,WIDTH,HEIGHT)}
    await finishAtomicSelfFrame(frame,ctl.signal,async step=>{
     if(step.kind==="base"){
      const base=await imageFrom(BASE_URL,ctl.signal);ctl.signal.throwIfAborted();
      painter.save();painter.globalAlpha=.35;painter.drawImage(base,0,0,WIDTH,HEIGHT);painter.restore();
     }else{
      // Created only from the already verified, bounded frame blob.
      const url=URL.createObjectURL(step.layer.blob);
      try{
       const img=await imageFrom(url,ctl.signal);ctl.signal.throwIfAborted();
       if(!img.naturalWidth||!img.naturalHeight||!safe(step.layer)||(step.checkAlpha&&opaqueForeground(img)))throw Error("MEDIA_UNAVAILABLE");
       drawCalibratedItem(painter,img,step.layer);
      }finally{URL.revokeObjectURL(url)}
     }
    },()=>reattest(ctl.signal));
    if(!active||ctl.signal.aborted)return;
    ctx.drawImage(backing,0,0,WIDTH,HEIGHT);
    setState("ready");
   }catch{
    if(!active||ctl.signal.aborted)return;
    ctx?.clearRect(0,0,WIDTH,HEIGHT);setState("error");
   }
  };
  void Promise.resolve().then(render);
  return ()=>{active=false;ctl.abort();ctx?.clearRect(0,0,WIDTH,HEIGHT)};
 },[frame,reattest]);
 return <figure aria-label="Avatar đã lưu" data-world-atomic-preview={state} className={"pds-property-section "+styles.atomicFrame}>
  <canvas ref={canvas} className={styles.canvas+" "+styles.atomicCanvas} width={WIDTH} height={HEIGHT} aria-label="Avatar đã lưu: 9:16"/>
  <figcaption className="pds-property-text" role={state==="error"?"alert":"status"}>{state==="ready"?"Avatar đã lưu":state==="loading"?"Đang tải Avatar…":"Không tải được Avatar. Vui lòng tải lại World."}</figcaption>
 </figure>;
}
