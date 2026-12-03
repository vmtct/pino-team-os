"use client";
import {useEffect,useState,useSyncExternalStore} from "react";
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
function useMediaDraft(store:ReviewMediaStore,canManage:boolean){
 const draft=useSyncExternalStore(store.subscribe,store.getDraft,store.getDraft);
 const hero=parseMissionArtworkUrl(draft.heroUrl);
 const pending=canManage&&draft.heroVerification==="pending"?hero?.src:undefined;
 useEffect(()=>{
  if(!pending)return;
  let active=true;const timer=setTimeout(()=>{
   const image=new Image();
   image.referrerPolicy="no-referrer";
   image.onload=()=>{if(active)store.verifyHero(pending,image.naturalWidth>0&&image.naturalHeight>0);};
   image.onerror=()=>{if(active)store.verifyHero(pending,false);};
   image.src=pending;
  },250);
  return ()=>{active=false;clearTimeout(timer);};
 },[store,pending]);
 return {draft,hero,error:store.getDraftError(),dirty:store.isDirty(),canSave:store.canSaveDraft()};
}
function DraftActions({store,canManage,dirty,canSave}:{store:ReviewMediaStore;canManage:boolean;dirty:boolean;canSave:boolean}){
 const [error,setError]=useState("");
 if(!canManage)return null;
 return <>{error&&<p role="alert">{error}</p>}<BoActionGroup><BoActionButton type="button" variant="secondary" disabled={!dirty} onClick={()=>{store.resetDraft();setError("");}}>Hủy thay đổi</BoActionButton><BoActionButton type="button" variant="primary" disabled={!canSave} onClick={()=>{const result=store.saveDraft();setError(result.ok?"":result.message);}}>Lưu Media</BoActionButton></BoActionGroup></>;
}
export function MissionHeroOverview({store,canManage}:{store:ReviewMediaStore;canManage:boolean}){
 const {draft,error,dirty,canSave}=useMediaDraft(store,canManage);
 return <section className={styles.root} aria-label="CDN visual Mission" data-testid="mission-hero-overview">
 <label className="v25-form-field form-row"><span>CDN visual</span><input type="url" inputMode="url" maxLength={2048} value={draft.heroUrl} readOnly={!canManage} placeholder="https://assets.pinohouse.art/syllabus/AC/..." onChange={e=>{if(canManage)store.setHeroUrl(e.target.value);}} onBlur={()=>{const parsed=parseMissionArtworkUrl(draft.heroUrl);if(canManage&&parsed&&parsed.src!==draft.heroUrl)store.setHeroUrl(parsed.src);}}/></label>
 {error&&<p role="alert">{error}</p>}{draft.heroVerification==="pending"&&<p role="status">Đang kiểm tra link Hero…</p>}{draft.message&&<p role="status">{draft.message}</p>}
 <DraftActions store={store} canManage={canManage} dirty={dirty} canSave={canSave}/>
 </section>;
}

export function MissionMediaReview({store,canManage}:{store:ReviewMediaStore;canManage:boolean}){
 const {draft,hero,error:draftError,dirty,canSave}=useMediaDraft(store,canManage);const support=draft.support;
 const [target,setTarget]=useState<Target|null>(null),[error,setError]=useState(""),[url,setUrl]=useState(""),[loadedUrl,setLoadedUrl]=useState(""),[failedUrl,setFailedUrl]=useState("");
 const [drag,setDrag]=useState<number|null>(null);
 const disabled=!canManage;
 const candidate=parseMissionArtworkUrl(url);
 const previewReady=!!candidate&&loadedUrl===candidate.src&&failedUrl!==candidate.src;

 const apply=(images:readonly ReviewImage[],where:Target)=>{
  if(!canManage||!images.length)return;
  const h=where==="hero"?images[0]!:hero;
  const s=where==="support"?[...support,...images]:typeof where==="number"?support.map((v,i)=>i===where?images[0]!:v):support;
  const invalid=validateReviewMedia(h,s);if(invalid){setError(invalid);return;}
  if(where==="hero")store.setHeroUrl(images[0]!.src,true);else store.setSupport(s);setTarget(null);setError("");
 };
 const open=(where:Target)=>{if(!disabled){setError("");setLoadedUrl("");setFailedUrl("");setUrl(where==="hero"?draft.heroUrl:typeof where==="number"?support[where]?.src??"":"");setTarget(where);}};
 const changeOrder=(from:number,to:number)=>{if(!disabled)store.setSupport(moveSupport(store.getDraft().support,from,to));};
 const remove=(where:"hero"|number)=>{if(disabled)return;if(where==="hero")store.setHeroUrl("");else store.setSupport(store.getDraft().support.filter((_,i)=>i!==where));};


 return <section className={styles.root} aria-label="Media Mission" data-testid="mission-media-review">
 <p role="status" className={styles.notice}>M1 · Dữ liệu mô phỏng, chỉ lưu link CDN trong phiên xem thử.</p>
 <div className={styles.heading}><div><h3>Hero</h3><p>Ảnh đại diện · 1 ảnh</p></div>{canManage&&<BoActionButton type="button" variant="secondary" disabled={disabled} aria-label={draft.heroUrl?"Thay link Hero":"Thêm link Hero"} onClick={()=>open("hero")}>{draft.heroUrl?"Thay link":"Thêm link"}</BoActionButton>}</div>
 <div className={styles.hero}>{draft.heroUrl?<><label className="v25-form-field form-row"><span>Link Hero</span><input type="url" readOnly value={draft.heroUrl}/></label>{hero&&draft.heroVerification==="ready"?<Picture image={hero}/>:draft.heroVerification==="pending"?<p role="status">Đang kiểm tra link Hero…</p>:<div className={styles.empty}>Chưa có ảnh Hero hợp lệ</div>}{canManage&&<BoActionButton type="button" variant="secondary" disabled={disabled} onClick={()=>remove("hero")}>Gỡ ảnh Hero</BoActionButton>}</>:<div className={styles.empty}>Chưa có ảnh Hero</div>}</div>
 <div className={styles.heading}><div><h3>Support</h3><p>Ảnh hỗ trợ · theo thứ tự ({support.length})</p></div>{canManage&&<BoActionButton type="button" variant="secondary" disabled={disabled||support.length>=REVIEW_SUPPORT_LIMIT} aria-label="Thêm link Support" onClick={()=>open("support")}>Thêm link</BoActionButton>}</div>
 {support.length?<div className={styles.grid} role="list" aria-label="Ảnh Support">{support.map((i,n)=><div className={styles.picture} role="listitem" key={i.id} draggable={!disabled} onDragStart={e=>{setDrag(n);e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",String(n));}} onDragOver={e=>{if(!disabled&&drag!==null)e.preventDefault();}} onDrop={e=>{e.preventDefault();if(drag!==null)changeOrder(drag,n);setDrag(null);}} onDragEnd={()=>setDrag(null)}><Picture image={i}/><span>#{n+1}</span>{canManage&&<div className={styles.controls}>
 <BoActionButton type="button" variant="secondary" disabled={disabled||n===0} onClick={()=>changeOrder(n,n-1)} aria-label={"Đưa ảnh "+(n+1)+" lên"}>↑</BoActionButton>
 <BoActionButton type="button" variant="secondary" disabled={disabled||n===support.length-1} onClick={()=>changeOrder(n,n+1)} aria-label={"Đưa ảnh "+(n+1)+" xuống"}>↓</BoActionButton>
 <BoActionButton type="button" variant="secondary" disabled={disabled} onClick={()=>open(n)}>Thay</BoActionButton><BoActionButton type="button" variant="secondary" disabled={disabled} onClick={()=>remove(n)}>Gỡ</BoActionButton></div>}</div>)}</div>:<div className={styles.empty}>Chưa có ảnh Support</div>}
 {error&&target===null&&<p role="alert">{error}</p>}{draftError&&<p role="alert">{draftError}</p>}{draft.message&&<p role="status">{draft.message}</p>}
 <DraftActions store={store} canManage={canManage} dirty={dirty} canSave={canSave}/>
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
