"use client";
import {useClassroomBack} from "./useClassroomBack";
import {useState,useRef,useEffect} from "react";
import type {ClassroomV4ViewModel,ScheduledClass} from "@/lib/tos-classroom-v4-view-model";
import {learnerRows} from "@/lib/classroom-learner";
import {AppButton,createSlotKeys} from "../tos-ds";
import {FontAwesomeIcon,faArrowLeft,faUsers,faFlag,faClipboardList} from "./classroom-icons";
import MissionAssignmentTab from "./MissionAssignmentTab";
import rail from "./classroom-dates.module.css";
import styles from "./classroom.module.css";
const slot=createSlotKeys(styles);
const tabs=[["Tổng quan",faUsers],["Nhiệm vụ",faFlag],["Nhật ký",faClipboardList]] as const;
export function LearnerEntry({name,onSelect}:{name:string;onSelect:()=>void}){
 const code=name.match(/\s*\((\d+)\)$/);
 const label=code?name.slice(0,code.index):name;
 const initials=label.trim().split(/\s+/).slice(-2).map(part=>part[0]).join("").toUpperCase();
 return <button type="button" className={rail.entry} onClick={onSelect}><span aria-hidden="true">{initials}</span><strong>{label}{code&&<small>#{code[1]}</small>}</strong><span aria-hidden="true">›</span></button>;
}
export default function ClassroomLearner({model,group,historical=false,initialStudent="",onProfile,diaryEditor}:{diaryEditor?:React.ReactNode;onProfile?:()=>void;historical?:boolean;initialStudent?:string;model:ClassroomV4ViewModel;group:ScheduledClass}){
 const [id,pick]=useState(initialStudent),[tab,go]=useState(0);
 useClassroomBack(!!id&&!initialStudent,()=>pick(""));
 const [editing,edit]=useState(false);
 const island=useRef<HTMLElement>(null);
 useEffect(()=>{
  const bar=island.current,panel=bar?.closest("."+rail.panel);
  if(!bar||!panel)return;
  const scroll=()=>{bar.dataset.compact=String(panel.scrollTop>64)};
  scroll();
  panel.addEventListener("scroll",scroll,{passive:true});
  return ()=>panel.removeEventListener("scroll",scroll);
 },[id,tab]);
 const rows=learnerRows(model,group),selected=rows.find(x=>x.student.id===id);
 if(!selected)return <section aria-label="Danh sách học viên">
  <h2>Học viên ({rows.length})</h2>
  {!rows.length&&<p role="status">Chưa có học viên đủ điều kiện trong buổi này.</p>}
  {rows.map(({student})=><article key={student.id} className={rail.row}>
   <LearnerEntry name={student.name} onSelect={()=>{pick(student.id);go(0)}}/>
  </article>)}
 </section>;
 const {student,diaries}=selected;
 const scope={centerId:model.centerId,localDate:model.today,runningClassId:group.runningClassId,teachingContextKey:group.id,pathProgramId:group.pathProgramId,pathLabel:group.path};
 return <>
  <h2 className={rail.title}>{student.name}</h2>
  <MissionAssignmentTab visible={tab===1} key={JSON.stringify([model.centerId,model.today,group.id,student.id])} preparing readOnly={historical} historical={historical} scope={scope} selectedStudentId={student.id}
   renderOverview={cards=>tab===0&&<section role="tabpanel" aria-labelledby="learner-tab-0">
   <article className={rail.course} data-tos-slot={slot(styles.classCard)}>
    <h3>Khóa học</h3><strong>{group.path==="—"?student.path:group.path}</strong>
    {/* PMS J02-C1 supporting mission codes, not a grant or an enrollment assertion. */}
    {cards.some(c=>c.status==="ASSIGNED"&&/^AC-FIX-VER-CHR-M1-0[23]$/.test(c.missionCodeSnapshot))&&<p>J02-C1 · Vẽ dàn nhân vật truyện tranh</p>}
    {cards.filter(card=>card.status==="ASSIGNED").map(card=><p key={card.assignmentId}>{card.missionCodeSnapshot} · {card.missionNameSnapshot}</p>)}

    <AppButton variant="secondary" onClick={()=>go(1)}>Xem nhiệm vụ</AppButton>
    {onProfile&&<AppButton variant="secondary" onClick={onProfile}>Hồ sơ & lịch sử</AppButton>}
   </article>
  </section>}/>
  {(tab===2||editing)&&<section hidden={tab!==2} role="tabpanel" aria-labelledby="learner-tab-2">
    <h3>Nhật ký · {model.today.split("-").reverse().join("/")}</h3>
    {(model.diaryOccurrenceReadState?.[group.id]??model.diaryReadState)!=="LOADED"?<p role="status">Chưa tải được nhật ký buổi này.</p>:diaries.length?diaries.map(d=><article key={d.id}>
     <h3>{d.status==="CLOSED"?"Đã đóng":"Đã ghi nhận"}</h3><p>{d.notes||"Chưa có nhận xét."}</p>
     {d.difficulty&&<p>{d.difficulty}</p>}
     {d.missions.map(m=><p key={m.id}>{m.name}</p>)}
    </article>):<p role="status">Buổi này chưa có nhật ký.</p>}
    {!diaryEditor&&initialStudent&&!diaries.length&&<p>Chế độ nhiệm vụ chỉ cho xem nhật ký. Mở lớp theo quy trình để ghi nhật ký.</p>}
    {diaryEditor&&!historical&&!diaries.length&&(model.diaryOccurrenceReadState?.[group.id]??model.diaryReadState)==="LOADED"&&(editing?diaryEditor:<AppButton variant="secondary" onClick={()=>edit(true)}>Ghi nhật ký</AppButton>)}
  </section>}
  <nav ref={island} className={rail.island} aria-label="Điều hướng học viên">
   <button type="button" aria-label="Back" onClick={()=>history.back()}><FontAwesomeIcon icon={faArrowLeft}/><span>Back</span></button>
   <div role="tablist" className={rail.learnerTabs} aria-label="Học viên">
   {tabs.map(([name,icon],i)=><button type="button" role="tab" id={"learner-tab-"+i} key={name} aria-label={name} aria-selected={tab===i} onClick={event=>{event.currentTarget.closest("section[data-tos-vnext],section[aria-label]")?.scrollTo(0,0);go(i)}}><FontAwesomeIcon icon={icon}/><span>{name}</span></button>)}
   </div>
  </nav>
 </>;
}
