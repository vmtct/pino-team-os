/** PAP-2439 / PAP-759: local native TOS review, preserves Ca Làm Camera and adds Lớp Học. */
import {useState,useMemo,useRef} from "react";
import {createRoot} from "react-dom/client";
import {TosVNextFrame,TosVNextAppHeader,type TosVNextAppId} from "@/app/components/tos-ds";
import {TosVNextHome} from "@/app/components/tos-vnext/TosVNextHome";
import {TosVNextShift} from "@/app/components/tos-vnext/TosVNextShift";
import ClassroomV4Presentation from "@/app/components/tos-vnext/ClassroomV4Presentation";
import {isTosCombinedLocalReview,resolveLocalTosReviewRoute} from "@/lib/pap1612-tos-camera-review";
import {TOS_VNEXT_DEFAULT_PATH,TOS_VNEXT_HOME_PATH} from "@/lib/tos-vnext-pathnames";
import {tosShiftCanonicalPath} from "@/lib/tos-vnext-canonical-entry";
import {createTosCameraReview,TOS_CAMERA_REVIEW_CENTER,TOS_CAMERA_REVIEW_DATE} from "@/lib/pap1612-tos-camera-fixture";
import {createTosChecklistReviewState,tosChecklistReviewModel,recordTosChecklistBypass,type TosChecklistReviewState} from "@/lib/pap2451-tos-checklist-review-model";

import {CHECKLIST_CONTEXT,CHECKLIST_CENTER} from "@/app/bo/opening-evidence/checklist-local-review";
if(!isTosCombinedLocalReview(location.origin,self.origin,location.pathname,location.search,location.hash))throw Error("Local TOS review only");
const route=resolveLocalTosReviewRoute(location.pathname);
if(!route)throw Error("Unknown local TOS route");
function navigate(path:string){
 if(!resolveLocalTosReviewRoute(path))throw Error("Unknown local TOS route");
 if(location.pathname!==path)window.location.assign(path);
}
const camera=createTosCameraReview();
function Preview(){
 const app=route!.app,[detail,setDetail]=useState(false);
 const [state,setState]=useState<TosChecklistReviewState>(createTosChecklistReviewState);
 const model=useMemo(()=>tosChecklistReviewModel(state),[state]);
 const bypassLedger=useRef<import("@/lib/pap2439-opening-bypass-fixture").BypassLedger>([]);
 const bypassSequence=useRef(0);
 const onBypass=(classId:string,occurrenceId:string)=>{
  const eventId="CHECKLIST-LOCAL-BYPASS-"+(++bypassSequence.current);
  bypassLedger.current=recordTosChecklistBypass(state,bypassLedger.current,classId,occurrenceId,{confirmed:true,eventId,occurredAt:new Date().toISOString()});
 };
 const go=(next:TosVNextAppId)=>{if(next==="shift"||next==="classroom")navigate(TOS_VNEXT_DEFAULT_PATH[next]);};
 if(app==="home")return <TosVNextHome profileLabel="Nhân viên mẫu" centerName="Cần Thơ · Mẫu" authorizedCenters={[{id:CHECKLIST_CENTER,displayName:"Cần Thơ · Mẫu"}]} selectedCenterId={CHECKLIST_CENTER} onCenterChange={()=>{}} nextAssignment={camera.assignments[0]} busy={false} allowed={app=>app==="shift"||app==="classroom"} onOpen={go} onNotify={()=>{}} notice="M1 · Dữ liệu mô phỏng"/>;
 return <TosVNextFrame app={app}>{!detail&&<TosVNextAppHeader app={app} station="Cần Thơ · Mẫu" onHome={()=>navigate(TOS_VNEXT_HOME_PATH)}/>}{app==="shift"?<TosVNextShift data={camera} localDate={TOS_CAMERA_REVIEW_DATE} centerId={TOS_CAMERA_REVIEW_CENTER} centerName="Cần Thơ · Mẫu" profileLabel="Nhân viên mẫu" initialTab={route?.app==="shift"?route.tab:"today"} onTabChange={tab=>{const target=tosShiftCanonicalPath(tab);if(target)navigate(target);}} localCameraReview/>:<ClassroomV4Presentation model={model} readOnly onDetailChange={setDetail} localChecklistReview={{fixture:state.fixture,context:CHECKLIST_CONTEXT,onBypass,onOpened:(fixture,photos)=>setState({fixture,photos,openedAt:new Date().toISOString()})}}/>}</TosVNextFrame>;
}
createRoot(document.getElementById("root")!).render(<Preview/>);
