import {adapterError,type SurfaceSession} from "./workspace-adapters/session";

const REQUIRED = ["team.bo.access","payroll.period.view","payroll.settlement.view"] as const;
const HOST = "https://bo.staging.pinohouse.art";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function asRecord(value:unknown):Record<string,unknown>|null {
 return value!==null && typeof value==="object" && !Array.isArray(value) ? value as Record<string,unknown> : null;
}

/** Private M1B proof primitive. Does not admit routes or grant access.
 * The caller must independently establish the server-authorized actor and exact route.
 * No response rows or real payroll values are retained or returned.
 */
export async function verifyPayrollPiiStageRead(input:{
 session:SurfaceSession;
 actorId:string;
 centerId:string;
 isCurrentRoute:()=>boolean;
 signal:AbortSignal;
}):Promise<boolean>{
 const {session,actorId,centerId,isCurrentRoute,signal}=input;
 const fence=()=>{
  signal.throwIfAborted();
  if(!actorId.trim()||!UUID.test(centerId)||session.origin!==HOST||
   session.scope.surface!=="BO"||!("centerId" in session.scope)||session.scope.centerId!==centerId||
   !isCurrentRoute())throw adapterError(403);
 };
 const checkActor=async()=>{
  fence();
  const actor=await session.refresh(signal);
  fence();
  if(actor.userId!==actorId||!REQUIRED.every(permission=>session.context.authorize(permission)))throw adapterError(403);
 };
 await checkActor();
 const path="/api/bo/workforce/payroll/periods?"+new URLSearchParams({centerId,limit:"1",offset:"0"});
 const response=await session.transport(path,{method:"GET",signal});
 fence();
 if(!response.ok)throw adapterError(response.status);
 const body=asRecord(await response.json());
 fence();
 const page=asRecord(body?.data);
 if(!page||!Array.isArray(page.data)||typeof page.total!=="number"||!Number.isSafeInteger(page.total)||page.total<0||
  page.data.length!==Math.min(1,page.total)||
  (page.centerId!==undefined&&page.centerId!==centerId)||
  page.data.some(row=>asRecord(row)?.centerId!==centerId))throw adapterError(403);
 // Legacy period-list replies may omit the outer Center. The successful scoped
 // GET, per-row check and fresh Core actor/Center grants are all mandatory.
 await checkActor();
 return session.context.authorize("staff.record.private.view");
}

/** One mount owns one proof epoch. A revoked proof cannot authorize another
 * in-flight result or leave cached synthetic descendants mounted. A missing
 * private-rate grant at admission is valid ordinary payroll read authority. */
export function createPayrollPiiStageFence(verify:()=>Promise<boolean>,onRevoke:()=>void):()=>Promise<boolean>{
 let revoked=false,privateSeen=false;
 return async()=>{
  if(revoked)throw adapterError(403);
  try{
   const allowed=await verify();
   if(revoked||privateSeen&&!allowed)throw adapterError(403);
   if(allowed)privateSeen=true;
   return allowed;
  }catch(error){
   if(!revoked){revoked=true;onRevoke();}
   throw error;
  }
 };
}
