"use client";
import {useState} from "react";
import {BoActionButton,BoActionGroup} from "@pino/design-system/react";
import {DrawerFrame} from "@/app/components/workspace-renderer/DrawerFrame";
import {REVIEW_SUPPORT_LIMIT,parseMissionArtworkUrl,moveSupport,validateReviewMedia,type ReviewImage,type ReviewMediaStore} from "./mission-media-review-model";
import styles from "./MissionMediaReview.module.css";
type Target="hero"|"support"|number;
function Picture({image}:{image:ReviewImage}){
 return <div className={styles.picture}>
 {/* eslint-disable-next-line @next/next/no-img-element */}
 <img className={styles.image} src={image.src} alt={image.name} referrerPolicy="no-referrer"/><span data-testid="media-image-name">{image.name}</span></div>;
}
export function MissionMediaReview({store,canManage}:{store:ReviewMediaStore;canManage:boolean}){
 const [saved,setSaved]=useState(()=>store.read()),[hero,setHero]=useState(saved.hero),[support,setSupport]=useState(saved.support);
 const [target,setTarget]=useState<Target|null>(null),[error,setError]=useState(""),[message,setMessage]=useState(""),[url,setUrl]=useState(""),[loadedUrl,setLoadedUrl]=useState(""),[failedUrl,setFailedUrl]=useState("");
 const [drag,setDrag]=useState<number|null>(null);
 const disabled=!canManage;
 const candidate=parseMissionArtworkUrl(url);
 const previewReady=!!candidate&&loadedUrl===candidate.src&&failedUrl!==candidate.src;
 const dirty=JSON.stringify([hero,support])!==JSON.stringify([saved.hero,saved.support]);
 const apply=(images:readonly ReviewImage[],where:Target)=>{
  if(!canManage||!images.length)return;
  const h=where==="hero"?images[0]!:hero;
  const s=where==="support"?[...support,...images]:typeof where==="number"?support.map((v,i)=>i===where?images[0]!:v):support;
  const invalid=validateReviewMedia(h,s);if(invalid){setError(invalid);return;}
  setHero(h);setSupport(s);setTarget(null);setError("");setMessage("");
 };
 const open=(where:Target)=>{if(!disabled){setError("");setLoadedUrl("");setFailedUrl("");setUrl(where==="hero"?hero?.src??"":typeof where==="number"?support[where]?.src??"":"");setTarget(where);}};
 const changeOrder=(from:number,to:number)=>{if(!disabled){setSupport(s=>moveSupport(s,from,to));setMessage("");}};
 const remove=(where:"hero"|number)=>{if(disabled)return;if(where==="hero")setHero(null);else setSupport(s=>s.filter((_,i)=>i!==where));setMessage("");};
 const reset=()=>{const next=store.read();setSaved(next);setHero(next.hero);setSupport(next.support);setError("");setMessage("");};
 const save=()=>{if(disabled||!dirty)return;const r=store.save(saved.version,hero,support);if(!r.ok){setError(r.message);return;}setSaved(r.media);setHero(r.media.hero);setSupport(r.media.support);setError("");setMessage("Đã lưu Media mẫu. Không ghi vào Core hoặc R2.");};
 return <section className={styles.root} aria-label="Media Mission" data-testid="mission-media-review">
 <p role="status" className={styles.notice}>M1 · Dữ liệu mô phỏng, chỉ lưu link CDN trong phiên xem thử.</p>
 <div className={styles.heading}><div><h3>Hero</h3><p>Ảnh đại diện · 1 ảnh</p></div>{canManage&&<BoActionButton type="button" variant="secondary" disabled={disabled} aria-label={hero?"Thay link Hero":"Thêm link Hero"} onClick={()=>open("hero")}>{hero?"Thay link":"Thêm link"}</BoActionButton>}</div>
 <div className={styles.hero}>{hero?<><Picture image={hero}/>{canManage&&<BoActionButton type="button" variant="secondary" disabled={disabled} onClick={()=>remove("hero")}>Gỡ ảnh Hero</BoActionButton>}</>:<div className={styles.empty}>Chưa có ảnh Hero</div>}</div>
 <div className={styles.heading}><div><h3>Support</h3><p>Ảnh hỗ trợ · theo thứ tự ({support.length})</p></div>{canManage&&<BoActionButton type="button" variant="secondary" disabled={disabled||support.length>=REVIEW_SUPPORT_LIMIT} aria-label="Thêm link Support" onClick={()=>open("support")}>Thêm link</BoActionButton>}</div>
 {support.length?<div className={styles.grid} role="list" aria-label="Ảnh Support">{support.map((i,n)=><div className={styles.picture} role="listitem" key={i.id} draggable={!disabled} onDragStart={e=>{setDrag(n);e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",String(n));}} onDragOver={e=>{if(!disabled&&drag!==null)e.preventDefault();}} onDrop={e=>{e.preventDefault();if(drag!==null)changeOrder(drag,n);setDrag(null);}} onDragEnd={()=>setDrag(null)}><Picture image={i}/><span>#{n+1}</span>{canManage&&<div className={styles.controls}>
 <BoActionButton type="button" variant="secondary" disabled={disabled||n===0} onClick={()=>changeOrder(n,n-1)} aria-label={"Đưa ảnh "+(n+1)+" lên"}>↑</BoActionButton>
 <BoActionButton type="button" variant="secondary" disabled={disabled||n===support.length-1} onClick={()=>changeOrder(n,n+1)} aria-label={"Đưa ảnh "+(n+1)+" xuống"}>↓</BoActionButton>
 <BoActionButton type="button" variant="secondary" disabled={disabled} onClick={()=>open(n)}>Thay</BoActionButton><BoActionButton type="button" variant="secondary" disabled={disabled} onClick={()=>remove(n)}>Gỡ</BoActionButton></div>}</div>)}</div>:<div className={styles.empty}>Chưa có ảnh Support</div>}
 {error&&target===null&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 {canManage&&<BoActionGroup><BoActionButton type="button" variant="secondary" disabled={disabled||!dirty} onClick={reset}>Hủy thay đổi</BoActionButton><BoActionButton type="button" variant="primary" disabled={disabled||!dirty} onClick={save}>Lưu Media</BoActionButton></BoActionGroup>}
 {target!==null&&<DrawerFrame title={target==="hero"?"Link ảnh Hero":"Link ảnh Support"} path="Mission / Media" onClose={()=>setTarget(null)} footer={<BoActionGroup><BoActionButton type="button" variant="secondary" onClick={()=>setTarget(null)}>Hủy</BoActionButton><BoActionButton type="button" variant="primary" disabled={!previewReady||disabled} onClick={()=>{if(candidate&&previewReady)apply([candidate],target);}}>Áp dụng</BoActionButton></BoActionGroup>}>
 <label className="v25-form-field form-row"><span>URL ảnh CDN</span><input type="url" inputMode="url" maxLength={2048} value={url} placeholder="https://assets.pinohouse.art/syllabus/AC/..." onChange={e=>{const next=e.target.value;if(parseMissionArtworkUrl(next)?.src!==candidate?.src){setLoadedUrl("");setFailedUrl("");}setUrl(next);setError("");}}/></label>
 <p>Dán link trực tiếp của ảnh PNG, JPEG hoặc WebP trong thư mục artwork Mission.</p>
 {url.trim()&&!candidate&&<p role="alert">URL không hợp lệ. Chỉ dùng link CDN artwork Mission.</p>}
 {candidate&&<div className={styles.picture}>
 {/* eslint-disable-next-line @next/next/no-img-element */}
 <img key={candidate.src} className={styles.image} src={candidate.src} alt="Xem trước ảnh" referrerPolicy="no-referrer" onLoad={e=>{if(e.currentTarget.naturalWidth>0&&e.currentTarget.naturalHeight>0){setLoadedUrl(candidate.src);setFailedUrl("");}else setFailedUrl(candidate.src);}} onError={()=>{setFailedUrl(candidate.src);setLoadedUrl("");}}/>
 {failedUrl===candidate.src?<p role="alert">Không tải được ảnh. Kiểm tra lại link CDN.</p>:!previewReady?<p role="status">Đang tải ảnh…</p>:<p role="status">Ảnh đã sẵn sàng.</p>}
 </div>}
 {error&&<p role="alert">{error}</p>}
 </DrawerFrame>}
 </section>;
}
