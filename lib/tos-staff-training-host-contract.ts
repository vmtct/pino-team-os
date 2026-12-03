// PAP-946: exact namespace contract for future shared host integration.
// Syntax alone cannot authorize a Staff operation.
const root="/api/tos-learning/learning/";
const uuid="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const assignments=new RegExp("^"+root+"staff-mission-assignments(?:/("+uuid+")(/cancel)?)?$");
const namespace=/^\/api\/tos-learning\/learning\/staff-mission-(?:catalog|assignments)(?:\/|$)/i;
// Generic facade must never forward these reserved routes, including decoded
// aliases. Only the dedicated, actor-pinned route may dispatch them.
export function reservedStaffTrainingGenericPath(path:string):boolean{
 let value=path;
 for(let i=0;i<3;i++){
  if(/^\/?learning\/+staff-mission-/i.test(value))return true;
  try{const decoded=decodeURIComponent(value);if(decoded===value)break;value=decoded;}catch{break;}
 }
 return false;
}
/** PAP-2425: same Staff Mission perimeter hook used by Worker, middleware and
 * authenticated BO adapter. Server runtime flag and direct actor/Core ACL still
 * deny execution until separately admitted. No generic BO path or verb. */
const boRoot="/api/bo/learning/staff-mission-assignments";
const boDetail=new RegExp("^"+boRoot+"/("+uuid+")(?:/(complete|reopen))?$");
const boNamespace=/^\/api\/bo\/learning\/+staff-mission-(?:assignments|catalog)(?:\/|$)/i;
function boStaffMissionHostDecision(hostname:string,pathname:string,method:string):"next"|"not_found"|null{
 let candidate=pathname,owned=false;
 for(let i=0;i<4;i++){
  if(boNamespace.test(candidate)){owned=true;break;}
  try{const decoded=decodeURIComponent(candidate);if(decoded===candidate)break;candidate=decoded;}catch{break;}
 }
 if(!owned)return null;
 if(hostname!=="bo.staging.pinohouse.art")return "not_found";
 if(pathname===boRoot)return method==="GET"?"next":"not_found";
 const m=boDetail.exec(pathname);
 return m&&method===(m[2]?"POST":"GET")?"next":"not_found";
}
export function staffTrainingHostDecision(hostname:string,pathname:string,method:string):"next"|"not_found"|null{
 const bo=boStaffMissionHostDecision(hostname,pathname,method);if(bo)return bo;
 if(!namespace.test(pathname))return null;
 if(hostname!=="tos.staging.pinohouse.art")return "not_found";
 if(pathname===root+"staff-mission-catalog")return method==="GET"?"next":"not_found";
 const m=assignments.exec(pathname);
 if(!m)return "not_found";
 return (!m[1]&&(method==="GET"||method==="POST")||!!m[1]&&method===(m[2]?"POST":"GET"))?"next":"not_found";
}
export function staffTrainingPagePath(pathname:string):boolean{
 return pathname==="/tos/training/progress"||pathname==="/tos/training/certificates";
}
