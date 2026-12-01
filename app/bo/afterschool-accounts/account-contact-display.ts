/** PAP-2479: only explicit scoped GET projections may display the full contact. */
export function accountPhoneLabel(full:unknown,masked:unknown):string{
 if(full!==undefined&&full!==null){
  if(typeof full!=="string"||!/^\+[1-9]\d{6,14}$/.test(full))throw Error("Invalid scoped account phone");
  return full;
 }
 return typeof masked==="string"&&/^\+?\d{0,2}••••\d{0,2}$/.test(masked)?masked:"—";
}
export type PersonActivationOption={personId:string;displayName:string|null;mobileLastFour:string|null;mobileDisplay?:string|null;roles:string[]};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function decodeActivationOption(value:unknown):PersonActivationOption{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Invalid scoped Person option");
 const r=value as Record<string,unknown>,mobile=r.mobileDisplay;
 if(typeof r.personId!=="string"||!uuid.test(r.personId)||(r.displayName!==null&&typeof r.displayName!=="string")||
 (r.mobileLastFour!==null&&(typeof r.mobileLastFour!=="string"||!/^\d{4}$/.test(r.mobileLastFour)))||
 !Array.isArray(r.roles)||!r.roles.length||r.roles.some(role=>!["Student","Parent","Guest","Staff"].includes(String(role)))||
 new Set(r.roles).size!==r.roles.length||
 (mobile!==undefined&&mobile!==null&&(typeof mobile!=="string"||!/^\+[1-9]\d{6,14}$/.test(mobile)||mobile.slice(-4)!==r.mobileLastFour)))throw Error("Invalid scoped Person option");
 return {personId:r.personId,displayName:r.displayName as string|null,mobileLastFour:r.mobileLastFour as string|null,
  ...(mobile===undefined?{}:{mobileDisplay:mobile as string|null}),roles:r.roles.map(String)};
}
export function personOptionPhone(option:PersonActivationOption):string|null{
 return option.mobileDisplay??(option.mobileLastFour?"•••• "+option.mobileLastFour:null);
}
