/** PAP-1568 proposed shared Student/Guest FE projection; no authority or transport. */
type Visit = Readonly<{id:string;checkedInAt:string;version:number}>;
type Common = Readonly<{personId:string;centerId:string;displayName:string;visitState:"UNKNOWN"|"ABSENT"|"OPEN";openVisit:Visit|null;welcome:"AVAILABLE"|"UNAVAILABLE"|"NOT_CONSENTED";allowedAction:"CHECK_IN"|"CHECK_OUT"|null}>;
export type ReceptionPersonRow=Common&({kind:"STUDENT";studentProfileId:string;checkoutPolicy:"VERIFIED_GUARDIAN"}|{kind:"ADULT_GUEST";guestProfileId:string;adultEligibility:"VERIFIED";checkoutPolicy:"VERIFIED_ADULT_EXIT"});
const id=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const obj=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v);
export function decodeReceptionPersonRow(raw:unknown,center:string):ReceptionPersonRow|null{
 if(!obj(raw)||!id(center)||raw.centerId!==center||!id(raw.personId)||typeof raw.displayName!=="string"||!raw.displayName.trim())return null;
 const state=raw.visitState,action=raw.allowedAction,welcome=raw.welcome;
 if(state!=="UNKNOWN"&&state!=="ABSENT"&&state!=="OPEN")return null;
 if(action!==null&&action!=="CHECK_IN"&&action!=="CHECK_OUT")return null;
 if(welcome!=="AVAILABLE"&&welcome!=="UNAVAILABLE"&&welcome!=="NOT_CONSENTED")return null;
 let openVisit:Visit|null=null;
 if(state==="OPEN"){
  const v=raw.openVisit;
  if(!obj(v)||!id(v.id)||v.personId!==raw.personId||v.centerId!==center||typeof v.checkedInAt!=="string"||!Number.isFinite(Date.parse(v.checkedInAt))||typeof v.version!=="number"||!Number.isSafeInteger(v.version)||v.version<1)return null;
  openVisit={id:v.id,checkedInAt:v.checkedInAt,version:v.version};
 }else if(raw.openVisit!==null)return null;
 if((state==="UNKNOWN"&&action!==null)||(state==="ABSENT"&&action==="CHECK_OUT")||(state==="OPEN"&&action==="CHECK_IN"))return null;
 const common:Common={personId:raw.personId,centerId:center,displayName:raw.displayName,visitState:state,openVisit,welcome,allowedAction:action};
 if(raw.kind==="STUDENT"&&id(raw.studentProfileId)&&raw.guestProfileId===undefined&&raw.adultEligibility===undefined&&raw.checkoutPolicy==="VERIFIED_GUARDIAN")return {...common,kind:"STUDENT",studentProfileId:raw.studentProfileId,checkoutPolicy:"VERIFIED_GUARDIAN"};
 if(raw.kind==="ADULT_GUEST"&&id(raw.guestProfileId)&&raw.studentProfileId===undefined&&raw.adultEligibility==="VERIFIED"&&raw.checkoutPolicy==="VERIFIED_ADULT_EXIT")return {...common,kind:"ADULT_GUEST",guestProfileId:raw.guestProfileId,adultEligibility:"VERIFIED",checkoutPolicy:"VERIFIED_ADULT_EXIT"};
 return null;
}
export function receptionPersonKey(row:ReceptionPersonRow){return JSON.stringify([row.centerId,row.personId,row.kind,row.kind==="STUDENT"?row.studentProfileId:row.guestProfileId])}
export function receptionPersonAction(row:ReceptionPersonRow,center:string,busy:boolean):"CHECK_IN"|"GUARDIAN_HANDOVER"|"ADULT_EXIT"|null{
 if(busy||row.centerId!==center)return null;
 if(row.visitState==="ABSENT"&&row.allowedAction==="CHECK_IN"&&!row.openVisit)return "CHECK_IN";
 if(row.visitState==="OPEN"&&row.allowedAction==="CHECK_OUT"&&row.openVisit)return row.kind==="STUDENT"?"GUARDIAN_HANDOVER":"ADULT_EXIT";
 return null;
}
