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
