import { decodeStaffBankProfile, decodeStaffBankReceipt, parseStaffBankCorrection, STAFF_BANK_FIELDS,
  type StaffBankAvailable,type StaffBankField,type StaffBankSelection,type StaffBankSnapshot } from "./staff-current-bank-contract";
import { isStaffProfileId } from "./staff-current-profile-path";
import { adapterError,type SurfaceSession } from "./workspace-adapters/session";
type Context = {session:SurfaceSession;actorId:string;selection:StaffBankSelection;signal:AbortSignal;isCurrentSelection:(selection:StaffBankSelection)=>boolean};
function fence(input:Context){
  const {session,actorId,selection,signal,isCurrentSelection}=input;
  signal.throwIfAborted();
  if(!isStaffProfileId(actorId)||!isStaffProfileId(selection.staffMemberId)||!isStaffProfileId(selection.selectedCenterId)||
     session.origin!=="https://bo.staging.pinohouse.art"||session.scope.surface!=="BO"||
     !("centerId" in session.scope)||session.scope.centerId!==selection.selectedCenterId||!isCurrentSelection(selection))throw adapterError(403);
}
async function verify(input:Context,write=false){
  fence(input);const actor=await input.session.refresh(input.signal);fence(input);
  const grants=write?["team.bo.access","staff.record.view","staff.record.update"]:["team.bo.access","staff.record.view"];
  if(actor.userId!==input.actorId||!grants.every(key=>input.session.context.authorize(key)))throw adapterError(403);
}
function path(selection:StaffBankSelection,action:"profile"|"correction"){
  return "/api/bo/workforce/staff-records/"+encodeURIComponent(selection.staffMemberId)+"/current-bank-"+action+"?centerId="+encodeURIComponent(selection.selectedCenterId);
}
async function data(response:Response):Promise<unknown>{
  if(!response.ok)throw adapterError(response.status);
  try{const body:unknown=await response.json();if(!body||typeof body!=="object"||!("data" in body)||Object.keys(body).length!==1)throw Error();return body.data;}
  catch{throw adapterError(502);}
}
export async function readNativeStaffBank(input:Context):Promise<StaffBankSnapshot>{
  const ctx={...input,selection:Object.freeze({...input.selection})};
  await verify(ctx);
  const raw=await data(await ctx.session.transport(path(ctx.selection,"profile"),{method:"GET",signal:ctx.signal,headers:{"x-pino-expected-actor":ctx.actorId}}));
  fence(ctx);
  let snapshot:StaffBankSnapshot;
  try{snapshot=decodeStaffBankProfile(raw,ctx.selection)}catch{throw adapterError(502);}
  await verify(ctx);return snapshot;
}
/** No replay: one exact CAS, then separately authorized full field readback. */
export async function saveNativeStaffBank(input:Omit<Context,"selection">&{snapshot:StaffBankAvailable;field:StaffBankField;rawValue:string|null}):Promise<StaffBankAvailable>{
  const {snapshot,field}=input;
  const selection=Object.freeze({staffMemberId:snapshot.staffMemberId,selectedCenterId:snapshot.selectedCenterId});
  const ctx={...input,selection};
  const before=decodeStaffBankProfile(snapshot,selection);
  if(before.status!=="AVAILABLE")throw adapterError(403);
  const command=parseStaffBankCorrection({field,sourceRegistrationId:before.sourceRegistrationId,
    expectedSourceRegistrationVersion:before.sourceRegistrationVersion,expectedProfileVersion:before.profileVersion,value:input.rawValue});
  await verify(ctx,true);
  const raw=await data(await ctx.session.transport(path(selection,"correction"),{method:"POST",signal:ctx.signal,
    headers:{"content-type":"application/json","x-pino-expected-actor":ctx.actorId},body:JSON.stringify(command)}));
  fence(ctx);
  let receipt;
  try{receipt=decodeStaffBankReceipt(raw,selection,command)}catch{throw adapterError(502);}
  if(receipt.changed!==(before.profile[field]!==command.value))throw adapterError(409);
  await verify(ctx,true);
  const after=await readNativeStaffBank(ctx);await verify(ctx,true);
  if(after.status!=="AVAILABLE"||after.sourceRegistrationId!==receipt.sourceRegistrationId||after.sourceRegistrationVersion!==receipt.sourceRegistrationVersion||
    after.profileVersion!==receipt.profileVersion||STAFF_BANK_FIELDS.some(k=>after.profile[k]!== (k===field?command.value:before.profile[k])))throw adapterError(409);
  return after;
}
