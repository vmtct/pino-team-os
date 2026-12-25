"use client";
import {useEffect,useState,type ReactNode} from "react";
import {classroomReadErrorMessage,loadClassroomV4} from "@/lib/tos-classroom-v4-reader";
import {type ClassroomV4ViewModel} from "@/lib/tos-classroom-v4-view-model";
import styles from "./classroom.module.css";
import {AppButton,createSlotKeys} from "../tos-ds";
import ClassroomLearner from "./ClassroomLearner";

const slot=createSlotKeys(styles);
type Props={centerId:string;today:string;label:string;children:ReactNode};
export default function MissionPreparation({centerId,today,label,children}:Props){
 const [date,setDate]=useState("");
 const next=new Date(today+"T00:00:00Z");
 next.setUTCDate(next.getUTCDate()+1);
 const tomorrow=next.toISOString().slice(0,10);
 return <>
  <div className={styles.sectionHead} data-tos-slot={slot(styles.sectionHead)}>
   <AppButton variant="secondary" onClick={()=>setDate(date?"":tomorrow)}>{date?"Về lớp hôm nay":"Chuẩn bị bài"}</AppButton>
   {date&&<label>Ngày học <input type="date" min={tomorrow} value={date} onChange={e=>setDate(e.target.value||tomorrow)}/></label>}
  </div>
  {!date?children:date<tomorrow?<p role="alert">Chọn ngày học sau hôm nay.</p>:
   <PreparationDay key={date} date={date} centerId={centerId} label={label}/>}
 </>;
}

function PreparationDay({centerId,date,label}:{centerId:string;date:string;label:string}){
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
 return <section aria-label="Chuẩn bị bài">
  <h2>Giao nhiệm vụ trước buổi học</h2>
  <label>Lớp học <select value={id} onChange={e=>select(e.target.value)}>
   <option value="">Chọn lớp</option>
   {classes.map(c=><option key={c.id} value={c.id}>{c.time} · {c.name} · {c.room}</option>)}
  </select></label>
  {current&&model&&<ClassroomLearner key={current.id} group={current} model={model}/>}
 </section>;
}
