"use client";
import TosReadSkeleton from "./TosReadSkeleton";
import {useEffect,useRef,useState,type ReactNode} from "react";
import {AppModalRoot} from "../tos-ds";
import {FontAwesomeIcon,faArrowLeft,faBookOpen,faListCheck,faImages,faBullseye} from "./classroom-icons";
import styles from "./lesson-reader.module.css";
import {privateLessonMediaForRef} from "@/lib/pap2524-lesson-runtime-guard";

export const lessonTabs = ["objective","guide","visual","acceptance"] as const;
type LessonTab=typeof lessonTabs[number];
const tabs:Record<LessonTab,{label:string;icon:string}>={objective:{label:"Mục tiêu",icon:faBullseye},guide:{label:"Hướng dẫn",icon:faBookOpen},visual:{label:"Minh họa",icon:faImages},acceptance:{label:"Nghiệm thu",icon:faListCheck}};
export type RichRun={text:string;bold?:boolean;italic?:boolean;underline?:boolean;strike?:boolean;code?:boolean};
export type LessonBlock =
 | {kind:"paragraph"|"heading"|"quote"|"callout"|"unsupported";content:string;emphasis?:boolean;runs?:readonly RichRun[]}
 | {kind:"bullet"|"number";items:readonly string[]}
 | {kind:"toggle";content:string;children:readonly LessonBlock[]}
 | {kind:"checklist";items:readonly {text:string;checked:boolean}[]}
 | {kind:"divider"}
 | {kind:"columns";columns:readonly (readonly LessonBlock[])[];weights?:readonly number[]}
 | {kind:"table";headers:readonly string[];rows:readonly (readonly string[])[]}
 | {kind:"image";src:string;alt:string;caption?:string}
 | {kind:"audio"|"video";src:string;caption:string}
 | {kind:"embed";url:string;caption:string};
export type LessonRef={missionId:string;name:string;studentId:string;assignmentId?:string;centerId:string;localDate:string;runningClassId:string;teachingContextKey:string};
export type LessonDocument={title:string;sections:Partial<Record<LessonTab,readonly LessonBlock[]>>};
export type LessonReaderSource=(ref:LessonRef,signal:AbortSignal)=>Promise<LessonDocument|null>;
type ReadState={state:"loading"|"empty"|"error"|"denied"}|{state:"ready";document:LessonDocument};
/** M1A is fixture-only: runtime must supply its independently authorized media contract. */
function admittedMedia(src:string,lesson:LessonRef){return /^\/qa\/pap2524\/[a-z0-9_-]+\.(png|jpg|webp|webm|mp4|wav|mp3)$/i.test(src)||privateLessonMediaForRef(src,lesson)}
function rich(runs:readonly RichRun[]|undefined,plain:string,emphasis=false):ReactNode{
 if(!runs)return emphasis?<strong>{plain}</strong>:plain;
 return runs.map((r,i)=>{let n:ReactNode=r.text;if(r.code)n=<code>{n}</code>;if(r.bold)n=<strong>{n}</strong>;if(r.italic)n=<em>{n}</em>;if(r.underline)n=<u>{n}</u>;if(r.strike)n=<s>{n}</s>;return <span key={i}>{n}</span>});
}
function admittedEmbed(url:string){try{const p=new URL(url);return p.protocol==="https:"&&!p.username&&!p.password&&!p.port&&["www.youtube.com","youtube.com","youtu.be","vimeo.com","player.vimeo.com"].includes(p.hostname)?p.href:null}catch{return null}}
function Blocks({items,onImage,lesson}:{items:readonly LessonBlock[];onImage:(src:string,alt:string)=>void;lesson:LessonRef}){
 const render=(b:LessonBlock,i:number):ReactNode=>{
  switch(b.kind){
   case "heading":return <h2 key={i}>{rich(b.runs,b.content,b.emphasis)}</h2>;
   case "paragraph":return <p key={i}>{rich(b.runs,b.content,b.emphasis)}</p>;
   case "quote":return <blockquote key={i}>{rich(b.runs,b.content,b.emphasis)}</blockquote>;
   case "callout":return <aside key={i}>{rich(b.runs,b.content,b.emphasis)}</aside>;
   case "unsupported":return <p className={styles.muted} key={i}>Nội dung chưa hỗ trợ: {b.content}</p>;
   case "bullet":case "number":{const Tag=b.kind==="bullet"?"ul":"ol";return <Tag key={i}>{b.items.map((x,j)=><li key={j}>{x}</li>)}</Tag>}
   case "toggle":return <details key={i}><summary>{b.content}</summary><Blocks items={b.children} onImage={onImage} lesson={lesson}/></details>;
   case "checklist":return <ul className={styles.checklist} key={i}>{b.items.map((x,j)=><li key={j}><span aria-label={x.checked?"Đã đánh dấu":"Chưa đánh dấu"}>{x.checked?"☑":"☐"}</span> {x.text}</li>)}</ul>;
   case "divider":return <hr key={i}/>;
   case "columns":return <div className={styles.columns} key={i}>{b.columns.map((x,j)=><div key={j} data-weight={Number.isFinite(b.weights?.[j])?Math.max(1,Math.min(16,Math.round(b.weights![j]!*4))):4}><Blocks items={x} onImage={onImage} lesson={lesson}/></div>)}</div>;
   case "table":return <div className={styles.tableScroll} key={i}><table><thead><tr>{b.headers.map((x,j)=><th scope="col" key={j}>{x}</th>)}</tr></thead><tbody>{b.rows.map((r,j)=><tr key={j}>{r.map((x,k)=><td key={k}>{x}</td>)}</tr>)}</tbody></table></div>;
   case "image":return admittedMedia(b.src,lesson)?<figure key={i}><button type="button" className={styles.imageButton} onClick={()=>onImage(b.src,b.alt)} aria-label={"Mở ảnh "+b.alt}>{/* eslint-disable-next-line @next/next/no-img-element */}<img loading="lazy" decoding="async" src={b.src} alt={b.alt}/></button>{b.caption&&<figcaption>{b.caption}</figcaption>}</figure>:<p key={i}>Ảnh chưa khả dụng.</p>;
   case "embed":{const url=admittedEmbed(b.url);return <p key={i}>{url?<a href={url} target="_blank" rel="noopener noreferrer">{b.caption} (mở ngoài)</a>:<span className={styles.muted}>Embed chưa hỗ trợ: {b.caption}</span>}</p>}
   case "audio":case "video":return admittedMedia(b.src,lesson)?<figure key={i}>{b.kind==="audio"?<audio controls preload="none" src={b.src}/>:<video controls preload="metadata" src={b.src}/>}<figcaption>{b.caption}</figcaption></figure>:<p key={i}>Media chưa khả dụng.</p>;
  }
 };
 return <>{items.map(render)}</>
}
export default function LessonReader({lesson,source,onBack}:{lesson:LessonRef;source:LessonReaderSource;onBack:()=>void}){
 const [tab,setTab]=useState<LessonTab>("guide"),[compact,setCompact]=useState(false),[read,setRead]=useState<ReadState>({state:"loading"}),[retry,setRetry]=useState(0),[image,setImage]=useState<{src:string;alt:string}|null>(null);
 const scroller=useRef<HTMLDivElement>(null),last=useRef(0),direction=useRef(0),scrollPositions=useRef<Partial<Record<LessonTab,number>>>({});
 useEffect(()=>{const controller=new AbortController();setRead({state:"loading"});source(lesson,controller.signal).then(doc=>{if(!controller.signal.aborted)setRead(doc?{state:"ready",document:doc}:{state:"empty"})}).catch(error=>{if(!controller.signal.aborted)setRead({state:error instanceof Error&&error.message==="LESSON_ACCESS_DENIED"?"denied":"error"})});return()=>controller.abort()},[lesson,source,retry]);
 useEffect(()=>{const y=scrollPositions.current[tab]??0;if(scroller.current)scroller.current.scrollTop=y;last.current=y;direction.current=0;setCompact(false)},[tab]);
 const scroll=()=>{const y=Math.max(0,scroller.current?.scrollTop??0),delta=y-last.current;last.current=y; if(y<=4){setCompact(false);direction.current=0;return} if(Math.sign(delta)!==Math.sign(direction.current))direction.current=0;direction.current+=delta;if(direction.current>=20){setCompact(true);direction.current=0}else if(direction.current<=-12){setCompact(false);direction.current=0}};
 const select=(next:LessonTab)=>{if(compact){setCompact(false);return}scrollPositions.current[tab]=scroller.current?.scrollTop??0;setTab(next)};
 const back=()=>{if(image){setImage(null);return}if(compact){setCompact(false);return}onBack()};
 const title=read.state==="ready"?read.document.title:lesson.name;
 return <AppModalRoot className={styles.overlay} onClose={()=>image?setImage(null):onBack()}>
 <section role="dialog" aria-modal="true" aria-label="Giáo án" className={styles.reader}>
 <div className={styles.scroll} ref={scroller} onScroll={scroll} role="region" aria-label={tabs[tab].label}>
  <article className={styles.article}>
   <h1>{title}</h1>
   {read.state==="loading"&&<TosReadSkeleton label="Đang tải giáo án" shape="list"/>}
   {read.state==="empty"&&<p role="status">Nhiệm vụ này chưa có giáo án.</p>}
   {read.state==="denied"&&<p role="alert">Chưa có quyền đọc giáo án. Kiểm tra tài khoản và cơ sở đang chọn.</p>}
   {read.state==="error"&&<div role="alert"><p>Chưa tải được giáo án.</p><button type="button" onClick={()=>setRetry(n=>n+1)}>Thử lại</button></div>}
   {read.state==="ready"&&(read.document.sections[tab]?.length?<Blocks items={read.document.sections[tab]!} lesson={lesson} onImage={(src,alt)=>setImage({src,alt})}/>:<p role="status">{tab==="visual"?"Giáo án chưa có minh họa.":"Chưa có nội dung trong mục này."}</p>)}
  </article>
 </div>
 <nav className={styles.nav} aria-label="Điều hướng giáo án">
 <div className={styles.island} data-compact={compact}>
  <button type="button" title="Quay lại" aria-label="Quay lại" onClick={back}><FontAwesomeIcon icon={faArrowLeft}/></button>
  {lessonTabs.map(key=><button type="button" key={key} aria-label={tabs[key].label} aria-pressed={tab===key} title={tabs[key].label} onClick={()=>select(key)}><FontAwesomeIcon icon={tabs[key].icon}/></button>)}
 </div></nav>
 {image&&<div className={styles.lightbox} role="group" aria-label="Ảnh phóng to" onClick={()=>setImage(null)}><button type="button" aria-label="Đóng ảnh" onClick={()=>setImage(null)}>×</button>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={image.src} alt={image.alt}/></div>}
 </section></AppModalRoot>
}
