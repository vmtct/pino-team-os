import {staffMissionRequests,parseStaffMissionPage,parseStaffMissionAssignment,parseStaffMissionCatalog,toStaffAssignmentPresentation} from "./staff-mission-core-contract";
type Page={limit?:number;afterId?:string};
export class StaffMissionReadError extends Error {
 constructor(readonly status:number){super("STAFF_MISSION_READ_UNVERIFIED");}
}
export function createStaffMissionReadClient(fetcher:typeof fetch){
 async function get(prefix:string,path:string,query:URLSearchParams,signal:AbortSignal){
  signal.throwIfAborted();
  const r=await fetcher(prefix+path+"?"+query,{method:"GET",cache:"no-store",credentials:"same-origin",redirect:"error",signal});
  signal.throwIfAborted();
  if(r.status!==200)throw new StaffMissionReadError(r.status);
  const v:unknown=await r.json();signal.throwIfAborted();
  if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==1||!("data" in v))throw new StaffMissionReadError(502);
  return v.data;
 }
 function query(centerId:string,p:Page){return new URLSearchParams({centerId,limit:String(p.limit??50),...(p.afterId===undefined?{}:{afterId:p.afterId})});}
 return {
  async tosCatalog(centerId:string,p:Page,signal:AbortSignal){
   const req=staffMissionRequests.tosCatalog(centerId,p);
   return parseStaffMissionPage(await get("/api/tos-learning/",req.path,query(centerId,p),signal),parseStaffMissionCatalog,p);
  },
  async tosAssignments(centerId:string,p:Page,signal:AbortSignal){
   const req=staffMissionRequests.tosList(centerId,p);
   return parseStaffMissionPage(await get("/api/tos-learning/",req.path,query(centerId,p),signal),parseStaffMissionAssignment,p);
  },
  async boAssignments(centerId:string,p:Page,signal:AbortSignal){
   const req=staffMissionRequests.boList(centerId,p);
   const page=parseStaffMissionPage(await get("/api/bo/",req.path,query(centerId,p),signal),parseStaffMissionAssignment,p);
   return {...page,items:page.items.map(assignment=>({assignment,presentation:toStaffAssignmentPresentation(assignment)}))};
  },
  async boDetail(centerId:string,assignmentId:string,signal:AbortSignal){
   const req=staffMissionRequests.boDetail(centerId,assignmentId);
   const page=parseStaffMissionPage(await get("/api/bo/",req.path,new URLSearchParams({centerId}),signal),parseStaffMissionAssignment,{},assignmentId);
   const assignment=page.items[0]!;
   return {assignment,presentation:toStaffAssignmentPresentation(assignment)};
  }
 };
}
