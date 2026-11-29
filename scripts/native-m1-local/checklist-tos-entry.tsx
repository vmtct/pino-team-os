/** PAP-2439 / PAP-759: local native TOS review, preserves Ca Làm Camera and adds Lớp Học. */
import {useState,useMemo} from "react";
import {createRoot} from "react-dom/client";
import {TosVNextFrame,TosVNextAppHeader,type TosVNextAppId} from "@/app/components/tos-ds";
import {TosVNextHome} from "@/app/components/tos-vnext/TosVNextHome";
import {TosVNextShift} from "@/app/components/tos-vnext/TosVNextShift";
import ClassroomV4Presentation from "@/app/components/tos-vnext/ClassroomV4Presentation";
import {isTosCameraLocalReview} from "@/lib/pap1612-tos-camera-review";
import {createTosCameraReview,TOS_CAMERA_REVIEW_CENTER,TOS_CAMERA_REVIEW_DATE} from "@/lib/pap1612-tos-camera-fixture";
import {checklistSeed,type ChecklistFixture} from "@/lib/pap2439-checklist-fixture";
import type {ClassroomV4ViewModel,OpeningRecord} from "@/lib/tos-classroom-v4-view-model";
import {CHECKLIST_CONTEXT,CHECKLIST_CENTER} from "@/app/bo/opening-evidence/checklist-local-review";
if(!isTosCameraLocalReview(location.origin,self.origin,location.pathname,location.search,location.hash))throw Error("Local TOS review only");
const camera=createTosCameraReview();
const base:ClassroomV4ViewModel={centerId:CHECKLIST_CENTER,today:"2026-11-30",staffLabel:"Nhân viên mẫu",classes:[{id:CHECKLIST_CONTEXT.occurrenceId,runningClassId:checklistSeed.assignment.classId,eligibleStudentIds:[],name:"Piano · Thứ hai",subject:"piano",path:"Piano Nghệ Thuật",time:"18:00–19:30",room:"Piano Studio",staff:["Nhân viên mẫu"],expected:[]}],data:{students:[],participants:{[CHECKLIST_CONTEXT.occurrenceId]:[]},openings:{},diaries:[],sequence:0},missions:[],diaryReadState:"LOADED",missionReadState:"LOADED",openingReadState:"LOADED",conflictStudentIds:[]};
type LocalState={fixture:ChecklistFixture;photos:Readonly<Record<string,string>>;openedAt:string};
function Preview(){
 const [app,setApp]=useState<TosVNextAppId|"home">("shift"),[detail,setDetail]=useState(false);
 const [state,setState]=useState<LocalState>({fixture:checklistSeed,photos:{},openedAt:""});
 const model=useMemo(()=>{
  const receipt=state.fixture.receipts.find(r=>r.context.occurrenceId===CHECKLIST_CONTEXT.occurrenceId);
  if(!receipt)return base;
  const images=[...receipt.answers.flatMap(answer=>answer.photo?[answer.photo]:[]),...(receipt.setupPhoto?[receipt.setupPhoto]:[])].map(photo=>({id:photo.id,fileName:receipt.requirements.find(item=>item.id===photo.itemId)?.label??"Ảnh setup",preview:state.photos[photo.id]??"",uploadedAt:state.openedAt,uploadedBy:base.staffLabel}));
  const opening:OpeningRecord={openedAt:state.openedAt,openedBy:base.staffLabel,image:images[0]?.preview??"",fileName:images[0]?.fileName??"",version:1,canAppend:false,rounds:[{id:"local-checklist-round",submittedAt:state.openedAt,submittedBy:base.staffLabel,note:"Checklist mẫu",photos:images,status:"PENDING"}]};
  return {...base,data:{...base.data,openings:{[CHECKLIST_CONTEXT.occurrenceId]:opening}}};
 },[state]);
 const go=(next:TosVNextAppId)=>{if(next==="shift"||next==="classroom"){setDetail(false);setApp(next)}};
 if(app==="home")return <TosVNextHome profileLabel="Nhân viên mẫu" centerName="Cần Thơ · Mẫu" authorizedCenters={[{id:CHECKLIST_CENTER,displayName:"Cần Thơ · Mẫu"}]} selectedCenterId={CHECKLIST_CENTER} onCenterChange={()=>{}} nextAssignment={camera.assignments[0]} busy={false} allowed={app=>app==="shift"||app==="classroom"} onOpen={go} onNotify={()=>{}} notice="M1 · Dữ liệu mô phỏng"/>;
 return <TosVNextFrame app={app}>{!detail&&<TosVNextAppHeader app={app} station="Cần Thơ · Mẫu" onHome={()=>{setDetail(false);setApp("home")}}/>}{app==="shift"?<TosVNextShift data={camera} localDate={TOS_CAMERA_REVIEW_DATE} centerId={TOS_CAMERA_REVIEW_CENTER} centerName="Cần Thơ · Mẫu" profileLabel="Nhân viên mẫu" localCameraReview/>:<ClassroomV4Presentation model={model} readOnly onDetailChange={setDetail} localChecklistReview={{fixture:state.fixture,context:CHECKLIST_CONTEXT,onOpened:(fixture,photos)=>setState({fixture,photos,openedAt:new Date().toISOString()})}}/>}</TosVNextFrame>;
}
createRoot(document.getElementById("root")!).render(<Preview/>);
