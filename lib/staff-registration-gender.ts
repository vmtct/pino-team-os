/** PAP-2488: canonical nullable Person gender. */
export const STAFF_GENDER_OPTIONS=[{value:"MALE",label:"Nam"},{value:"FEMALE",label:"Nữ"}] as const;
export type StaffGender=typeof STAFF_GENDER_OPTIONS[number]["value"]|null;
export function isStaffGender(value:unknown):value is StaffGender{return value===null||STAFF_GENDER_OPTIONS.some(option=>option.value===value);}
export function staffGenderLabel(value:StaffGender){return STAFF_GENDER_OPTIONS.find(option=>option.value===value)?.label??"—";}
export function isStaffRegistrationLocalReview(origin:string,path:string,search:string,hash:string,frameOrigin:string){
 return ["http://desktop-isrdren:8800","http://desktop-isrdren.tail3ee007.ts.net:8800"].includes(origin)&&path==="/staff/register"&&!search&&!hash&&frameOrigin==="null";
}
