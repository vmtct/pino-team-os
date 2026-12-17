/** PAP-2906: isolated fixture only; no live business requests. */
import {createRoot} from "react-dom/client";
import {TosVNextFrame,TosVNextAppHeader} from "@/app/components/tos-ds";
import {TosCameraReviewContent} from "@/app/components/tos-vnext/TosVNextShift";
import {createTosCameraReview,TOS_CAMERA_REVIEW_DATE} from "@/lib/pap1612-tos-camera-fixture";
import {TimekeepingReviewContent} from "@/app/bo/workforce/timekeeping/TimekeepingView";
import {createTimekeepingCameraReview} from "@/app/bo/workforce/timekeeping/timekeeping-camera-local-review";
import {BoApplicationShell} from "@/app/bo/shell/BoApplicationShell";
import {BoRuntimeBoundary} from "@/app/bo/components/registration/BoRuntimeBoundary";
import {TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import "../../public/bo-authority-source/bo-scoped.css";
import "../../app/bo/design-system/foundation.css";
import "../../app/components/workspace-renderer/tdd-detail-layout.css";
import "../../app/components/workspace-renderer/tdd-table-geometry.css";
import "../../app/components/workspace-renderer/tdd-freeze.css";
const root=createRoot(document.getElementById("root")!);
const centerId="11111111-1111-4111-8111-111111111111", centerName="Cần Thơ · Mẫu";
const scenario=new URLSearchParams(location.search).get("scenario");
if(location.origin!=="http://127.0.0.1")throw Error("Isolated local fixture only");
if(location.pathname==="/tos/shift/today"){
 const seed=createTosCameraReview(), assignments=scenario==="scheduled"?seed.assignments.map(a=>({...a,centerId})):scenario==="cancelled"?seed.assignments.map(a=>({...a,centerId,status:"CANCELLED"})):[];
 root.render(<TosVNextFrame app="shift"><TosVNextAppHeader app="shift" station={centerName} onHome={()=>{}}/><TosCameraReviewContent data={{...seed,assignments,warnings:scenario==="error"?{timekeeping:"Không tải được dữ liệu chấm công"}:{}}} localDate={TOS_CAMERA_REVIEW_DATE} centerId={centerId} centerName={centerName} profileLabel="Nhân viên mẫu"/></TosVNextFrame>);
}else if(location.pathname==="/bo/workforce/timekeeping"){
 const base=createTimekeepingCameraReview(), open=scenario==="open", record={...base.session.recorded,checkOutAt:open?null:base.session.recorded.checkOutAt,durationSeconds:open?null:10800};
 const review={...base,evidence:{...base.evidence,assignment:"Ngoài lịch",checkOutAt:open?null:base.evidence.checkOutAt,checkoutEvidence:open?undefined:base.evidence.checkoutEvidence},center:{id:centerId,displayName:centerName,timeZone:"Asia/Ho_Chi_Minh"},session:{...base.session,...record,centerId,assignmentId:null,assignment:null,status:open?"OPEN" as const:"CLOSED" as const,recorded:record,effective:record,unscheduled:{reason:"Hỗ trợ lớp ngoài lịch",payableStatus:"PENDING_REVIEW" as const}}};
 const user={displayName:"Manager mẫu",email:"manager-fixture@example.invalid"};
 root.render(<TddPreferencePolicy.Provider value="ephemeral"><BoRuntimeBoundary currentUser={user} staging><BoApplicationShell currentUser={user} staging><TimekeepingReviewContent review={review}/></BoApplicationShell></BoRuntimeBoundary></TddPreferencePolicy.Provider>);
}else throw Error("Unsupported local path");
