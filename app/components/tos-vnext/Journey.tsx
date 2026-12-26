import {validPlan} from "@/lib/pap2917-plan";
import {useState,useEffect} from "react";
import {readJourney,type Step,type Stage} from "@/lib/pap2917-journey";
import {AppButton} from "../tos-ds";
import rail from "./classroom-dates.module.css";

export function Journey({scope,assignmentId,stage,open}:{scope:Parameters<typeof readJourney>[0];assignmentId:string;stage:Stage;open:()=>void}){
 const [expanded,show]=useState(false),[steps,set]=useState<Step[]|null>(null),[failed,fail]=useState(false);
 const {centerId,studentId,runningClassId,localDate,teachingContextKey}=scope;
 useEffect(()=>{
  if(!expanded)return;
  const controller=new AbortController();
  set(null);fail(false);
  void readJourney({centerId,studentId,runningClassId,localDate,teachingContextKey},assignmentId,controller.signal)
   .then(rows=>{if(!controller.signal.aborted)set(rows)})
   .catch(()=>{if(!controller.signal.aborted)fail(true)});
  return ()=>controller.abort();
 },[expanded,assignmentId,centerId,studentId,runningClassId,localDate,teachingContextKey]);
 const verified=steps?.length===stage.stageCount&&steps.every(x=>x.done!==null);
 const next=steps?.find(x=>x.done===false);
 return <div className={rail.journey}>
  <strong>{stage.specialtyCode} · {stage.title}</strong>
  <p>{stage.goal}</p>
  <AppButton variant="secondary" onClick={()=>show(!expanded)}>{expanded?"Thu gọn tiến trình":"Xem tiến trình"}</AppButton>
  {expanded&&<section aria-label="Hành trình năng lực">
   {failed?<p role="status">Chưa xác minh được lộ trình. Thu gọn và mở lại để thử lại.</p>:!steps?<p role="status">Đang tải tiến trình…</p>:<>
    {verified&&<p>{steps.filter(x=>x.done).length}/{stage.stageCount} nhiệm vụ đã giao hoàn thành</p>}
    {!validPlan(stage.roadmap)&&steps.map(x=><article key={x.stage.stage} aria-current={x.current?"step":undefined}>
     <small>{x.date.split("-").reverse().join("/")} · {x.current?"Buổi đang xem":"Buổi khác"}</small>
     <strong>{x.name}</strong><p>{x.stage.goal}</p>
     <small>{x.done===null?"Chưa xác minh kết quả":x.done?"Đã hoàn thành":"Đang thực hiện"}</small>
     {x.current&&<AppButton variant="secondary" onClick={open}>Xem nhiệm vụ buổi này</AppButton>}
    </article>)}
    {verified&&<p>{next?"Gợi ý tiếp tục · "+next.name:"Giáo viên kiểm tra minh chứng trước khi xác nhận mốc năng lực."}</p>}
   </>}
  {validPlan(stage.roadmap)&&<section aria-label="Lộ trình chuyên đề">
   <h3>Hành trình năng lực</h3>
   <strong>{stage.roadmap.stages.length} chặng · {stage.roadmap.stages.flatMap(s=>s.lessons).length} bài Fixed · {stage.roadmap.stages.reduce((n,s)=>n+s.units,0)} buổi</strong>
   <p>{stage.roadmap.notes}</p>
   <div className={rail.stageRail}>{stage.roadmap.stages.map((s,i)=>
    <span key={s.id} aria-current={s.lessons.some(l=>l.code===stage.code)?"step":undefined}>Chặng {i+1}</span>)}</div>
   {stage.roadmap.stages.map((s,i)=>{
    const active=s.lessons.some(l=>l.code===stage.code);
    return <article key={s.id} aria-current={active?"step":undefined}>
     <small>Chặng {i+1} · {s.role==="Portfolio"?"Hồ sơ năng lực":"Luyện tập"} · {s.units} buổi</small>
     <strong>{s.name}</strong><p>{s.notes}</p>
     {s.lessons.length>1&&<small>Thực hiện theo thứ tự tự chọn</small>}
     {s.lessons.map(l=>{
      const step=l.code?steps?.find(x=>x.stage.code===l.code):undefined;
      return <div className={rail.planLesson} key={l.id}>
       {(s.lessons.length>1||s.name!==l.name)&&<strong>{l.name}</strong>}
       <small>{l.sessions} buổi{step?" · "+step.date.split("-").reverse().join("/")+(step.current?" · Buổi đang xem":" · Buổi khác"):active?"":" · Trong lộ trình"}</small>
       {step&&<><p>{step.stage.goal}</p><small>{step.done===null?"Chưa xác minh kết quả":step.done?"Đã hoàn thành":"Đang thực hiện"}</small>
       {step.current&&<AppButton variant="secondary" onClick={open}>Xem nhiệm vụ buổi này</AppButton>}</>}
      </div>;
     })}
    </article>;
   })}
  </section>}
  </section>}
 </div>;
}
