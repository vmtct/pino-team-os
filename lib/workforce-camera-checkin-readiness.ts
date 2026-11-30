import {workforceApi,type Assignment} from "./workforce-api";
import {briefingCheckInReady} from "./wfm-duty-briefing-ui";
type ReadApi=Pick<typeof workforceApi,"context"|"currentTimekeeping"|"checkInExceptionStatus"|"dutyBoard"|"schedule">;
export type CameraCheckinScope={centerId:string;workDate:string;assignmentId:string};
/** Scoped runtime only: never infer which of multiple active assignments is intended. */
export function uniqueCameraAssignment(rows:Assignment[],centerId:string,workDate:string):Assignment|null{
 const active=rows.filter(row=>row.centerId===centerId&&row.workDate===workDate&&row.status==="ACTIVE");
 return active.length===1&&typeof active[0].id==="string"&&active[0].id.length>0?active[0]:null;
}
export async function verifyCameraCheckinReadiness(scope:CameraCheckinScope,api:ReadApi=workforceApi):Promise<void>{
 const context=(await api.context()).data;
 if(!context.staffMemberId||context.founderMode||!context.centers.some(center=>center.id===scope.centerId))throw Error("Staff scope unavailable");
 const [current,eligibility,board,schedule]=await Promise.all([
  api.currentTimekeeping(scope.centerId),api.checkInExceptionStatus(scope.centerId),
  api.dutyBoard({centerId:scope.centerId,workDate:scope.workDate,action:"CHECK_IN"}),
  api.schedule({centerId:scope.centerId,startDate:scope.workDate,endDate:scope.workDate})
 ]);
 if(current.data)throw Error("Timekeeping session already open");
 const eligible=eligibility.data;
 if(eligible.kind!=="ELIGIBLE_ASSIGNMENT"||eligible.assignment.id!==scope.assignmentId||eligible.assignment.centerId!==scope.centerId||eligible.assignment.workDate!==scope.workDate||eligible.assignment.status!=="ACTIVE")throw Error("Assignment no longer eligible");
 const selected=uniqueCameraAssignment(schedule.data,scope.centerId,scope.workDate);
 if(!selected||selected.id!==scope.assignmentId)throw Error("Assignment scope ambiguous or changed");
 const duty=board.data;
 if(duty.staffMemberId!==context.staffMemberId||duty.centerId!==scope.centerId||duty.workDate!==scope.workDate||duty.gate.action!=="CHECK_IN"||!duty.gate.allowed||!briefingCheckInReady({boardLoaded:true,briefing:duty.briefing,acknowledgement:duty.acknowledgement}))throw Error("Duty check-in gate unavailable");
}
