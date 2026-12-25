"use client";
import {useState} from "react";
import type {ClassroomV4ViewModel,ScheduledClass} from "@/lib/tos-classroom-v4-view-model";
import {learnerRows} from "@/lib/classroom-learner";
import {AppButton,AppNavShell,createSlotKeys} from "../tos-ds";
import {FontAwesomeIcon,faUsers,faFlag,faClipboardList} from "./classroom-icons";
import MissionAssignmentTab from "./MissionAssignmentTab";
import styles from "./classroom.module.css";
const slot=createSlotKeys(styles);
const tabs=[["Tổng quan",faUsers],["Nhiệm vụ",faFlag],["Nhật ký",faClipboardList]] as const;
export default function ClassroomLearner({model,group}:{model:ClassroomV4ViewModel;group:ScheduledClass}){
 const [id,pick]=useState(""),[tab,go]=useState(0);
 const rows=learnerRows(model,group),selected=rows.find(x=>x.student.id===id);
 if(!selected)return <section aria-label="Danh sách học viên">
  <h2>Học viên ({rows.length})</h2>
  {!rows.length&&<p role="status">Chưa có học viên đủ điều kiện trong buổi này.</p>}
  {rows.map(({student})=><article key={student.id} className={styles.classCard} data-tos-slot={slot(styles.classCard)}>
   <AppButton variant="secondary" onClick={()=>{pick(student.id);go(0)}}>{student.name} ›</AppButton>
  </article>)}
 </section>;
 const {student,diaries}=selected;
 const scope={centerId:model.centerId,localDate:model.today,runningClassId:group.runningClassId,teachingContextKey:group.id,pathProgramId:group.pathProgramId,pathLabel:group.path};
 return <>
  <AppButton variant="secondary" onClick={()=>pick("")}>‹ Danh sách học viên</AppButton>
  <h2>{student.name}</h2>
  {tab===0&&<section role="tabpanel" aria-labelledby="learner-tab-0">
   <article className={styles.classCard} data-tos-slot={slot(styles.classCard)}>
    <h3>Khóa học</h3><strong>{group.path==="—"?student.path:group.path}</strong>
    <p>{group.name} · {group.time}</p>
    <AppButton variant="secondary" onClick={()=>go(1)}>Xem nhiệm vụ</AppButton>
   </article>
  </section>}
  {tab===1&&<MissionAssignmentTab key={student.id} preparing scope={scope} selectedStudentId={student.id}/>}
  {tab===2&&<section role="tabpanel" aria-labelledby="learner-tab-2">
    {(model.diaryOccurrenceReadState?.[group.id]??model.diaryReadState)!=="LOADED"?<p role="status">Chưa tải được nhật ký buổi này.</p>:diaries.length?diaries.map(d=><article key={d.id}>
     <h3>{d.status==="CLOSED"?"Đã đóng":"Đã ghi nhận"}</h3><p>{d.notes||"Chưa có nhận xét."}</p>
     {d.missions.map(m=><p key={m.id}>{m.name}</p>)}
    </article>):<p role="status">Buổi này chưa có nhật ký.</p>}
  </section>}
  <AppNavShell className={styles.bottomNav} data-tos-slot={slot(styles.bottomNav)} role="tablist" label="Điều hướng học viên">
   {tabs.map(([name,icon],i)=><button type="button" role="tab" id={"learner-tab-"+i} key={name} aria-selected={tab===i} onClick={()=>go(i)}><FontAwesomeIcon icon={icon}/><span>{name}</span></button>)}
  </AppNavShell>
 </>;
}
