import {staffMissionRequests,parseStaffMissionRegistration,parseStaffMissionAssignment,parseStaffMissionPage,parseStaffMissionEvent,type StaffMissionAssignment} from "./staff-mission-core-contract";
type Shared={centerId:string;idempotencyKey:string};
type Transition=Shared&{assignmentId:string;expectedVersion:number};
export type StaffMissionCommand=
 | (Shared&{action:"REGISTER";missionId:string})
 | (Transition&{action:"CANCEL"|"COMPLETE"})
 | (Transition&{action:"REOPEN";reason:string});
type Receipt=ReturnType<typeof parseStaffMissionRegistration>|ReturnType<typeof parseStaffMissionEvent>;
export type StaffMissionOutcome=
 | {state:"verified";receipt:Receipt;assignment:StaffMissionAssignment}
 | {state:"receipt_only";receipt:Receipt}
 | {state:"invalid"|"denied"|"conflict"|"unverified"|"busy"};
const base="learning/staff-mission-assignments";
const envelope=(v:unknown):unknown=>{
 if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==1||!("data" in v))throw new Error("STAFF_MISSION_RESPONSE_UNVERIFIED");
 return v.data;
};
/** Private headless client. A verified receipt is not an optimistic state update.
 * Caller retains the exact command/key if an explicit retry is necessary. */
export function createStaffMissionCommandCandidate(fetcher:typeof fetch){
 let inFlight=false;
 return async function execute(input:StaffMissionCommand,signal:AbortSignal=new AbortController().signal):Promise<StaffMissionOutcome>{
  if(inFlight)return {state:"busy"};
  let command,parse:(v:unknown)=>Receipt;
  const surface=input.action==="REGISTER"||input.action==="CANCEL"?"TOS":"BO";
  const prefix=surface==="TOS"?"/api/tos-learning/":"/api/bo/";
  try{
   switch(input.action){
    case "REGISTER":command=staffMissionRequests.tosRegister(input.centerId,input.missionId,input.idempotencyKey);parse=v=>parseStaffMissionRegistration(v,input);break;
    case "CANCEL":command=staffMissionRequests.tosCancel(input.centerId,input.assignmentId,input.expectedVersion,input.idempotencyKey);parse=v=>parseStaffMissionEvent(v,input);break;
    case "COMPLETE":command=staffMissionRequests.boComplete(input.centerId,input.assignmentId,input.expectedVersion,input.idempotencyKey);parse=v=>parseStaffMissionEvent(v,input);break;
    case "REOPEN":command=staffMissionRequests.boReopen(input.centerId,input.assignmentId,input.expectedVersion,input.reason,input.idempotencyKey);parse=v=>parseStaffMissionEvent(v,input);break;
    default:return {state:"invalid"};
   }
   signal.throwIfAborted();
  }catch{return {state:"invalid"};}
  inFlight=true;
  const options={cache:"no-store" as const,credentials:"same-origin" as const,redirect:"error" as const,signal};
  try{
   const response=await fetcher(prefix+command.path,{...options,method:"POST",headers:{"content-type":"application/json","idempotency-key":input.idempotencyKey},body:JSON.stringify({...command.body as Record<string,unknown>,centerId:input.centerId})});
   if([401,403,404].includes(response.status))return {state:"denied"};
   if(response.status===409)return {state:"conflict"};
   if(response.status===400)return {state:"invalid"};
   if(response.status!==200)return {state:"unverified"};
   const receipt=parse(envelope(await response.json()));
   try{
    signal.throwIfAborted();
    const target="assignmentId" in receipt?receipt.assignmentId:receipt.id;
    let row:StaffMissionAssignment|undefined;
    if(surface==="BO"){
     const req=staffMissionRequests.boDetail(input.centerId,target);
     const read=await fetcher(prefix+req.path+"?"+new URLSearchParams({centerId:input.centerId}),{...options,method:"GET"});
     if(read.status!==200)throw new Error("READ_UNVERIFIED");
     row=parseStaffMissionPage(envelope(await read.json()),parseStaffMissionAssignment,{},target).items[0];
    }else{
     let afterId:string|undefined;
     for(let i=0;i<100;i++){
      signal.throwIfAborted();
      const p={limit:100,...(afterId===undefined?{}:{afterId})};
      const req=staffMissionRequests.tosList(input.centerId,p);
      const qs=new URLSearchParams({centerId:input.centerId,limit:"100",...(afterId===undefined?{}:{afterId})});
      const read=await fetcher(prefix+req.path+"?"+qs,{...options,method:"GET"});
      if(read.status!==200)throw new Error("READ_UNVERIFIED");
      const page=parseStaffMissionPage(envelope(await read.json()),parseStaffMissionAssignment,p);
      row=page.items.find(x=>x.id===target);
      if(row||page.nextCursor===null||page.nextCursor>=target)break;
      afterId=page.nextCursor;
     }
    }
    signal.throwIfAborted();
    if(!row||row.id!==target)return {state:"receipt_only",receipt};
    const matches="assignmentId" in receipt
      ?row.status===receipt.statusAfter&&row.version===receipt.version&&row.updatedAt===receipt.occurredAt
      :row.status==="ASSIGNED"&&row.version===1&&row.cancelWindowOpen&&row.missionId===receipt.missionId&&row.staffMemberId===receipt.staffMemberId&&row.plsValueSnapshot===receipt.plsValueSnapshot&&row.assignedAt===receipt.assignedAt&&row.missionCode===receipt.missionCode&&row.missionName===receipt.missionName;
    return matches?{state:"verified",receipt,assignment:row}:{state:"receipt_only",receipt};
   }catch{return {state:"receipt_only",receipt};}
  }catch{return {state:"unverified"};}finally{inFlight=false;}
 };
}
