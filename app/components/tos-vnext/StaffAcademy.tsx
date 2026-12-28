"use client";
import {useEffect,useEffectEvent,useRef,useState} from "react";
import {AppButton,AppSectionHeading,AppSheet} from "../tos-ds";
import css from "./training.module.css";
import ui from "./StaffAcademy.module.css";
type Card={trainingTag?:{key:'tr'|'se'}|null;code:string;title:string;summary:string;pos:number;total:number;passed?:boolean;testing?:boolean;version:string};
type State=Card&{rev:number;started:boolean;testMinutes:number;passingScore:number;
 slide:null|{id:string;kind:string;title:string;body:string;ask:boolean;correct:boolean;choices:string[];message:string;wait:number};
 exam:null|{id:string;remaining:number;questions:{prompt:string;choices:string[]}[];answers:(number|null)[]};
 result:null|{score:number;passed:boolean;at:number}};
async function request<T>(centerId:string,code?:string,body?:Record<string,unknown>,id?:string){
 const query=new URLSearchParams({centerId});if(code)query.set("code",code);
 const r=await fetch("/api/workforce/training/academy?"+query,{cache:"no-store",...(body?{method:"POST",headers:{"content-type":"application/json","idempotency-key":id??crypto.randomUUID()},body:JSON.stringify(body)}:{})});
 const value=await r.json();
 if(!r.ok||!value.data)throw Error(value.error?.message||"Chưa tải được Học viện.");
 return value.data as T;
}
const message=(e:unknown)=>e instanceof Error?e.message:"Vui lòng thử lại.";
export function StaffAcademy({centerId}:{centerId:string}){
 const [method,M]=useState(""); const [cards,setCards]=useState<Card[]>([]),[s,set]=useState<State|null>(null),[busy,lock]=useState(false),[error,fail]=useState(""),[refresh,reload]=useState(0);
 const [end,deadline]=useState(0),[tick,time]=useState(0),[index,choose]=useState(0),[question,ask]=useState(false),[text,write]=useState(""),[note,notify]=useState(""),[confirm,confirmExam]=useState(false);
 const active=useRef(false),last=useRef(""),feedbackKey=useRef(""),panel=useRef<HTMLElement>(null);
 useEffect(()=>{let live=true;if(centerId)request<Card[]>(centerId).then(x=>{if(live)setCards(x)}).catch(e=>{if(live)fail(message(e))});return()=>{live=false}},[centerId,refresh]);
 function show(x:State){
  const now=Date.now();set(x);time(now);deadline(now+(x.exam?.remaining??x.slide?.wait??0));
  const id=x.code+"/"+(x.slide?.id??x.exam?.id??"result");
  if(last.current!==id){feedbackKey.current="";
   last.current=id;ask(!!x.slide?.ask);write("");notify("");confirmExam(false);
   choose(Math.max(0,x.exam?.answers.findIndex(a=>a===null)??0));panel.current?.scrollIntoView({block:"start"});
  }
 }
 async function run(code:string,action?:string,body:Record<string,unknown>={}){
  if(active.current)return;
  active.current=true;lock(true);fail("");
  try{
   let x=await request<State>(centerId,code,action?{action,rev:s?.rev,version:s?.version,...body}:undefined);
   if(!x.started)x=await request<State>(centerId,code,{action:"begin",rev:x.rev,version:x.version});
   show(x);
  }catch(e){fail(message(e))}finally{active.current=false;lock(false)}
 }
 const timedSubmit=useEffectEvent((code:string,examId:string)=>{if(active.current)return false;void run(code,"submit",{examId});return true});
 const exam=s?.exam,slide=s?.slide,remaining=Math.max(0,Math.ceil((end-tick)/1000));
 useEffect(()=>{
  if(!s||!end||(!s.exam&&!s.slide?.wait))return;
  const timer=setInterval(()=>{const now=Date.now();time(now);if(now>=end){
   if(!s.exam||timedSubmit(s.code,s.exam.id))clearInterval(timer);
  }},250);return()=>clearInterval(timer)
 },[end,s]);
 async function send(){
  if(!s||!text.trim()||active.current)return;
  active.current=true;lock(true);fail("");
  try{
   feedbackKey.current ||= crypto.randomUUID();
   await request(centerId,s.code,{action:"feedback",version:s.version,slideId:slide?.id??(exam?"exam:"+index:"result"),text},feedbackKey.current);
   feedbackKey.current="";ask(false);write("");notify("Đã gửi câu hỏi.");
  }catch(e){fail(message(e))}finally{active.current=false;lock(false)}
 }
 function back(){set(null);last.current="";deadline(0);fail("");ask(false);reload(x=>x+1)}
 if(!centerId)return null;
 const q=exam?.questions[index];
 return <section ref={panel} className={ui.academy} aria-label="Học viện PINO">
 <AppSectionHeading title="Học viện PINO" meta={s?s.code:"Đào tạo nhân viên"}/>
 {error&&<div role="alert">{error} <button type="button" onClick={()=>{fail("");if(s)void run(s.code);else reload(n=>n+1)}}>Tải lại</button></div>}
 {!s&&<select aria-label="Hình thức học" value={method} onChange={e=>M(e.target.value)}><option value="">Tất cả hình thức</option><option value="tr">TR · Có trainer</option><option value="se">SE · Tự học</option><option value="none">Chưa phân loại</option></select>}{!s&&method&&cards.length>0&&!cards.some(c=>(c.trainingTag?.key??"none")===method)&&<p>Chưa có bài học phù hợp.</p>}{!s&&cards.filter(c=>!method||(c.trainingTag?.key??"none")===method).map(c=><button className={css.courseRow} type="button" key={c.code} disabled={busy} onClick={()=>void run(c.code)}>
 <span className={css.courseText}><strong>{c.trainingTag&&c.trainingTag.key.toUpperCase()+" · "}{c.code} · {c.title}</strong><small>{c.pos}/{c.total} bước</small></span>
 <span className={css.courseState}>{c.testing?"Tiếp tục thi":c.passed?"Đã đạt":c.pos===c.total?"Thi":c.pos?"Học tiếp":"Bắt đầu"}</span></button>)}
 {s&&<>
 <div className={ui.row}><button type="button" disabled={busy} onClick={back}>‹ Danh mục</button><small>{exam?"Đang thi":s.pos+" / "+s.total}</small></div>
 <progress max={s.total} value={s.pos}/>
 {slide?<article key={slide.id}>
 <small>{slide.kind==="practice"?"LUYỆN TẬP":slide.kind==="recap"?"GHI NHỚ":slide.kind==="summary"?"TỔNG KẾT":"KIẾN THỨC"}</small>
 <h2>{slide.title}</h2><p>{slide.body}</p>
 {slide.choices.map((x,i)=><button key={i} disabled={busy||slide.correct} type="button" onClick={()=>void run(s.code,"practice",{choice:i})}>{x}</button>)}
 {slide.message&&<p role="status">{slide.message}</p>}
 <div className={ui.row}><AppButton variant="primary" disabled={busy||remaining>0||(slide.kind==="practice"&&!slide.correct)} onClick={()=>void run(s.code,"next")}>{slide.kind==="read"?"Đã đọc"+(remaining?" · "+remaining+"s":""):"Tiếp tục"}</AppButton>
 <button aria-label="Đặt câu hỏi" type="button" onClick={()=>ask(true)}>?</button></div>
 </article>:exam&&q?<article>
 <div className={ui.row}><strong>Câu {index+1}/{exam.questions.length}</strong><time>{Math.floor(remaining/60)}:{String(remaining%60).padStart(2,"0")}</time></div>
 <h2>{q.prompt}</h2>
 {q.choices.map((x,i)=><button type="button" key={i} aria-pressed={exam.answers[index]===i} disabled={busy||!remaining} onClick={()=>void run(s.code,"answer",{examId:exam.id,index,choice:i})}>{x}</button>)}
 <div className={ui.row}><button type="button" disabled={busy||!index} onClick={()=>{write("");feedbackKey.current="";choose(index-1)}}>Trước</button><button type="button" disabled={busy||index===exam.questions.length-1} onClick={()=>{write("");feedbackKey.current="";choose(index+1)}}>Câu tiếp</button><button aria-label="Đặt câu hỏi" type="button" onClick={()=>ask(true)}>?</button></div>
 {confirm?<><p>Còn {exam.answers.filter(x=>x===null).length} câu chưa trả lời.</p><AppButton variant="primary" disabled={busy} onClick={()=>void run(s.code,"submit",{examId:exam.id})}>Xác nhận nộp</AppButton><button type="button" onClick={()=>confirmExam(false)}>Làm tiếp</button></>:<button type="button" disabled={busy} onClick={()=>confirmExam(true)}>Nộp bài</button>}
 </article>:<article>
 <h2>{s.title}</h2>{s.result&&<p role="status">{s.result.passed?"Đạt":"Chưa đạt"} · {s.result.score}/100</p>}
 <p>{s.testMinutes} phút · Đạt từ {s.passingScore} điểm và đúng mọi câu bắt buộc. Kết quả không tự cấp chứng nhận.</p>
 <AppButton disabled={busy} variant="primary" onClick={()=>void run(s.code,"start")}>{s.result?"Thi lại":"Bắt đầu kiểm tra"}</AppButton>
 <button type="button" onClick={()=>ask(true)}>Đặt câu hỏi</button></article>}
 {note&&<small role="status">{note}</small>}
 {question&&<AppSheet title="Đặt câu hỏi" label="Đặt câu hỏi" onClose={()=>ask(false)}><div className={css.field}><label htmlFor="academy-question">Đặt câu hỏi {exam?"· Đồng hồ thi vẫn chạy":""}</label><textarea id="academy-question" value={text} maxLength={3000} onChange={e=>{write(e.target.value);feedbackKey.current=""}}/>
 <div className={ui.row}><button type="button" onClick={()=>ask(false)}>Đóng</button><AppButton disabled={busy||!text.trim()} variant="primary" onClick={()=>void send()}>Gửi câu hỏi</AppButton></div></div></AppSheet>}
 </>}
 </section>
}
