"use client";
import {classroomRosterFlight} from "@/lib/tos-mission-assignment-tab-read";
import {lessonHandoff} from "@/lib/pap2917-lesson-handoff";
import {nativeLessonTarget,readPublishedLesson} from "@/lib/pap2999-native-lesson";
import {Journey} from "./Journey";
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
import type {MissionTabReadState} from "@/lib/tos-mission-assignment-tab-read";
import type {Student} from "@/lib/tos-classroom-v4-view-model";
const fold=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").trim();
export function Roster({people,render,add}:{people:Student[];render:(s:Student)=>React.ReactNode;add?:React.ReactNode}){
 const [query,search]=useState("");
 const visible=people.filter(s=>fold(s.name).includes(fold(query)));
 return <>
  <div className={rail.rosterHead}><h2>Học viên ({people.length})</h2>
   <input type="search" aria-label="Tìm học viên" placeholder="Tìm" value={query} onChange={e=>search(e.target.value)}/>
   {add}
  </div>
  {visible.map(render)}
  {!!people.length&&!visible.length&&<p role="status">Không tìm thấy học viên.</p>}
 </>;
}
export function LearnerEntry({student,read,logged,onSelect}:{student:Student;read?:MissionTabReadState;logged?:boolean;onSelect:()=>void}){
 const {name,gender,age}=student;
 const group=read?.groups.find(g=>g.studentId===student.id);
 const tasks=group?.cards.filter(c=>c.status==="ASSIGNED").map(c=>c.missionNameSnapshot);
 const mission=!read||read.state==="UNAVAILABLE"?"Chưa tải được nhiệm vụ":read.state==="LOADING"?"Đang tải nhiệm vụ…":tasks?.length?tasks.join(" · "):group||read.state==="EMPTY"?"Chưa có nhiệm vụ":"Chưa xác minh nhiệm vụ";
 return <button type="button" className={rail.entry} onClick={onSelect}>
  <span className={rail.summary}>
   <strong><span>{name.replace(/\s*\((\d+)\)$/,"")}</span>
    {gender==="Nam"?<b aria-label="Nam">♂</b>:gender==="Nữ"?<b aria-label="Nữ">♀</b>:null}
    {age!=null&&<b>{age} tuổi</b>}
   </strong>
   <small>{mission}</small>
   <small>{logged===undefined?"Chưa tải được nhật ký":logged?"Đã ghi nhật ký":"Chưa có nhật ký"}</small>
  </span><span aria-hidden="true">›</span>
 </button>;
}
export default function ClassroomLearner({takeRosterDay,model,group,historical=false,initialStudent="",onProfile,diaryEditor}:{takeRosterDay?:Parameters<typeof classroomRosterFlight>[0];diaryEditor?:React.ReactNode;onProfile?:()=>void;historical?:boolean;initialStudent?:string;model:ClassroomV4ViewModel;group:ScheduledClass}){
 const [rosterFlight]=useState(()=>classroomRosterFlight(takeRosterDay));
 const [handoff]=useState(lessonHandoff);
 useEffect(()=>()=>handoff.reset(),[handoff,model.centerId,model.today,group.id]);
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
 const scope={centerId:model.centerId,localDate:model.today,runningClassId:group.runningClassId,teachingContextKey:group.id,pathProgramId:group.pathProgramId,pathLabel:group.path};
 if(!selected)return <section aria-label="Danh sách học viên">
  <MissionAssignmentTab visible={false} preparing rosterFlight={rosterFlight} readOnly historical={historical} scope={scope} key={JSON.stringify(scope)}
   renderRoster={read=><Roster people={rows.map(r=>r.student)} render={student=><article key={student.id} className={rail.row}>
    <LearnerEntry student={student} read={read} logged={(model.diaryOccurrenceReadState?.[group.id]??model.diaryReadState)==="LOADED"?!!rows.find(r=>r.student.id===student.id)?.diaries.length:undefined} onSelect={()=>{
     const card=read.groups.find(g=>g.studentId===student.id)?.cards.find(c=>c.status==="ASSIGNED"&&c.lessonAvailable&&nativeLessonTarget(window.location.host,c.missionId));
     if(card)handoff.start({centerId:scope.centerId,localDate:scope.localDate,runningClassId:scope.runningClassId,teachingContextKey:scope.teachingContextKey,missionId:card.missionId,name:card.missionNameSnapshot,studentId:student.id,assignmentId:card.assignmentId},card.version,readPublishedLesson);
     pick(student.id);go(0);
    }}/>
   </article>}/>}/>
  {!rows.length&&<p role="status">Chưa có học viên đủ điều kiện trong buổi này.</p>}
 </section>;
 const {student,diaries}=selected;
 const writable=!!diaryEditor&&!historical&&!diaries.length&&(model.diaryOccurrenceReadState?.[group.id]??model.diaryReadState)==="LOADED";
 return <>
  <h2 className={rail.title}>{student.name}</h2>
  <MissionAssignmentTab visible={tab===1} key={JSON.stringify([model.centerId,model.today,group.id,student.id])} preparing rosterFlight={rosterFlight} readOnly={historical} historical={historical} scope={scope} selectedStudentId={student.id} handoff={handoff} diaryAction={{label:writable?"Ghi nhật ký":"Xem nhật ký",open:()=>{if(writable)edit(true);go(2)}}}
   renderOverview={(cards,choose)=>tab===0&&<section role="tabpanel" aria-labelledby="learner-tab-0">
   <article className={rail.course} data-tos-slot={slot(styles.classCard)}>
    <h3>Khóa học</h3><strong>{group.path==="—"?student.path:group.path}</strong>
    {cards.filter(card=>card.status==="ASSIGNED").map(card=><p key={card.assignmentId}>{card.missionNameSnapshot}</p>)}

    <AppButton variant="secondary" onClick={()=>go(1)}>{cards.length?"Xem nhiệm vụ buổi này":"Xem nhiệm vụ"}</AppButton>
    <Journey key={JSON.stringify([student.id,group.id,model.today,model.centerId])} scope={{...scope,studentId:student.id}}/>
    {choose&&<AppButton variant="secondary" onClick={choose}>Xem nhiệm vụ khác</AppButton>}
    {onProfile&&<AppButton variant="secondary" onClick={onProfile}>Hồ sơ & lịch sử</AppButton>}
   </article>
  </section>}/>
  {(tab===2||editing)&&<section hidden={tab!==2} role="tabpanel" aria-labelledby="learner-tab-2">
    {!(editing&&writable)&&<>
    <h3>Nhật ký · {model.today.split("-").reverse().join("/")}</h3>
    {(model.diaryOccurrenceReadState?.[group.id]??model.diaryReadState)!=="LOADED"?<p role="status">Chưa tải được nhật ký buổi này.</p>:diaries.length?diaries.map(d=><article key={d.id}>
     <h3>{d.status==="CLOSED"?"Đã đóng":"Đã ghi nhận"}</h3><p>{d.notes||"Chưa có nhận xét."}</p>
     {d.difficulty&&<p>{d.difficulty}</p>}
     {d.missions.map(m=><p key={m.id}>{m.name}</p>)}
    </article>):<p role="status">Buổi này chưa có nhật ký.</p>}
    </>}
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
