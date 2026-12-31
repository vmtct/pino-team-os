import type {StaffDutyBoard} from "./workforce-api";
import type {ShiftLeadEntryProof,ShiftLeadWorkspaceAccess} from "./tos-shift-lead-entry";
import {ownShiftLeadDutySummary} from "./tos-vnext-shift-lead";
export type WorkspaceSection="overview"|"staff"|"classes"|"reception"|"customers"|"requests"|"checks"|"incidents"|"quote"|"handover";
export type WorkspaceSectionStatus={state:"available";source:string}|{state:"unavailable";reason:string};
export type ActiveShiftLeadWorkspaceRuntimeModel={
 kind:"active";
 scope:ShiftLeadEntryProof;sections:Record<WorkspaceSection,WorkspaceSectionStatus>;
 ownDuties:StaffDutyBoard["duties"];summary:ReturnType<typeof ownShiftLeadDutySummary>;
 handoff:{ready:boolean;recorded:boolean;blockers:StaffDutyBoard["gate"]["blockers"];unavailableSources:string[]};
};
export type StandbyShiftLeadWorkspaceRuntimeModel={
 kind:"standby";scope:ShiftLeadWorkspaceAccess;sections:Record<WorkspaceSection,Extract<WorkspaceSectionStatus,{state:"unavailable"}>>;
 ownDuties:[];summary:null;handoff:null;
};
export type ShiftLeadWorkspaceRuntimeModel=ActiveShiftLeadWorkspaceRuntimeModel|StandbyShiftLeadWorkspaceRuntimeModel;
/** Authorized but no verified operational session: no fake metrics or enabled commands. */
export function projectStandbyShiftLeadWorkspace(scope:ShiftLeadWorkspaceAccess):StandbyShiftLeadWorkspaceRuntimeModel{
 const state:Extract<WorkspaceSectionStatus,{state:"unavailable"}>={state:"unavailable",reason:"Chưa xác minh được ca Trưởng ca hợp lệ tại Center này."};
 return {kind:"standby",scope,sections:{overview:state,staff:state,classes:state,reception:state,customers:state,requests:state,checks:state,incidents:state,quote:state,handover:state},ownDuties:[],summary:null,handoff:null};
}
const missing=(reason:string):WorkspaceSectionStatus=>({state:"unavailable",reason});
const available=(source:string):WorkspaceSectionStatus=>({state:"available",source});
/** Typed projection of existing, authorized self-duty read only. Do not infer station-wide ACL.
 * Unknown sources stay unknown; no synthetic row, count or command enters live data. */
export function projectShiftLeadWorkspace(scope:ShiftLeadEntryProof,board:StaffDutyBoard):ActiveShiftLeadWorkspaceRuntimeModel|null{
 if(board.staffMemberId!==scope.staffMemberId||board.centerId!==scope.centerId||board.workDate!==scope.workDate||
  board.timekeepingSession?.id!==scope.sessionId||board.timekeepingSession.status!=="OPEN"||board.timekeepingSession.workDate!==scope.workDate)return null;
 const summary=ownShiftLeadDutySummary(board);
 return {
  kind:"active",scope,
  sections:{overview:available("Core own duty / current shift"),staff:missing("Chưa có quyền đọc nhân sự toàn ca"),
   classes:missing("Chưa có danh sách lớp toàn ca được cấp quyền cho Trưởng Ca"),
   reception:missing("Chưa có danh sách tiếp tân toàn ca được cấp quyền"),
   customers:missing("Chưa có quyền tìm PH/KH theo ca"),
   requests:missing("Chưa có hợp đồng yêu cầu và phân công theo ca"),
   checks:available("Core own duty only; not station-wide"),incidents:missing("Chưa có hợp đồng sự cố theo ca"),
   quote:missing("Chưa có quyền và kho báo giá đã tích hợp"),handover:available("Core leader handoff, own obligations")},
  ownDuties:board.duties,summary,
  handoff:{ready:scope.handoffReady&&summary.checkoutAllowed,recorded:scope.handoffRecorded,blockers:board.gate.blockers,unavailableSources:summary.unavailableSources}
 };
}
export async function readShiftLeadWorkspace(scope:ShiftLeadEntryProof,read:(centerId:string,workDate:string)=>Promise<StaffDutyBoard>):Promise<ActiveShiftLeadWorkspaceRuntimeModel|null>{
 try{return projectShiftLeadWorkspace(scope,await read(scope.centerId,scope.workDate))}catch{return null}
}