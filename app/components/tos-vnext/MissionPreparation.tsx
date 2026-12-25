"use client";
import {useEffect,useState,type ReactNode} from "react";
import {classroomReadErrorMessage,loadClassroomV4} from "@/lib/tos-classroom-v4-reader";
import {type ClassroomV4ViewModel} from "@/lib/tos-classroom-v4-view-model";
import styles from "./classroom.module.css";
import {AppButton,createSlotKeys} from "../tos-ds";
import ClassroomLearner from "./ClassroomLearner";

import rail from "./classroom-dates.module.css";
import {FontAwesomeIcon,faBookOpen,faClock,faUsers} from "./classroom-icons";
import {tosClassroomOpeningPath} from "@/lib/tos-vnext-pathnames";
import {tosVNextScopedHref} from "@/lib/tos-vnext-canonical-entry";
import {classDays} from "@/lib/classroom-days";
const slot=createSlotKeys(styles);
type Props={centerId:string;today:string;label:string;children:ReactNode};
export default function MissionPreparation({centerId,today,label,children}:Props){

 const [date,setDate]=useState(today);
 const days=classDays(date);
 return <div className={rail.viewport}>
  <nav className={rail.dates} aria-label="Ngày học">
   <div>{days.map(({iso,weekday,label:short})=><button key={iso} type="button" aria-label={iso.split("-").reverse().join("/")} aria-current={iso===today?"date":undefined} aria-pressed={iso===date} onClick={e=>{
    if(date===iso)return;
    const track=e.currentTarget.parentElement!;
    const delta=e.currentTarget.offsetLeft-(track.children[2] as HTMLElement).offsetLeft;
    setDate(iso);
    if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)track.animate([{transform:"translateX("+delta+"px)"},{transform:"translateX(0)"}],{duration:260,easing:"ease-out"});
   }}><span>{iso===today?"Hôm nay":weekday}</span><b>{short}</b></button>)}</div>
  </nav>
  {date===today?children:<PreparationDay key={date} date={date} centerId={centerId} label={label} historical={date<today}/>}
 </div>;
}

function PreparationDay({centerId,date,label,historical}:{historical:boolean;centerId:string;date:string;label:string}){
 const [model,setModel]=useState<ClassroomV4ViewModel>();
 const classes=model?.classes.filter(c=>c.id===c.runningClassId+":"+date);
 const [error,setError]=useState("");
 const [id,select]=useState("");
 useEffect(()=>{
  let active=true;
  void loadClassroomV4(centerId,date,label).then(day=>{if(active)setModel(day)}).catch(e=>{if(active)setError(classroomReadErrorMessage(e?.status))});
  return ()=>{active=false};
 },[centerId,date,label]);
 if(error)return <p role="alert">{error}</p>;
 if(!classes)return <p role="status">Đang tải lịch lớp…</p>;
 if(!classes.length)return <p role="status">Không có lớp phù hợp trong ngày đã chọn.</p>;
 const current=classes.find(c=>c.id===id);
 return <section className={rail.panel} aria-label={historical?"Lịch sử lớp học":"Chuẩn bị bài"}>
 {current&&model?<><AppButton variant="secondary" onClick={()=>select("")}>‹ Danh sách lớp</AppButton>
 <h3>{current.name} · {current.time}</h3>
 <ClassroomLearner key={current.id} group={current} model={model}/></>:classes.map(c=>{
 const path=tosClassroomOpeningPath(c.runningClassId,date);
 return <article key={c.id} className={styles.classCard} data-tos-slot={slot(styles.classCard)}>
  <div className={styles.classTop} data-tos-slot={slot(styles.classTop)}>
   <div className={styles.classIcon} data-tos-slot={slot(styles.classIcon)}><FontAwesomeIcon icon={faBookOpen}/></div>
   <div className={styles.classSummary} data-tos-slot={slot(styles.classSummary)}>
    <strong>{c.name}</strong><span><FontAwesomeIcon icon={faClock}/> {c.time} {c.room}</span>
    <span><FontAwesomeIcon icon={faUsers}/> Dạy chung: {c.staff.join(" · ")||"Chưa có thông tin"}</span>
   </div>
  </div>
  <div className={styles.classFooter} data-tos-slot={slot(styles.classFooter)}>
   <div><span className={styles.badgePending} data-tos-slot={slot(styles.badgePending)}>{historical?"Đã qua":"Sắp diễn ra"}</span><small>{c.expected.length} học viên dự kiến</small></div>
   <button type="button" className={styles.primaryButton} data-tos-slot={slot(styles.primaryButton)} disabled={historical&&!path} onClick={()=>{
    if(historical){if(path)window.location.assign(tosVNextScopedHref(path,centerId));return}
    select(c.id)
   }}>{historical?"Xem lại":"Xem lớp"}</button>
  </div>
 </article>
 })}
 </section>;
}
