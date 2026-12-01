/** PAP-1568: Guest-specific data boundary for the existing reception workflow.
 * Does not mount or authorize any route; Core remains the sole authority.
 */
import {ReceptionHouseError} from "./tos-reception-house-api";

export type GuestHouseRow=Readonly<{
 kind:"ADULT_GUEST";guestProfileId:string;personId:string;centerId:string;displayName:string;
 guestVersion:number;personVersion:number;entryEligible:boolean;adultEligibility:"CURRENT_VERIFIED"|"ENTRY_VERIFIED";
 visitState:"ABSENT"|"OPEN";openVisit:Readonly<{id:string;checkedInAt:string;version:1}>|null;
 allowedAction:"CHECK_IN"|"CHECK_OUT"|null;welcome:"UNAVAILABLE";
}>;
type Scope=Readonly<{centerId:string;personId:string;guestId:string}>;
export type GuestHouseCommand=Scope&(
 Readonly<{action:"CHECK_IN";expectedGuestVersion:number;expectedPersonVersion:number}>
 |Readonly<{action:"CHECK_OUT";expectedVisitId:string;expectedVersion:1;reason:string;verifiedAdultExit:true}>);
export type GuestHouseReceipt=Scope&Readonly<{
 visitId:string;action:GuestHouseCommand["action"];version:1|2;occurredAt:string;auditEventId:string;replayed:boolean;
}>;
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const version=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0;
const instant=(v:unknown):v is string=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const exact=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const rowKeys=["kind","guestProfileId","personId","centerId","displayName","guestVersion","personVersion","entryEligible","adultEligibility","visitState","openVisit","allowedAction","welcome"];
export function decodeGuestHouseRow(raw:unknown,center:string):GuestHouseRow|null{
 if(!object(raw)||!exact(raw,rowKeys)||raw.kind!=="ADULT_GUEST"||!id(center)||raw.centerId!==center||!id(raw.guestProfileId)||!id(raw.personId)||
 typeof raw.displayName!=="string"||!raw.displayName.trim()||!version(raw.guestVersion)||!version(raw.personVersion)||
 typeof raw.entryEligible!=="boolean"||raw.adultEligibility!==(raw.entryEligible?"CURRENT_VERIFIED":"ENTRY_VERIFIED")||raw.welcome!=="UNAVAILABLE")return null;
 if(raw.visitState!=="OPEN"&&raw.visitState!=="ABSENT")return null;
 if(raw.allowedAction!==null&&raw.allowedAction!=="CHECK_IN"&&raw.allowedAction!=="CHECK_OUT")return null;
 let openVisit:GuestHouseRow["openVisit"]=null;
 if(raw.visitState==="OPEN"){
  const v=raw.openVisit;
  if(!object(v)||!exact(v,["id","checkedInAt","version"])||!id(v.id)||!instant(v.checkedInAt)||v.version!==1||raw.allowedAction==="CHECK_IN")return null;
  openVisit={id:v.id,checkedInAt:v.checkedInAt,version:1};
 }else if(raw.openVisit!==null||!raw.entryEligible||raw.allowedAction==="CHECK_OUT")return null;
 return{kind:"ADULT_GUEST",guestProfileId:raw.guestProfileId,personId:raw.personId,centerId:center,displayName:raw.displayName,guestVersion:raw.guestVersion,personVersion:raw.personVersion,entryEligible:raw.entryEligible,adultEligibility:raw.entryEligible?"CURRENT_VERIFIED":"ENTRY_VERIFIED",visitState:raw.visitState,openVisit,allowedAction:raw.allowedAction,welcome:"UNAVAILABLE"};
}
function bad(code:string,message:string):never{throw new ReceptionHouseError(400,code,message)}
function unverified():never{throw new ReceptionHouseError(502,"UNVERIFIED_GUEST_RECEIPT","Không xác minh được dữ liệu khách từ Core.")}
function decodeReceipt(raw:unknown,cmd:GuestHouseCommand):GuestHouseReceipt{
 if(!object(raw)||!exact(raw,["centerId","personId","guestId","visitId","action","version","occurredAt","auditEventId","replayed"])||
 raw.centerId!==cmd.centerId||raw.personId!==cmd.personId||raw.guestId!==cmd.guestId||raw.action!==cmd.action||!id(raw.visitId)||!id(raw.auditEventId)||
 raw.version!==(cmd.action==="CHECK_IN"?1:2)||!instant(raw.occurredAt)||typeof raw.replayed!=="boolean"||
 (cmd.action==="CHECK_OUT"&&raw.visitId!==cmd.expectedVisitId))unverified();
 return{centerId:cmd.centerId,personId:cmd.personId,guestId:cmd.guestId,visitId:raw.visitId,action:cmd.action,version:cmd.action==="CHECK_IN"?1:2,occurredAt:raw.occurredAt,auditEventId:raw.auditEventId,replayed:raw.replayed};
}
const root="/api/tos-learning/pinoria/house/guests";
export function createGuestHouseApi(request:typeof fetch=fetch){
 async function core(path:string,options:RequestInit){
  const r=await request(root+path,{cache:"no-store",...options});
  let body:unknown;
  try{body=await r.json()}catch{body=null}
  if(!r.ok||!object(body)||!Object.hasOwn(body,"data")){
   const error=object(body)&&object(body.error)?body.error:null;
   throw new ReceptionHouseError(r.ok?502:r.status,typeof error?.code==="string"?error.code:"UNVERIFIED_GUEST",typeof error?.message==="string"?error.message:"Không xác minh được kết quả từ Core.");
  }
  return body.data;
 }
 function rows(raw:unknown,center:string,max:number){
  if(!Array.isArray(raw)||raw.length>max)unverified();
  const seen=new Set<string>(),people=new Set<string>();const result:GuestHouseRow[]=[];
  for(const item of raw){const row=decodeGuestHouseRow(item,center);if(!row||seen.has(row.guestProfileId)||people.has(row.personId))unverified();seen.add(row.guestProfileId);people.add(row.personId);result.push(row)}
  return result;
 }
 return{
  async search(center:string,query:string,signal?:AbortSignal){
   const q=query.trim();if(!id(center)||q.length<2||q.length>120)bad("INVALID_SEARCH","Thông tin tìm kiếm khách không hợp lệ.");
   return rows(await core("/search?"+new URLSearchParams({centerId:center,query:q,limit:"30"}),signal?{signal}:{}),center,30);
  },
  async recent(center:string,signal?:AbortSignal){
   if(!id(center))bad("INVALID_CENTER","Thiếu cơ sở hợp lệ.");
   return rows(await core("/recent?"+new URLSearchParams({centerId:center}),signal?{signal}:{}),center,3);
  },
  async transition(cmd:GuestHouseCommand,key:string):Promise<GuestHouseReceipt>{
   if(!id(cmd.centerId)||!id(cmd.personId)||!id(cmd.guestId)||!/^[A-Za-z0-9._:-]{1,128}$/.test(key))bad("INVALID_GUEST_SCOPE","Thông tin khách không hợp lệ.");
   const scope={centerId:cmd.centerId,personId:cmd.personId,guestId:cmd.guestId};
   let path:string,body:unknown;
   if(cmd.action==="CHECK_IN"){
    if(!version(cmd.expectedGuestVersion)||!version(cmd.expectedPersonVersion))bad("INVALID_GUEST_VERSION","Cần làm mới hồ sơ khách.");
    path="/check-in";body={...scope,expectedGuestVersion:cmd.expectedGuestVersion,expectedPersonVersion:cmd.expectedPersonVersion};
   }else if(cmd.action==="CHECK_OUT"){
    if(!id(cmd.expectedVisitId)||cmd.expectedVersion!==1||cmd.verifiedAdultExit!==true||typeof cmd.reason!=="string"||!cmd.reason.trim()||cmd.reason.trim().length>500)bad("INVALID_GUEST_EXIT","Cần xác nhận khách đã ra về.");
    path="/check-out";body={...scope,expectedVisitId:cmd.expectedVisitId,expectedVersion:1,reason:cmd.reason.trim(),verifiedAdultExit:true};
   }else return bad("INVALID_GUEST_ACTION","Thao tác không hợp lệ.");
   return decodeReceipt(await core(path,{method:"POST",headers:{"content-type":"application/json","idempotency-key":key},body:JSON.stringify(body)}),cmd);
  }
 };
}
