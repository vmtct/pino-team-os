import { isStaffProfileId } from "./staff-current-profile-path";
export type StaffPersonField = "fullName" | "gender" | "birthDate" | "mobile";
export type StaffPersonCorrection = {field:StaffPersonField;expectedPersonId:string;expectedPersonVersion:number;value:string|null};
export type StaffPersonCorrectionReceipt = {staffMemberId:string;selectedCenterId:string;personId:string;personVersion:number;field:StaffPersonField;changed:boolean};
const PATH=/^workforce\/staff-records\/([^/]+)\/current-person-correction$/;
export function matchStaffPersonCorrectionPath(path:string):string|null {
  const id=PATH.exec(path)?.[1];return isStaffProfileId(id)?id:null;
}
function exact(value:unknown,keys:readonly string[]):Record<string,unknown>{
  if(!value||typeof value!=="object"||Array.isArray(value))throw new RangeError("Invalid correction");
  const row=value as Record<string,unknown>;
  if(Object.keys(row).length!==keys.length||keys.some(k=>!Object.hasOwn(row,k)))throw new RangeError("Invalid correction");
  return row;
}
export function normalizeStaffPersonValue(field:StaffPersonField,value:unknown):string|null{
  if(field==="fullName"){
    if(typeof value!=="string"||!value.trim()||value.trim().length>160||/[\u0000-\u001f\u007f]/.test(value))throw new RangeError("Invalid name");
    return value.trim();
  }
  if(field==="mobile"){
    if(value===null)return null;
    if(typeof value!=="string"||value.length>30||!/^[+0-9 ()-]*$/.test(value))throw new RangeError("Invalid mobile");
    let canonical=value.replace(/[ ()-]/g,"");
    if(!canonical){if(value.trim()==="")return null;throw new RangeError("Invalid mobile");}
    if(/^0\d{8,10}$/.test(canonical))canonical="+84"+canonical.slice(1);
    if(!/^\+[1-9]\d{6,14}$/.test(canonical))throw new RangeError("Invalid mobile");
    // Core applies the canonical libphonenumber validation before any mutation.
    return canonical;
  }
  if(field==="gender"){
    if(value!==null&&value!=="MALE"&&value!=="FEMALE")throw new RangeError("Invalid gender");
    return value;
  }
  if(field==="birthDate"){
    if(value===null)return null;
    if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<"1900-01-01"||
       !Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value||value>new Date().toISOString().slice(0,10))throw new RangeError("Invalid date");
    return value;
  }
  throw new RangeError("Invalid field");
}
export function parseStaffPersonCorrection(value:unknown):StaffPersonCorrection{
  const row=exact(value,["field","expectedPersonId","expectedPersonVersion","value"]);
  if((row.field!=="fullName"&&row.field!=="gender"&&row.field!=="birthDate"&&row.field!=="mobile")||!isStaffProfileId(row.expectedPersonId)||
    typeof row.expectedPersonVersion!=="number"||!Number.isSafeInteger(row.expectedPersonVersion)||row.expectedPersonVersion<1)throw new RangeError("Invalid correction");
  return {field:row.field,expectedPersonId:row.expectedPersonId,expectedPersonVersion:row.expectedPersonVersion,value:normalizeStaffPersonValue(row.field,row.value)};
}
export function decodeStaffPersonCorrectionReceipt(value:unknown,staffMemberId:string,selectedCenterId:string,input:StaffPersonCorrection):StaffPersonCorrectionReceipt{
  const row=exact(value,["staffMemberId","selectedCenterId","personId","personVersion","field","changed"]);
  if(row.staffMemberId!==staffMemberId||row.selectedCenterId!==selectedCenterId||row.personId!==input.expectedPersonId||row.field!==input.field||
    typeof row.changed!=="boolean"||row.personVersion!==input.expectedPersonVersion+(row.changed?1:0)||typeof row.personVersion!=="number"||!Number.isSafeInteger(row.personVersion))throw new RangeError("Unverified correction receipt");
  return {staffMemberId,selectedCenterId,personId:input.expectedPersonId,personVersion:row.personVersion,field:input.field,changed:row.changed};
}