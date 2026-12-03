import { isStaffProfileId } from "./staff-current-profile-path";
import { VIETNAM_REGISTRATION_BANKS } from "./vietnam-registration-banks";

export const STAFF_BANK_FIELDS = ["bankName", "bankAccountNumber", "bankAccountHolder", "bankBranch"] as const;
export type StaffBankField = typeof STAFF_BANK_FIELDS[number];
export type StaffBankValues = Record<StaffBankField, string | null>;
export type StaffBankSelection = { staffMemberId:string; selectedCenterId:string };
export type StaffBankAvailable = StaffBankSelection & { status:"AVAILABLE"; sourceRegistrationId:string; sourceRegistrationVersion:number; profileVersion:number; profile:StaffBankValues };
export type StaffBankSnapshot = StaffBankAvailable | (StaffBankSelection & { status:"UNAVAILABLE"|"AMBIGUOUS"; sourceRegistrationId:null; sourceRegistrationVersion:null; profileVersion:null; profile:null });
export type StaffBankCorrection = { field:StaffBankField; sourceRegistrationId:string; expectedSourceRegistrationVersion:number; expectedProfileVersion:number; value:string|null };
export type StaffBankReceipt = StaffBankSelection & { sourceRegistrationId:string; sourceRegistrationVersion:number; profileVersion:number; field:StaffBankField; changed:boolean };
const invalid=():never=>{throw new RangeError("Invalid or unverified Staff bank profile")};
const integer=(v:unknown,min:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min;
const field=(v:unknown):v is StaffBankField=>typeof v==="string"&&STAFF_BANK_FIELDS.some(f=>f===v);
const limits:Record<StaffBankField,number>={bankName:120,bankAccountNumber:34,bankAccountHolder:160,bankBranch:160};
function exact(v:unknown,keys:readonly string[]):Record<string,unknown>{
  if(!v||typeof v!=="object"||Array.isArray(v))return invalid();
  const row=v as Record<string,unknown>;
  if(Object.keys(row).length!==keys.length||keys.some(k=>!Object.hasOwn(row,k)))return invalid();
  return row;
}
export function matchStaffBankPath(path:string):{staffMemberId:string; operation:"read"|"correct"}|null{
  const m=/^workforce\/staff-records\/([^/]+)\/(current-bank-profile|current-bank-correction)$/.exec(path);
  return m&&isStaffProfileId(m[1])?{staffMemberId:m[1],operation:m[2]==="current-bank-profile"?"read":"correct"}:null;
}
export function normalizeStaffBankValue(key:StaffBankField,value:unknown,selectable=true):string|null{
  if(!field(key))return invalid();
  if(value===null)return null;
  if(typeof value!=="string"||value.length>500||Array.from(value).some(ch=>ch.charCodeAt(0)<32||ch.charCodeAt(0)===127))return invalid();
  let normalized=value.trim();
  if(!normalized)return null;
  if(key==="bankAccountNumber"){normalized=normalized.replace(/ /g,"");if(!/^[A-Za-z0-9.-]{4,34}$/.test(normalized))return invalid();}
  if(normalized.length>limits[key]||(key==="bankName"&&selectable&&!VIETNAM_REGISTRATION_BANKS.some(bank=>bank.name===normalized)))return invalid();
  return normalized;
}
export function parseStaffBankCorrection(value:unknown):StaffBankCorrection{
  const row=exact(value,["field","sourceRegistrationId","expectedSourceRegistrationVersion","expectedProfileVersion","value"]);
  if(!field(row.field)||!isStaffProfileId(row.sourceRegistrationId)||!integer(row.expectedSourceRegistrationVersion,1)||!integer(row.expectedProfileVersion,0))return invalid();
  return {field:row.field,sourceRegistrationId:row.sourceRegistrationId,expectedSourceRegistrationVersion:row.expectedSourceRegistrationVersion,
    expectedProfileVersion:row.expectedProfileVersion,value:normalizeStaffBankValue(row.field,row.value)};
}
export function decodeStaffBankProfile(value:unknown,selection:StaffBankSelection):StaffBankSnapshot{
  const row=exact(value,["staffMemberId","selectedCenterId","sourceRegistrationId","sourceRegistrationVersion","status","profileVersion","profile"]);
  if(!isStaffProfileId(row.staffMemberId)||!isStaffProfileId(row.selectedCenterId)||row.staffMemberId!==selection.staffMemberId||row.selectedCenterId!==selection.selectedCenterId)return invalid();
  if(row.status==="UNAVAILABLE"||row.status==="AMBIGUOUS"){
    if(row.sourceRegistrationId!==null||row.sourceRegistrationVersion!==null||row.profileVersion!==null||row.profile!==null)return invalid();
    return {...selection,status:row.status,sourceRegistrationId:null,sourceRegistrationVersion:null,profileVersion:null,profile:null};
  }
  if(row.status!=="AVAILABLE"||!isStaffProfileId(row.sourceRegistrationId)||!integer(row.sourceRegistrationVersion,1)||!integer(row.profileVersion,0))return invalid();
  const raw=exact(row.profile,STAFF_BANK_FIELDS), profile={} as StaffBankValues;
  for(const key of STAFF_BANK_FIELDS){const normalized=normalizeStaffBankValue(key,raw[key],false);if(normalized!==raw[key])return invalid();profile[key]=normalized;}
  return {...selection,status:"AVAILABLE",sourceRegistrationId:row.sourceRegistrationId,sourceRegistrationVersion:row.sourceRegistrationVersion,profileVersion:row.profileVersion,profile};
}
export function decodeStaffBankReceipt(value:unknown,selection:StaffBankSelection,input:StaffBankCorrection):StaffBankReceipt{
  const row=exact(value,["staffMemberId","selectedCenterId","sourceRegistrationId","sourceRegistrationVersion","profileVersion","field","changed"]);
  if(row.staffMemberId!==selection.staffMemberId||row.selectedCenterId!==selection.selectedCenterId||row.sourceRegistrationId!==input.sourceRegistrationId||
     row.sourceRegistrationVersion!==input.expectedSourceRegistrationVersion||row.field!==input.field||typeof row.changed!=="boolean"||
     !integer(row.profileVersion,0)||row.profileVersion!==input.expectedProfileVersion+(row.changed?1:0))return invalid();
  return {...selection,sourceRegistrationId:input.sourceRegistrationId,sourceRegistrationVersion:input.expectedSourceRegistrationVersion,
    profileVersion:row.profileVersion,field:input.field,changed:row.changed};
}
