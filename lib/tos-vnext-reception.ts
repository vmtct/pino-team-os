import type {Assignment} from "./workforce-api";
/** PAP-942 pure selector. A reception shift is only the authenticated own schedule. */
export function ownReceptionAssignments(assignments:readonly Assignment[],centerId:string,workDate:string){
 if(!centerId||!/^\d{4}-\d{2}-\d{2}$/.test(workDate))return [];
 const date=new Date(workDate+"T12:00:00Z");
 if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==workDate)return [];
 return assignments.filter(a=>a.centerId===centerId&&a.workDate===workDate&&
  a.status==="ACTIVE"&&a.roleAssignments?.some(r=>r.roleType==="FRONT_DESK"&&
   r.targetType==="CENTER"&&r.targetId===centerId));
}
export const RECEPTION_VNEXT_WRITE_ADMITTED=false;
/** Never turn a visit read into a pickup authorization signal. */
export function pickupRequiresCoreVerification(){
 return !RECEPTION_VNEXT_WRITE_ADMITTED;
}

/** Suggest a slot at day load only. READY admission remains server-side. */
export function receptionSlots(rows:readonly Assignment[],timeZone?:string,loadedAt?:Date){
 const local=timeZone&&loadedAt?new Intl.DateTimeFormat("sv-SE",{
  timeZone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23",
 }).format(loadedAt).replace(" ","T"):"";
 const slots=rows.map(a=>{
  const start=(a.effectiveStartLocal||a.shift?.startLocalTime||"").split("T").pop()?.slice(0,5)??"";
  const end=(a.effectiveEndLocal||a.shift?.endLocalTime||"").split("T").pop()?.slice(0,5)??"";
  const active=Boolean(start&&end&&!a.effectiveWork?.reconciliationRequired&&
   local>=a.workDate+"T"+start&&local<a.workDate+"T"+end);
  return {centerId:a.centerId,workDate:a.workDate,shiftTemplateId:a.shiftTemplateId,active,
   label:(a.shift?.displayLabel??"Ca tiếp tân")+" · "+(start||"Chưa có giờ")+" — "+(end||"Chưa có giờ")};
 });
 return Array.from(new Map(slots.map(s=>[s.shiftTemplateId,s])).values())
  .sort((a,b)=>Number(b.active)-Number(a.active));
}
