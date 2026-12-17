"use client";
/** PAP-2820. Native TOS consumer. Formal scoring and persistence are delegated to AcademyPort. */
import {useEffect,useRef,useState} from "react";
import {AppButton,AppSectionHeading} from "../../tos-ds";
import {findModule} from "./content";
import {searchAcademy} from "./search";
import type {AcademyPort,AcademySnapshot,Lesson,ModuleCode} from "./contract";
import css from "./academy.module.css";
type View="catalog"|"module"|"lesson"|"test"|"result";
const clock=(seconds:number)=>Math.floor(seconds/60).toString().padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
export function AcademyEntry({onOpen}:{onOpen:()=>void}){
 return <button type="button" className={css.entry} onClick={onOpen}><span><strong>Học viện PINO</strong><small>Học tương tác · Kiểm tra · Kết quả</small></span><span aria-hidden>›</span></button>;
}
function LessonPlayer({lesson,onComplete,busy}:{lesson:Lesson;onComplete:()=>void;busy:boolean}){
 const [revealed,setRevealed]=useState(false),[selected,setSelected]=useState<number|null>(null),[sequence,setSequence]=useState<number[]>([]);
 const i=lesson.interaction;
 const correct=i.kind==="flashcard"?revealed:i.kind==="scenario"?selected===i.correct:sequence.length===i.steps.length&&i.order.every((n,j)=>n===sequence[j]);
 const answered=i.kind==="scenario"?selected!==null:i.kind==="sequence"?sequence.length===i.steps.length:revealed;
 return <section className={css.panel}>
  <span className={css.kicker}>BÀI HỌC TƯƠNG TÁC</span><h1>{lesson.title}</h1><p>{lesson.body}</p>
  {i.kind==="flashcard"?<><h2>{i.front}</h2>{revealed?<p className={css.feedback}>{i.back}</p>:<AppButton variant="secondary" onClick={()=>setRevealed(true)}>Lật thẻ kiến thức</AppButton>}</>:i.kind==="scenario"?<><h2>{i.prompt}</h2>{i.options.map((option,n)=><button key={n} type="button" className={css.choice} aria-pressed={selected===n} onClick={()=>setSelected(n)}>{option}</button>)}</>:<><h2>{i.prompt}</h2><p className={css.meta}>Chạm lần lượt vào các bước để sắp xếp.</p>{i.steps.map((step,n)=><button key={n} type="button" className={css.choice} aria-pressed={sequence.includes(n)} disabled={sequence.includes(n)} onClick={()=>setSequence(old=>[...old,n])}>{sequence.includes(n)?(sequence.indexOf(n)+1)+". ":""}{step}</button>)}<AppButton variant="secondary" onClick={()=>setSequence([])}>Sắp xếp lại</AppButton></>}
  {answered&&i.kind!=="flashcard"&&<p className={css.feedback} role="status">{correct?"Chính xác! "+i.feedback:"Chưa đúng. Hãy thử lại."}</p>}
  {correct&&<p className={css.meta}>Ghi nhớ: {lesson.takeaway}</p>}
  <AppButton disabled={!correct||busy} onClick={onComplete}>Hoàn thành bài học</AppButton>
 </section>;
}
export function PinoAcademy({port,onBack,initialModule,onModuleChange}:{port:AcademyPort;onBack:()=>void;initialModule?:ModuleCode;onModuleChange?:(code:ModuleCode|null)=>void}){
 const [snap,setSnap]=useState<AcademySnapshot|null>(null),[view,setView]=useState<View>(initialModule?"module":"catalog"),[code,setCode]=useState<ModuleCode>(initialModule??"FND-01"),[lesson,setLesson]=useState(0),[qIndex,setQIndex]=useState(0),[attemptId,setAttemptId]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[now,setNow]=useState(Date.now()),[confirmSubmit,setConfirmSubmit]=useState(false);
 const [query,setQuery]=useState("");
 const matches=searchAcademy(query);
 const pending=useRef(false),expiry=useRef<string|null>(null);
 const mod=findModule(code)!;
 const learned=snap?.completed[code]??[];
 const attempts=snap?.attempts[code]??[];
 const active=attempts.find(a=>a.status==="ACTIVE");
 const chosen=attempts.find(a=>a.id===attemptId)??active??attempts[attempts.length-1];
 const remaining=chosen?Math.max(0,Math.ceil((chosen.deadlineAt-now)/1000)):0;
 const question=chosen?.questions[Math.min(qIndex,(chosen.questions.length||1)-1)];
 async function run(action:()=>Promise<AcademySnapshot>){
  if(pending.current)return null;
  pending.current=true;setBusy(true);setError("");
  try{const next=await action();setSnap(next);return next}
  catch(e){setError(e instanceof Error?e.message:"Không thể cập nhật. Hãy thử lại.");return null}
  finally{pending.current=false;setBusy(false)}
 }
 useEffect(()=>{let live=true;port.read().then(x=>{if(live)setSnap(x)}).catch(e=>{if(live)setError(e instanceof Error?e.message:"Không thể tải học viện")});return()=>{live=false}},[port]);
 useEffect(()=>{if(view!=="test")return;setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(timer)},[view]);
 useEffect(()=>{
  if(view!=="test"||!chosen)return;
  if(chosen.status==="SUBMITTED"){setView("result");return}
  if(remaining===0&&!busy&&expiry.current!==chosen.id){expiry.current=chosen.id;void run(()=>port.submit(code,chosen.id)).then(next=>{if(next)setView("result");else expiry.current=null})}
 },[view,chosen?.id,chosen?.status,remaining,busy]);
 function open(c:ModuleCode){onModuleChange?.(c);setCode(c);setView("module");setLesson(0);setQIndex(0);setAttemptId(null);setConfirmSubmit(false)}
 async function start(){const next=await run(()=>port.startTest(code));if(!next)return;const a=next.attempts[code]?.find(x=>x.status==="ACTIVE");if(a){setAttemptId(a.id);setNow(Date.now());setQIndex(0);setConfirmSubmit(false);setView("test")}else{const last=next.attempts[code]?.filter(x=>x.result).at(-1);if(last){setAttemptId(last.id);setView("result")}}}
 async function finish(){if(!chosen)return;const next=await run(()=>port.submit(code,chosen.id));if(next){setView("result");setConfirmSubmit(false)}}
 const back=()=>{if(view==="catalog"){onBack();return}setConfirmSubmit(false);if(view==="module")onModuleChange?.(null);setView(view==="module"?"catalog":"module")};
 return <div className={css.page} data-academy-view={view}>
  {view!=="catalog"&&<div className={css.row}><AppButton variant="secondary" onClick={back} disabled={busy}>‹ {view==="module"?"Danh mục":"Quay lại"}</AppButton></div>}
  {error&&<div className={css.panel} role="alert"><p>{error}</p><AppButton variant="secondary" onClick={()=>void run(()=>port.read())}>Thử lại</AppButton></div>}
  {!snap&&!error&&<p role="status">Đang tải nội dung học tập…</p>}
  {snap&&view==="catalog"&&<>
   <form className={css.searchForm} role="search" onSubmit={e=>{e.preventDefault();if(matches.length===1)open(matches[0].code)}}>
    <input type="search" aria-label="Tìm học phần theo tên hoặc mã" placeholder="Tìm theo tên hoặc mã..." value={query} onChange={e=>setQuery(e.target.value)} className={css.searchInput}/>
   </form>
   <div className={css.moduleGrid} aria-label="Danh mục học phần">
    {matches.map(m=><button key={m.code} type="button" className={css.moduleTile} aria-label={m.code+" — "+m.title} title={m.title} onClick={()=>open(m.code)}>{m.code}</button>)}
   </div>
   {!matches.length&&<p className={css.meta} role="status">Không tìm thấy học phần.</p>}
  </>}
  {snap&&view==="module"&&<>
   <section className={css.hero}><span className={css.kicker}>{mod.code} · NỀN TẢNG</span><h1>{mod.title}</h1><p>{mod.summary}</p><progress className={css.bar} aria-label="Tiến độ học phần" max={mod.lessons.length} value={learned.length}/><span className={css.meta}>{learned.length}/{mod.lessons.length} bài học hoàn thành</span></section>
   <AppSectionHeading title="Nội dung học" meta={mod.minutes+" phút"}/>
   {mod.lessons.map((l,n)=><button className={css.choice} key={l.id} type="button" onClick={()=>{setLesson(n);setView("lesson")}}>{learned.includes(l.id)?"✓ ":""}{n+1}. {l.title} ›</button>)}
   <section className={css.panel}><h2>Kiểm tra kiến thức</h2><p>10 câu hỏi · {mod.testMinutes} phút · Đạt từ {mod.passingScore}/100. Đồng hồ tiếp tục chạy khi rời trang.</p><AppButton disabled={busy||learned.length!==mod.lessons.length} onClick={()=>void start()}>{active?"Tiếp tục bài thi":attempts.some(a=>a.result)?"Làm lại bài thi":"Bắt đầu kiểm tra"}</AppButton>{learned.length!==mod.lessons.length&&<p className={css.meta}>Hoàn thành các bài học trước khi kiểm tra.</p>}</section>
   {attempts.some(a=>a.result)&&<><AppSectionHeading title="Lịch sử kết quả" meta="Bài kiểm tra"/>{attempts.filter(a=>a.result).slice().reverse().map(a=><button key={a.id} type="button" className={css.choice} onClick={()=>{setAttemptId(a.id);setView("result")}}>{a.result!.score}/100 · {a.result!.passed?"Đạt":"Chưa đạt"} · {clock(a.result!.elapsedSeconds)} ›</button>)}</>}
  </>}
  {snap&&view==="lesson"&&<><progress className={css.bar} aria-label="Bài học" max={mod.lessons.length} value={lesson+1}/><p className={css.meta}>{mod.title} · Bài {lesson+1}/{mod.lessons.length}</p><LessonPlayer key={mod.code+":"+lesson} lesson={mod.lessons[lesson]} busy={busy} onComplete={()=>void run(()=>port.completeLesson(code,mod.lessons[lesson].id)).then(next=>{if(next){if(lesson+1<mod.lessons.length)setLesson(n=>n+1);else setView("module")}})}/></>}
  {snap&&view==="test"&&chosen&&question&&<>
   <section className={css.panel}><div className={css.row}><span className={css.kicker}>{mod.code} · KIỂM TRA</span><span className={css.timer} role="timer" aria-label="Thời gian còn lại">{clock(remaining)}</span></div><progress className={css.bar} aria-label="Số câu đã trả lời" max={chosen.questions.length} value={Object.keys(chosen.answers).length}/><span className={css.meta}>Câu {qIndex+1}/{chosen.questions.length} · {Object.keys(chosen.answers).length} đã trả lời</span><h2>{question.prompt}</h2>{question.options.map(option=><button key={option.id} type="button" className={css.choice} aria-pressed={chosen.answers[question.id]===option.id} disabled={busy||remaining===0} onClick={()=>void run(()=>port.saveAnswer(code,chosen.id,question.id,option.id))}>{option.label}</button>)}
    <div className={css.actions}><AppButton variant="secondary" disabled={qIndex===0||busy} onClick={()=>setQIndex(n=>n-1)}>Câu trước</AppButton><AppButton disabled={qIndex===chosen.questions.length-1||busy} onClick={()=>setQIndex(n=>n+1)}>Câu tiếp</AppButton></div>
   </section>
   <section className={css.panel}>{confirmSubmit?<><p>{chosen.questions.length-Object.keys(chosen.answers).length} câu chưa trả lời. Bạn có chắc muốn nộp?</p><AppButton disabled={busy} onClick={()=>void finish()}>Xác nhận nộp</AppButton><AppButton variant="secondary" onClick={()=>setConfirmSubmit(false)}>Tiếp tục làm bài</AppButton></>:<AppButton variant="secondary" disabled={busy} onClick={()=>{if(Object.keys(chosen.answers).length<chosen.questions.length)setConfirmSubmit(true);else void finish()}}>Nộp bài</AppButton>}<p className={css.meta}>Đáp án không hiển thị trong khi thi. Hết giờ, bài được chốt.</p></section>
  </>}
  {snap&&view==="result"&&chosen?.result&&<><section className={css.hero}><span className={css.kicker}>{mod.title} · KẾT QUẢ</span><div className={css.score}>{chosen.result.score}/100</div><h2>{chosen.result.passed?"Đạt kiểm tra kiến thức":"Chưa đạt kiểm tra kiến thức"}</h2><p>{chosen.result.correct}/{chosen.result.total} câu đúng · {clock(chosen.result.elapsedSeconds)} · {chosen.result.timedOut?"Hết giờ":"Đã nộp"}</p><p className={css.meta}>Kết quả không tự động cấp chứng nhận hoặc thay đổi quyền nghiệp vụ.</p></section><section className={css.panel}><h2>Nội dung cần ôn</h2>{chosen.result.reviewTopics.length?chosen.result.reviewTopics.map(t=><p key={t}>• {t}</p>):<p>Không có nội dung cần ôn thêm từ lần kiểm tra này.</p>}<AppButton onClick={()=>setView("module")}>Quay về học phần</AppButton><AppButton variant="secondary" disabled={busy} onClick={()=>void start()}>Làm lại</AppButton></section></>}
 </div>;
}
