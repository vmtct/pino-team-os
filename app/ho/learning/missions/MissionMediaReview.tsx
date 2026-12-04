"use client";
import {useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from "react";
import {BoActionButton,PropertyRow,PropertyEditor,type PropertyField} from "@pino/design-system/react";
import {REVIEW_SUPPORT_LIMIT,moveSupport,commitReviewMediaProperty,parseMissionArtworkUrl,type ReviewImage,type ReviewMediaStore,type ReviewMediaTarget} from "./mission-media-review-model";
import styles from "./MissionMediaReview.module.css";
type Selection={target:ReviewMediaTarget;field:PropertyField;anchor:HTMLElement;version:number;value:string|null};
const urlField=(key:string,label:string,required=false):PropertyField=>({key,label,type:"url",required,icon:"↗"});
function Picture({image}:{image:ReviewImage}){
 return <div className={styles.picture}>
 {/* eslint-disable-next-line @next/next/no-img-element */}
 <img className={styles.image} src={image.src} alt={image.name} referrerPolicy="no-referrer"/><span data-testid="media-image-name">{image.name}</span></div>;
}
function verifyImage(src:string,signal:AbortSignal):Promise<boolean>{
 return new Promise(resolve=>{
  if(signal.aborted){resolve(false);return;}
  const image=new Image();image.referrerPolicy="no-referrer";
  let settled=false;const finish=(ok:boolean)=>{if(settled)return;settled=true;clearTimeout(timeout);signal.removeEventListener("abort",abort);image.onload=null;image.onerror=null;resolve(ok);};
  const abort=()=>finish(false),timeout=setTimeout(()=>finish(false),8000);
  signal.addEventListener("abort",abort,{once:true});
  image.onload=()=>finish(image.naturalWidth>0&&image.naturalHeight>0);
  image.onerror=()=>finish(false);
  image.src=src;
 });
}
function useInlineMedia(store:ReviewMediaStore,canManage:boolean){
 const media=useSyncExternalStore(store.subscribe,store.getSnapshot,store.getSnapshot);
 const [selection,setSelection]=useState<Selection|null>(null),[message,setMessage]=useState("");
 const heroDraft=canManage?media.heroDraft:null;
 const heroValue=heroDraft?.value??media.hero?.src??null;
 const preview=heroDraft?parseMissionArtworkUrl(heroDraft.value):media.hero;
 const [verified,setVerified]=useState<string|null>(null);
 const pending=heroDraft&&preview?preview.src:null;
 useEffect(()=>{if(!pending)return;const controller=new AbortController();const timer=setTimeout(()=>{void verifyImage(pending,controller.signal).then(ok=>{if(!controller.signal.aborted)setVerified(ok?pending:null);});},250);return ()=>{clearTimeout(timer);controller.abort();};},[pending]);
 useEffect(()=>{if(!canManage)store.discardHeroDraft();},[store,canManage]);
 const shownHero=heroDraft?(verified===preview?.src?preview:null):media.hero;
 const authority=useRef({store,canManage});
 useLayoutEffect(()=>{authority.current={store,canManage};},[store,canManage]);
 const eligible=()=>authority.current.store===store&&authority.current.canManage;
 const open=(target:ReviewMediaTarget,field:PropertyField,anchor:HTMLElement,value:string|null)=>{
  if(!eligible()||selection)return;
  setMessage("");setSelection({target,field,anchor,version:target==="hero"?(store.getSnapshot().heroDraft?.version??store.getSnapshot().version):store.getSnapshot().version,value});
 };
 const action=(hero:ReviewImage|null,support:readonly ReviewImage[],clearHero=false)=>{
  if(!eligible()||selection)return;
  const r=store.save(media.version,hero,support);if(r.ok&&clearHero)store.discardHeroDraft();setMessage(r.ok?"Đã lưu Media mẫu. Không ghi vào Core hoặc R2.":r.message);
 };
 const editor=selection&&canManage?<PropertyEditor field={selection.field} value={selection.value} anchor={selection.anchor} surface="ho"
  canEdit={eligible} onClose={()=>setSelection(null)} onSaved={()=>{if(selection.target==="hero")store.discardHeroDraft();setMessage("Đã lưu Media mẫu. Không ghi vào Core hoặc R2.");}}
  controlledDraft={selection.target==="hero"?{value:heroValue??"",onChange:value=>{if(eligible()&&typeof value==="string")store.setHeroDraft(value);},onDiscard:()=>store.discardHeroDraft()}:undefined}
  onCommit={(value,{signal})=>commitReviewMediaProperty(store,selection.version,selection.target,value,verifyImage,eligible,signal)}/>:null;
 return {media,heroValue,shownHero,heroDraft,open,action,editor,message,editing:!!selection};
}
export function MissionHeroOverview({store,canManage}:{store:ReviewMediaStore;canManage:boolean}){
 const {heroValue,heroDraft,open,editor,message}=useInlineMedia(store,canManage);
 const field=urlField("hero","CDN visual");
 return <section className={styles.root} aria-label="CDN visual Mission" data-testid="mission-hero-overview" data-pino-ds="bo" data-pds-surface="ho">
 <div className="pds-properties"><div className="pds-property-grid"><PropertyRow field={field} value={heroValue} editable={canManage} onEdit={(f,a)=>open("hero",f,a,heroValue)}/></div></div>
 {heroDraft&&<p role="status">CDN visual chưa lưu.</p>}{message&&<p role="status">{message}</p>}{editor}
 </section>;
}
export function MissionMediaReview({store,canManage}:{store:ReviewMediaStore;canManage:boolean}){
 const {media,heroValue,shownHero,heroDraft,open,action,editor,message,editing}=useInlineMedia(store,canManage);
 const {hero,support}=media,disabled=!canManage||editing;
 const [drag,setDrag]=useState<number|null>(null);
 const changeOrder=(from:number,to:number)=>{if(!disabled)action(hero,moveSupport(support,from,to));};
 return <section className={styles.root} aria-label="Media Mission" data-testid="mission-media-review" data-pino-ds="bo" data-pds-surface="ho">
 <p role="status" className={styles.notice}>M1 · Dữ liệu mô phỏng, chỉ lưu link CDN trong phiên xem thử.</p>
 <div className={styles.heading}><div><h3>Hero</h3><p>Ảnh đại diện · 1 ảnh</p></div>{canManage&&hero&&<BoActionButton type="button" variant="secondary" disabled={disabled} onClick={()=>action(null,support,true)}>Gỡ ảnh Hero</BoActionButton>}</div>
 <div className="pds-properties"><div className="pds-property-grid"><PropertyRow field={urlField("hero","Link Hero")} value={heroValue} editable={canManage} onEdit={(f,a)=>open("hero",f,a,heroValue)}/></div></div>
 {heroDraft&&<p role="status">Link Hero chưa lưu.</p>}
 <div className={styles.hero}>{shownHero?<Picture image={shownHero}/>:<div className={styles.empty}>{heroValue?"Chưa có ảnh Hero hợp lệ":"Chưa có ảnh Hero"}</div>}</div>
 <div className={styles.heading}><div><h3>Support</h3><p>Ảnh hỗ trợ · theo thứ tự ({support.length})</p></div>{canManage&&<BoActionButton type="button" variant="secondary" disabled={!canManage||support.length>=REVIEW_SUPPORT_LIMIT} onClick={e=>open("add-support",urlField("new-support","Link Support mới",true),e.currentTarget,null)}>Thêm link Support</BoActionButton>}</div>
 {support.length?<div className={styles.grid} role="list" aria-label="Ảnh Support">{support.map((i,n)=><div className={styles.picture} role="listitem" key={"ordered-slot-"+n} draggable={!disabled} onDragStart={e=>{setDrag(n);e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",String(n));}} onDragOver={e=>{if(!disabled&&drag!==null)e.preventDefault();}} onDrop={e=>{e.preventDefault();if(drag!==null)changeOrder(drag,n);setDrag(null);}} onDragEnd={()=>setDrag(null)}>
 <div className="pds-properties"><div className="pds-property-grid"><PropertyRow field={urlField("support-"+n,"Link Support "+(n+1),true)} value={i.src} editable={canManage} onEdit={(f,a)=>open({supportId:i.id},f,a,i.src)}/></div></div>
 <div className={styles.hero}><Picture image={i}/></div>{canManage&&<div className={styles.controls}>
 <BoActionButton type="button" variant="secondary" disabled={disabled||n===0} onClick={()=>changeOrder(n,n-1)} aria-label={"Đưa ảnh "+(n+1)+" lên"}>↑</BoActionButton>
 <BoActionButton type="button" variant="secondary" disabled={disabled||n===support.length-1} onClick={()=>changeOrder(n,n+1)} aria-label={"Đưa ảnh "+(n+1)+" xuống"}>↓</BoActionButton>
 <BoActionButton type="button" variant="secondary" disabled={disabled} aria-label={"Gỡ ảnh Support "+(n+1)} onClick={()=>action(hero,support.filter(v=>v.id!==i.id))}>Gỡ</BoActionButton></div>}</div>)}</div>:<div className={styles.empty}>Chưa có ảnh Support</div>}
 {message&&<p role="status">{message}</p>}{editor}
 </section>;
}
