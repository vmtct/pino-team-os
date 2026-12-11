"use client";
/** PAP-945: Core supplies identity/scope; the approved renderer receives no demo datastore. */
import {useEffect,useState} from "react";
import {classroomReadErrorMessage,loadClassroomV4} from "@/lib/tos-classroom-v4-reader";
import {type ClassroomV4ViewModel} from "@/lib/tos-classroom-v4-view-model";
import {selectTosClassroomOpeningView,tosClassroomOpeningPath,type TosClassroomOpeningRoute} from "@/lib/tos-vnext-pathnames";
import {tosVNextScopedHref} from "@/lib/tos-vnext-canonical-entry";
import {AppButton} from "../tos-ds";
import type {M11ClassroomReadPorts} from "@/lib/tos-m11-native-classroom-ports";
import ClassroomV4Presentation from "./ClassroomV4Presentation";
type ReadState={key:string;model:ClassroomV4ViewModel|null;status:number|null;busy:boolean};
export function TosVNextClassroom({centerId,localDate,profileLabel,onDetailChange,readOnly=false,openingRoute,canonicalNavigation=false,nativeRead}:{centerId:string;localDate:string;profileLabel?:string|null;onDetailChange:(open:boolean)=>void;readOnly?:boolean;openingRoute?:TosClassroomOpeningRoute;canonicalNavigation?:boolean;nativeRead?:M11ClassroomReadPorts}){
 const [refresh,setRefresh]=useState(0);
 const key=JSON.stringify([centerId,localDate,refresh,openingRoute?.path??null]);
 const [read,setRead]=useState<ReadState>({key:"",model:null,status:null,busy:true});
 useEffect(()=>{
  let active=true;onDetailChange(false);setRead({key,model:null,status:null,busy:true});
  const work=nativeRead?nativeRead.load(centerId,localDate,profileLabel||"Nhân sự"):loadClassroomV4(centerId,localDate,profileLabel||"Nhân sự");
  void work.then(model=>{
   if(active)setRead({key,model,status:null,busy:false});
  }).catch(error=>{if(active)setRead({key,model:null,status:typeof error?.status==="number"?error.status:null,busy:false})});
  return()=>{active=false};
 },[centerId,localDate,refresh,key,profileLabel,onDetailChange,nativeRead]);
 if(read.key!==key||read.busy)return <p role="status">Đang tải lớp học…</p>;
 if(!read.model)return <section aria-label="Trạng thái lớp học"><p role="alert">{classroomReadErrorMessage(read.status)}</p><AppButton variant="secondary" onClick={()=>setRefresh(x=>x+1)}>Tải lại</AppButton></section>;
 const initialView=openingRoute?selectTosClassroomOpeningView(openingRoute,centerId,localDate,read.model):undefined;
 if(openingRoute&&!initialView)return <p role="alert">Lớp yêu cầu không thuộc cơ sở hoặc ngày học được phép xem.</p>;
 if(read.model.classes.length===0)return <p>Không có lớp được phân công/được phép xem hôm nay.</p>;
 const navigateOpening=canonicalNavigation&&!nativeRead&&!readOnly&&!openingRoute?(classId:string)=>{
  const model=read.model;
  if(!model||model.centerId!==centerId||model.today!==localDate)return false;
  const matches=model.classes.filter(c=>c.id===classId);
  if(matches.length!==1)return false;
  const path=tosClassroomOpeningPath(matches[0].runningClassId,localDate);
  if(!path||matches[0].id!==matches[0].runningClassId+":"+localDate)return false;
  window.location.assign(tosVNextScopedHref(path,centerId));return true;
 }:undefined;
 const navigateLauncher=canonicalNavigation&&!nativeRead&&!readOnly&&openingRoute?()=>{
  window.location.assign(tosVNextScopedHref("/tos/classroom",centerId));return true;
 }:undefined;
 return <ClassroomV4Presentation key={key} model={read.model} initialView={initialView??undefined} onDetailChange={onDetailChange} nativeRead={nativeRead} readOnly={readOnly||!!nativeRead} onOpeningNavigate={navigateOpening} onLauncherNavigate={navigateLauncher} onRosterChanged={async(classId,studentId)=>{
  if(nativeRead)throw new Error("CLASSROOM_WRITE_NOT_ADMITTED");
  const model=await loadClassroomV4(centerId,localDate,profileLabel||"Nhân sự");
  if(!model.data.participants[classId]?.includes(studentId))throw new Error("Roster inclusion not visible");
  setRead(previous=>previous.key===key?{...previous,model}:previous);
 }}/>;
}
