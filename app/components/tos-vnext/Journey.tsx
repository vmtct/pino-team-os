import {useState,useEffect} from "react";
import {plans,readJourney,type Step,type PublishedPlan} from "@/lib/pap2917-journey";
import {AppButton} from "../tos-ds";
import rail from "./classroom-dates.module.css";
type Props={scope:Parameters<typeof plans>[0];open:()=>void};
export function Journey({scope,open}:Props){
 const [list,set]=useState<PublishedPlan[]|null>(),[retry,again]=useState(0);
 const {centerId,studentId,runningClassId,localDate,teachingContextKey}=scope;
 useEffect(()=>{
  const c=new AbortController();
  void plans({centerId,studentId,runningClassId,localDate,teachingContextKey},c.signal)
   .then(x=>{if(!c.signal.aborted)set(x)}).catch(()=>{if(!c.signal.aborted)set(null)});
  return ()=>c.abort();
 },[centerId,studentId,runningClassId,localDate,teachingContextKey,retry]);
 if(list===null)return <AppButton variant="secondary" onClick={()=>again(retry+1)}>Tải lại lộ trình</AppButton>;
 return <>{list?.map(x=><Outline key={x.id+":"+x.version} item={x} scope={scope} open={open}/>)}</>;
}
function Outline({item,scope,open}:Props&{item:PublishedPlan}){
 const [expanded,show]=useState(false),[steps,set]=useState<Step[]|null>(),{plan}=item;
 const {centerId,studentId,runningClassId,localDate,teachingContextKey}=scope;
 useEffect(()=>{
  if(!expanded)return;
  const c=new AbortController();
  const codes=plan.stages.flatMap(s=>s.lessons.flatMap(l=>l.code?[l.code]:[]));
  void readJourney({centerId,studentId,runningClassId,localDate,teachingContextKey},codes,c.signal)
   .then(x=>{if(!c.signal.aborted)set(x)}).catch(()=>{if(!c.signal.aborted)set(null)});
  return ()=>c.abort();
 },[expanded,plan,centerId,studentId,runningClassId,localDate,teachingContextKey]);
 const active=(code:string|null)=>steps?.some(x=>x.current&&x.code===code);
 const pending=steps?.filter(x=>!x.done&&x.date<=localDate).sort((a,b)=>a.date.localeCompare(b.date))[0];
 const suggestion=pending&&steps?.every(x=>x.done!==null)&&plan.stages.flatMap(s=>s.lessons).find(l=>l.code===pending.code);
 const required=plan.stages.filter(s=>!s.optional);
 const roles:Record<string,string>={Practice:"Luyện tập",Portfolio:"Hồ sơ năng lực",Foundation:"Nền tảng",Development:"Phát triển",Anchor:"Trọng tâm",Transfer:"Vận dụng",Stretch:"Mở rộng"};
 return <div className={rail.journey}>
  <strong>{plan.specialty} · {plan.title}</strong>
  <small>{plan.stages.length} chặng · {required.flatMap(s=>s.lessons).length} bài bắt buộc · {required.reduce((n,s)=>n+s.units,0)} buổi</small>
  <AppButton variant="secondary" onClick={()=>{show(!expanded);set(undefined)}}>{expanded?"Thu gọn tiến trình":"Xem tiến trình"}</AppButton>
  {expanded&&<section aria-label="Hành trình năng lực">
   <h3>Hành trình năng lực</h3><p>{plan.notes}</p>
   {steps===undefined?<p role="status">Đang tải tiến độ…</p>:!steps||steps.some(x=>x.done===null)?<p>Chưa xác minh đủ kết quả</p>:steps.length?<strong>{steps.filter(x=>x.done).length}/{steps.length} nhiệm vụ đã giao hoàn thành</strong>:<p>Chưa có nhiệm vụ trong lộ trình</p>}
   {suggestion&&<p>Gợi ý tiếp tục · <strong>{suggestion.name}</strong></p>}
   <div className={rail.stageRail}>{plan.stages.map((s,i)=>
    <span key={s.id} aria-current={s.lessons.some(l=>active(l.code))?"step":undefined}>Chặng {i+1}</span>)}</div>
   {plan.stages.map((s,i)=><article key={s.id} aria-current={s.lessons.some(l=>active(l.code))?"step":undefined}>
     <small>Chặng {i+1} · {roles[s.role]??s.role} · {s.units} buổi{s.optional?" · Tự chọn":""}</small>
     <strong>{s.name}</strong><p>{s.notes}</p>
     {s.lessons.length>1&&<small>{s.order==="Free"?"Tự chọn thứ tự":"Thực hiện lần lượt"}</small>}
     {s.lessons.map(l=><div className={rail.planLesson} key={l.id}>
       {(s.lessons.length>1||s.name!==l.name)&&<strong>{l.name}</strong>}
       <small>{l.sessions} buổi</small>
       {steps?.filter(x=>x.code===l.code).map((x,j)=><div key={j}>
        <small>{x.date.split("-").reverse().join("/")}{x.current?" · Buổi đang xem":""} · {x.done===null?"Chưa xác minh":x.done?"Đã hoàn thành":"Đang thực hiện"}</small>
        {x.current&&<AppButton variant="secondary" onClick={open}>Xem nhiệm vụ buổi này</AppButton>}
       </div>)}
     </div>)}
   </article>)}
  </section>}
 </div>;
}
