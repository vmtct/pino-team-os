import type { Assignment } from "./workforce-api";
import { ownReceptionAssignments } from "./tos-vnext-reception";
import { welcomeScopeKey, type WelcomeScope } from "./reception-welcome-scope";

type Match = {kind:"new"} | {kind:"ambiguous"} | {kind:"found";masked:string;token:string};

export function receptionLookup(scope:WelcomeScope, assignments:readonly Assignment[],
  currentKey:()=>string|null, send:typeof fetch=fetch) {
  return async (phone:string, consent:true):Promise<Match> => {
    const unavailable = () => new Error("Không thể tra cứu. Vui lòng kiểm tra lại ca trực.");
    const valid = () => {
      const key=welcomeScopeKey(scope,scope.actorId,scope.centerId,scope.workDate,assignments,Date.now());
      return key !== null && key === currentKey();
    };
    const shift=ownReceptionAssignments(assignments,scope.centerId,scope.workDate).find(a=>a.id===scope.assignmentId);
    if (!valid() || !shift?.shiftTemplateId || consent!==true || !/^0[35789][0-9]{8}$/.test(phone)) throw unavailable();
    const response=await send("/api/workforce/reception/intake/lookup",{
      method:"POST",cache:"no-store",credentials:"same-origin",redirect:"error",
      headers:{"content-type":"application/json"},
      body:JSON.stringify({centerId:scope.centerId,workDate:scope.workDate,
        assignmentId:scope.assignmentId,shiftTemplateId:shift.shiftTemplateId,phone,consent}),
    });
    if (!response.ok) throw unavailable();
    const {data}=await response.json() as {data?:Match};
    if (!valid()) throw unavailable();
    if (data?.kind==="new" || data?.kind==="ambiguous") return {kind:data.kind};
    if (data?.kind==="found" && data.masked==="••••••"+phone.slice(-4) &&
        typeof data.token==="string" && /^[0-9]{1,16}\.[a-f0-9]{64}$/.test(data.token)) {
      return {kind:"found",masked:data.masked,token:data.token};
    }
    throw unavailable();
  };
}

export function currentWelcomeScope(actorId:string|undefined,centerId:string,workDate:string,
  assignments:readonly Assignment[],now:number):WelcomeScope|null {
  if(!actorId) return null;
  const candidates:WelcomeScope[]=[];
  for(const row of ownReceptionAssignments(assignments,centerId,workDate)){
    const work=row.effectiveWork;
    if(!row.shiftTemplateId || !work || work.assignmentId!==row.id || work.reconciliationRequired) continue;
    for(const window of work.windows){
      const minute=(value:string)=>value.startsWith(workDate+"T") && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
        ? Date.parse(value+":00+07:00") : NaN;
      const startsAt=minute(window.startsLocal),expiresAt=minute(window.endsLocal);
      if(startsAt<=now && now<expiresAt) candidates.push({actorId,centerId,workDate,assignmentId:row.id,startsAt,expiresAt});
    }
  }
  return candidates.length===1 ? candidates[0]??null : null;
}

type Inquiry={phone:string;name?:string;token?:string;interest:string;consent:true;requestId:string};

export function receptionSubmit(scope:WelcomeScope,assignments:readonly Assignment[],
  currentKey:()=>string|null,send:typeof fetch=fetch){
  return async (input:Inquiry):Promise<void>=>{
    const valid=()=>{
      const key=welcomeScopeKey(scope,scope.actorId,scope.centerId,scope.workDate,assignments,Date.now());
      return key!==null && key===currentKey();
    };
    const row=ownReceptionAssignments(assignments,scope.centerId,scope.workDate).find(a=>a.id===scope.assignmentId);
    if(!valid() || !row?.shiftTemplateId || input.consent!==true) throw new Error("Ca tiếp tân không còn hiệu lực.");
    const {phone,name,token,interest,consent,requestId}=input;
    const response=await send("/api/workforce/reception/intake/submit",{
      method:"POST",cache:"no-store",credentials:"same-origin",redirect:"error",
      headers:{"content-type":"application/json","idempotency-key":requestId},
      body:JSON.stringify({centerId:scope.centerId,workDate:scope.workDate,assignmentId:scope.assignmentId,
        shiftTemplateId:row.shiftTemplateId,phone,name,token,interest,consent,requestId}),
    });
    const result=response.ok ? await response.json() as {data?:{received?:boolean}} : null;
    if(!valid() || result?.data?.received!==true) throw new Error("Chưa xác nhận ghi nhận.");
  };
}
