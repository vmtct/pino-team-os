import {workforceApi as api} from "./workforce-api";
import type {ShiftLeadEntryProof} from "./tos-shift-lead-entry";
import {projectShiftLeadWorkspace} from "./tos-shift-lead-workspace-model";
import {tosClassroomV18bApi} from "./tos-classroom-v18b-api";
import {readReceptionDay} from "./tos-reception-day-api";

export async function verifyDuty(s:ShiftLeadEntryProof){
 const {centerId,sessionId,workDate}=s;
 const [{data:a},{data:t},{data:h}]=await Promise.all([api.context(),api.currentTimekeeping(centerId),api.leaderHandoff({centerId,sessionId,workDate})]);
 if(a.founderMode!==false||a.userId!==s.userId||a.staffMemberId!==s.staffMemberId||!a.centers.some(c=>c.id===centerId)||
 !t||!("staffMemberId" in t)||t.staffMemberId!==s.staffMemberId||t.id!==sessionId||t.assignmentId!==s.assignmentId||t.centerId!==centerId||t.workDate!==workDate||t.status!=="OPEN"||
 !h.eligible||(h.receipt&&h.receipt.sessionId!==sessionId))throw Error("SCOPE");
 return h;
}
export async function loadLive(s:ShiftLeadEntryProof){
 const {centerId,workDate}=s;
 await verifyDuty(s);
 const [classes,reception,schedule,{data:board}]=await Promise.all([
  tosClassroomV18bApi.today(centerId,workDate).catch(()=>null),
  readReceptionDay(centerId,workDate).catch(()=>null),
  api.schedule({centerId,startDate:workDate,endDate:workDate}).catch(()=>null),
  api.dutyBoard({centerId,workDate})]);
 const handoff=await verifyDuty(s);
 const model=projectShiftLeadWorkspace({...s,handoffReady:handoff.ready,handoffRecorded:!!handoff.receipt},board);
 if(!model)throw Error("SCOPE");
 const assignment=schedule?.data.find(a=>a.id===s.assignmentId&&a.centerId===centerId&&a.workDate===workDate&&a.status==="ACTIVE");
 const briefing=board.briefing;
 if(briefing&&(briefing.staffMemberId!==s.staffMemberId||briefing.centerId!==centerId||briefing.workDate!==workDate))throw Error("SCOPE");
 const ack=board.acknowledgement;
 const acknowledged=!!(briefing&&ack&&ack.staffMemberId===s.staffMemberId&&ack.centerId===centerId&&ack.workDate===workDate&&ack.briefingRef===briefing.briefingRef&&ack.briefingRevision===briefing.revision);
 return {model,briefing,acknowledged,handoff,assignment,reception,classes:classes?.centerId===centerId&&classes.localDate===workDate?classes:null};
}
export type Live=Awaited<ReturnType<typeof loadLive>>;
export async function submitDuty(live:Live,action:"ack"|"handoff",note:string){
 const s=live.model.scope,{centerId,workDate,sessionId}=s;
 const fresh=await verifyDuty(s);
 if(action==="ack"){
  const b=live.briefing;
  if(!b||live.acknowledged)throw Error("STALE");
  await api.acknowledgeDutyBriefing({centerId,workDate,briefingRef:b.briefingRef,briefingRevision:b.revision});
 }else{
  if(!fresh.ready||fresh.receipt||note.trim().length<3||note.length>500)throw Error("STALE");
  await api.leaderHandoff({centerId,workDate,sessionId},note.trim());
 }
}
