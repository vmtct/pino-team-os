import {workforceApi, WorkforceApiError} from "./workforce-api";
import {verifyDuty,type Live} from "./shift-lead-live";

type Check={itemId:string;label:string;kind:"FACT"|"ATTESTATION";status:"SATISFIED"|"PENDING"|"UNAVAILABLE";total?:number;satisfied?:number};
type Scope={centerId:string;workDate:string;shiftTemplateId:string};
export type StationReview={scope:Scope;status:"PENDING_OPEN"|"OPEN"|"CLOSED";stateVersion:number;phase:"OPEN"|"CLOSE"|null;checks:Check[];configId?:string;configVersion?:number;blocked?:string};
function slot(live:Live){
 const {centerId,workDate,assignmentId,sessionId}=live.model.scope;
 return {centerId,workDate,assignmentId,sessionId};
}
function sameScope(live:Live,s:Scope){
 const a=live.assignment;
 return !!a && !!a.shiftTemplateId && a.shiftTemplateId===s?.shiftTemplateId &&
   a.centerId===s.centerId && a.workDate===s.workDate && a.id===live.model.scope.assignmentId &&
   s.centerId===live.model.scope.centerId && s.workDate===live.model.scope.workDate;
}
export async function reviewStation(live:Live){
 const {data}=await workforceApi.stationReview(slot(live));
 const r=data as StationReview;
 if(!r||!sameScope(live,r.scope)||!Array.isArray(r.checks)||
   !((r.status==="PENDING_OPEN" && r.phase==="OPEN" && r.stateVersion===0)||
     (r.status==="OPEN" && r.phase==="CLOSE" && r.stateVersion===1)||
     (r.status==="CLOSED" && r.phase===null && r.stateVersion===2)))throw Error("SCOPE");
 if(r.phase&&!r.blocked && (!r.checks.length||r.configId!==r.scope.shiftTemplateId||
    !Number.isSafeInteger(r.configVersion)||!(Number(r.configVersion)>0)||
    r.checks.some(c=>!c?.itemId||!c.label||!["FACT","ATTESTATION"].includes(c.kind)||
      !["SATISFIED","PENDING","UNAVAILABLE"].includes(c.status))||
    new Set(r.checks.map(c=>c.itemId)).size!==r.checks.length))throw Error("SCOPE");
 return r;
}
export async function confirmStation(live:Live,r:StationReview,answers:string[],key:string){
 if(!sameScope(live,r.scope)||!r.phase||r.blocked||!r.configId||!r.configVersion||!r.checks.length)throw Error("SCOPE");
 const manual=r.checks.filter(c=>c.kind==="ATTESTATION").map(c=>c.itemId);
 if(r.checks.some(c=>c.kind==="FACT"&&c.status!=="SATISFIED")||manual.length!==answers.length||
  !manual.every(id=>answers.includes(id)))throw Error("PENDING");
 const h=await verifyDuty(live.model.scope);
 if(h.receipt)throw Error("HANDOFF");
 const {data}=await workforceApi.stationConfirm({...slot(live),phase:r.phase,expectedStateVersion:r.stateVersion,
  expectedConfigId:r.configId,expectedConfigVersion:r.configVersion,checkedItemIds:manual},key);
 const receipt=data as {scope:Scope;phase:string;stateVersion:number;configId:string;configVersion:number;id:string};
 if(!receipt?.id||!sameScope(live,receipt.scope)||receipt.phase!==r.phase||receipt.stateVersion!==r.stateVersion+1||
   receipt.configId!==r.configId||receipt.configVersion!==r.configVersion)throw Error("READBACK");
 const updated=await reviewStation(live);
 if(updated.stateVersion!==receipt.stateVersion)throw Error("READBACK");
 return updated;
}
export function stationMessage(error:unknown){
 if(error instanceof WorkforceApiError){
  if(error.status===403)return "Bạn chưa có quyền hoặc không còn phụ trách ca này.";
  if(error.status===404)return "Chức năng mở và đóng ca chưa được bật tại cơ sở.";
  if(error.status===409)return "Thông tin ca đã thay đổi hoặc còn mục chưa đạt. Hãy tải lại.";
 }
 if(error instanceof Error){
  if(error.message==="PENDING")return "Còn mục chưa đạt. Kiểm tra danh sách bên dưới.";
  if(error.message==="HANDOFF")return "Ca cá nhân đã bàn giao.";
  if(error.message==="SCOPE")return "Không xác minh được ca đang phụ trách. Hãy tải lại.";
 }
 return "Chưa xác minh được trạng thái ca. Hãy tải lại trước khi tiếp tục.";
}
