"use client";
import {useEffect,useRef,useState} from "react";
import {BoActionButton,BoActionGroup} from "@pino/design-system/react";
import {DrawerFrame} from "@/app/components/workspace-renderer/DrawerFrame";
import {REVIEW_IMAGES,REVIEW_IMAGE_LIMIT,REVIEW_SUPPORT_LIMIT,imageMagic,moveSupport,validateReviewMedia,type ReviewImage,type ReviewMediaStore} from "./mission-media-review-model";
import styles from "./MissionMediaReview.module.css";
type Target="hero"|"support"|number;
async function readImage(file:File):Promise<ReviewImage>{
 if(file.size===0||file.size>REVIEW_IMAGE_LIMIT||!imageMagic(file.type,new Uint8Array(await file.slice(0,12).arrayBuffer())))throw Error("Chọn PNG, JPEG hoặc WebP hợp lệ tối đa 4 MiB.");
 const src=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onerror=()=>reject(Error("Không đọc được ảnh."));r.onload=()=>typeof r.result==="string"?resolve(r.result):reject(Error("Không đọc được ảnh."));r.readAsDataURL(file);});
 await new Promise<void>((resolve,reject)=>{const i=new Image();i.onload=()=>i.naturalWidth>0&&i.naturalHeight>0?resolve():reject(Error("Ảnh không hợp lệ."));i.onerror=()=>reject(Error("Ảnh không hợp lệ."));i.src=src;});
 return {id:Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join(""),name:file.name,src};
}
function Picture({image}:{image:ReviewImage}){
 return <div className={styles.picture}>
 {/* eslint-disable-next-line @next/next/no-img-element */}
 <img className={styles.image} src={image.src} alt={image.name}/><span data-testid="media-image-name">{image.name}</span></div>;
}
export function MissionMediaReview({store,canManage}:{store:ReviewMediaStore;canManage:boolean}){
 const [saved,setSaved]=useState(()=>store.read()),[hero,setHero]=useState(saved.hero),[support,setSupport]=useState(saved.support);
 const [target,setTarget]=useState<Target|null>(null),[error,setError]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const [drag,setDrag]=useState<number|null>(null);
 const mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const disabled=!canManage||busy;
 const dirty=JSON.stringify([hero,support])!==JSON.stringify([saved.hero,saved.support]);
 const apply=(images:readonly ReviewImage[],where:Target)=>{
  if(!canManage||!images.length)return;
  const h=where==="hero"?images[0]!:hero;
  const s=where==="support"?[...support,...images]:typeof where==="number"?support.map((v,i)=>i===where?images[0]!:v):support;
  const invalid=validateReviewMedia(h,s);if(invalid){setError(invalid);return;}
  setHero(h);setSupport(s);setTarget(null);setError("");setMessage("");
 };
 const open=(where:Target)=>{if(!disabled){setError("");setTarget(where);}};
 const changeOrder=(from:number,to:number)=>{if(!disabled){setSupport(s=>moveSupport(s,from,to));setMessage("");}};
 const remove=(where:"hero"|number)=>{if(disabled)return;if(where==="hero")setHero(null);else setSupport(s=>s.filter((_,i)=>i!==where));setMessage("");};
 async function files(values:FileList|null){
  if(!values?.length||target===null||disabled)return;
  const where=target,selected=Array.from(values);
  if(where!=="support"&&selected.length!==1){setError("Chỉ chọn một ảnh.");return;}
  if(where==="support"&&support.length+selected.length>REVIEW_SUPPORT_LIMIT){setError("Mô phỏng tối đa 8 ảnh Support.");return;}
  setBusy(true);setError("");
  try{const images=await Promise.all(selected.map(readImage));if(mounted.current)apply(images,where);}
  catch(e){if(mounted.current)setError(e instanceof Error?e.message:"Không đọc được ảnh.");}
  finally{if(mounted.current)setBusy(false);}
 }
 const reset=()=>{const next=store.read();setSaved(next);setHero(next.hero);setSupport(next.support);setError("");setMessage("");};
 const save=()=>{if(disabled||!dirty)return;const r=store.save(saved.version,hero,support);if(!r.ok){setError(r.message);return;}setSaved(r.media);setHero(r.media.hero);setSupport(r.media.support);setError("");setMessage("Đã lưu Media mẫu. Không ghi vào Core hoặc R2.");};
 return <section className={styles.root} aria-label="Media Mission" data-testid="mission-media-review">
 <p role="status" className={styles.notice}>M1 · Dữ liệu mô phỏng, không tải ảnh lên hệ thống.</p>
 <div className={styles.heading}><div><h3>Hero</h3><p>Ảnh đại diện · 1 ảnh</p></div>{canManage&&<BoActionButton type="button" variant="secondary" disabled={disabled} onClick={()=>open("hero")}>{hero?"Thay ảnh":"Chọn ảnh"}</BoActionButton>}</div>
 <div className={styles.hero}>{hero?<><Picture image={hero}/>{canManage&&<BoActionButton type="button" variant="secondary" disabled={disabled} onClick={()=>remove("hero")}>Gỡ ảnh Hero</BoActionButton>}</>:<div className={styles.empty}>Chưa có ảnh Hero</div>}</div>
 <div className={styles.heading}><div><h3>Support</h3><p>Ảnh hỗ trợ · theo thứ tự ({support.length})</p></div>{canManage&&<BoActionButton type="button" variant="secondary" disabled={disabled||support.length>=REVIEW_SUPPORT_LIMIT} onClick={()=>open("support")}>Thêm ảnh</BoActionButton>}</div>
 {support.length?<div className={styles.grid} role="list" aria-label="Ảnh Support">{support.map((i,n)=><div className={styles.picture} role="listitem" key={i.id} draggable={!disabled} onDragStart={e=>{setDrag(n);e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",String(n));}} onDragOver={e=>{if(!disabled&&drag!==null)e.preventDefault();}} onDrop={e=>{e.preventDefault();if(drag!==null)changeOrder(drag,n);setDrag(null);}} onDragEnd={()=>setDrag(null)}><Picture image={i}/><span>#{n+1}</span>{canManage&&<div className={styles.controls}>
 <BoActionButton type="button" variant="secondary" disabled={disabled||n===0} onClick={()=>changeOrder(n,n-1)} aria-label={"Đưa ảnh "+(n+1)+" lên"}>↑</BoActionButton>
 <BoActionButton type="button" variant="secondary" disabled={disabled||n===support.length-1} onClick={()=>changeOrder(n,n+1)} aria-label={"Đưa ảnh "+(n+1)+" xuống"}>↓</BoActionButton>
 <BoActionButton type="button" variant="secondary" disabled={disabled} onClick={()=>open(n)}>Thay</BoActionButton><BoActionButton type="button" variant="secondary" disabled={disabled} onClick={()=>remove(n)}>Gỡ</BoActionButton></div>}</div>)}</div>:<div className={styles.empty}>Chưa có ảnh Support</div>}
 {error&&target===null&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 {canManage&&<BoActionGroup><BoActionButton type="button" variant="secondary" disabled={disabled||!dirty} onClick={reset}>Hủy thay đổi</BoActionButton><BoActionButton type="button" variant="primary" disabled={disabled||!dirty} onClick={save}>Lưu Media</BoActionButton></BoActionGroup>}
 {target!==null&&<DrawerFrame title={target==="hero"?"Chọn ảnh Hero":"Chọn ảnh Support"} path="Mission / Media" onClose={()=>{if(!busy)setTarget(null);}} footer={<BoActionButton type="button" variant="secondary" disabled={busy} onClick={()=>setTarget(null)}>Hủy</BoActionButton>}>
 <p>Chọn ảnh mẫu hoặc ảnh trên thiết bị. Không gửi tệp lên mạng.</p><div className={styles.grid}>{REVIEW_IMAGES.map(i=><div className={styles.picture} key={i.id}><Picture image={i}/><BoActionButton type="button" variant="secondary" disabled={busy} onClick={()=>apply([i],target)}>Chọn {i.name}</BoActionButton></div>)}</div>
 <label>Ảnh từ thiết bị<input type="file" accept="image/png,image/jpeg,image/webp" multiple={target==="support"} disabled={busy} onChange={e=>{void files(e.target.files);e.currentTarget.value="";}}/></label>
 {busy&&<p role="status">Đang kiểm tra ảnh…</p>}{error&&target!==null&&<p role="alert">{error}</p>}
 </DrawerFrame>}
 </section>;
}
