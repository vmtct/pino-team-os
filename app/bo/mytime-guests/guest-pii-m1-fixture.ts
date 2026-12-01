/** PAP-2480 / PLT-PERSON — isolated Guest/Guardian review data and commands only. */
import type {AuthorizationContext} from "@/lib/workspace-schema";
import type {GuestPort,GuestRow,VersionedGuest} from "./BoMyTimeGuests";
import {READ,EDIT,CREATE} from "./schema";
export const GUEST_MOCK_CENTER="GUEST-PII-MOCK-CENTER", GUEST_MOCK_SEED="GUEST-PII-MOCK-001";
export const guestCenterLabel="Cần Thơ · Mẫu";
export function createGuestPiiFixture(scope?:{centerId:string;authorize:(permission:string)=>boolean}){
 const context:AuthorizationContext={surface:"BO",centerId:scope?.centerId??GUEST_MOCK_CENTER,authorize:p=>(p===READ||p===EDIT||p===CREATE)&&(!scope||scope.authorize(p))};
 const guardian={category:"Trẻ em",guardianSource:"Nguyễn Phụ Huynh Mẫu",guardianName:"Nguyễn Phụ Huynh Mẫu",guardianPhone:"+84000000000",guardianRelation:"Cha/mẹ"};
 const seed:GuestRow={id:GUEST_MOCK_SEED,name:"Học viên mẫu",category:"Trẻ em",gender:"Nam",phone:null,birthDate:"2015-05-01",email:null,note:null,center:guestCenterLabel,guardianName:guardian.guardianName,guardianPhone:guardian.guardianPhone,guardianRelation:guardian.guardianRelation,createdAt:null,createdBy:null,updatedAt:null,updatedBy:null};
 const initial:VersionedGuest={row:seed,version:"1"};
 const rows=new Map<string,VersionedGuest>([[seed.id,structuredClone(initial)]]);
 const receipts=new Map<string,{fingerprint:string;value:VersionedGuest}>();
 let next=2;
 const port:GuestPort={
  async read(id){if(!context.authorize(READ))return null;const v=rows.get(id);return v?structuredClone(v):null;},
  async create(input,key){
   if(!context.authorize(READ)||!context.authorize(CREATE))throw Error("Guest review denied");
   if(!key||!input.name.trim()||!["Nam","Nữ"].includes(input.gender)||!["Người lớn","Trẻ em"].includes(input.category))throw Error("Dữ liệu mẫu không hợp lệ");
   const fingerprint=JSON.stringify(input),previous=receipts.get(key);
   if(previous){if(previous.fingerprint!==fingerprint)throw Error("Yêu cầu mẫu không khớp");return structuredClone(previous.value);}
   if(input.category==="Trẻ em"&&(!input.guardianDraft?.guardianName||!input.guardianDraft.guardianPhone||!input.guardianDraft.guardianRelation))throw Error("Thiếu người giám hộ mẫu");
   if(input.category==="Người lớn"&&!input.phone.trim())throw Error("Thiếu điện thoại mẫu");
   if(input.phone&&[...rows.values()].some(v=>v.row.phone===input.phone))throw Error("Điện thoại mẫu trùng");
   const id="GUEST-PII-MOCK-"+String(next++).padStart(3,"0"),g=input.category==="Trẻ em"?input.guardianDraft:undefined;
   const row:GuestRow={...seed,id,name:input.name,gender:input.gender,phone:input.phone||null,birthDate:input.birthDate||null,email:input.email||null,note:input.note||null,category:input.category,guardianName:g?.guardianName??null,guardianPhone:g?.guardianPhone??null,guardianRelation:g?.guardianRelation??null};
   const value={row,version:"1"};rows.set(id,structuredClone(value));receipts.set(key,{fingerprint,value:structuredClone(value)});return structuredClone(value);
  },
  update:{async update(id,patch,version,ctx,signal){
   signal.throwIfAborted();if(ctx!==context||!ctx.authorize(READ)||!ctx.authorize(EDIT))return {status:"denied"};
   const old=rows.get(id);if(!old)return {status:"denied"};if(old.version!==version)return {status:"conflict"};
   const keys=["name","gender","phone","birthDate","email","note"];if(Object.keys(patch).some(k=>!keys.includes(k)))return {status:"denied"};
   if(patch.phone&&[...rows.values()].some(v=>v.row.id!==id&&v.row.phone===patch.phone))return {status:"invalid",fields:["phone"]};
   const row={...old.row,...patch},newVersion=String(Number(version)+1);
   rows.set(id,{row,version:newVersion});return {status:"saved",row:structuredClone(row),version:newVersion};
  }}
 };
 return {context,initialRows:[structuredClone(initial)],port,guardianPreview:{options:[{label:guardian.guardianSource,name:guardian.guardianName,phone:guardian.guardianPhone}],initial:{[seed.id]:guardian}}};
}