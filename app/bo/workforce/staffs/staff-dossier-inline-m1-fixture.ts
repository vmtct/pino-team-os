/** PAP-2488: isolated synthetic review, no network or persistence. */
import {STAFF_DIRECTORY_MOCK_ID} from "./staff-directory-m1-fixture";
import {VIETNAM_REGISTRATION_BANKS} from "@/lib/vietnam-registration-banks";
import {isStaffGender,type StaffGender} from "@/lib/staff-registration-gender";
import {normalizeStaffBankValue,STAFF_BANK_FIELDS} from "@/lib/staff-current-bank-contract";
export const STAFF_PENDING_DOSSIER_MOCK_ID="STAFF-DOSSIER-MOCK-001",STAFF_DOSSIER_CENTER="STAFF-MOCK-CENTER";
export type DossierPhoto={fileName:string;src:string};
export type DossierFields={legalName:string;email:string;mobile:string;dateOfBirth:string;gender:StaffGender;currentAddress:string;governmentIdNumber:string;governmentIdFront:DossierPhoto|null;governmentIdBack:DossierPhoto|null;bankName:string|null;bankAccountNumber:string|null;bankAccountHolder:string|null;bankBranch:string|null};
export type DossierField=keyof DossierFields;
export type DossierSnapshot={id:string;registrationId:string;centerId:string;centerName:string;status:"PENDING"|"APPROVED";submittedAt:string;consentAccepted:true;original:DossierFields;current:DossierFields;version:number;changes:{field:DossierField;version:number;before:DossierFields[DossierField];after:DossierFields[DossierField];actor:string;at:string}[]};
function samplePhoto(side:"front"|"back"){
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="560" height="350"><rect width="560" height="350" rx="18" fill="#edf2f8"/><text x="280" y="110" text-anchor="middle" font-family="sans-serif" font-size="26" fill="#25354c">CCCD - '+side.toUpperCase()+'</text><text x="280" y="200" text-anchor="middle" font-family="sans-serif" font-size="35" fill="#6c3340">DU LIEU MAU</text><text x="280" y="265" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#25354c">KHONG PHAI GIAY TO THAT</text></svg>';
 return {fileName:"cccd-mau-"+side+".svg",src:"data:image/svg+xml,"+encodeURIComponent(svg)};
}
function seed(id:string,status:DossierSnapshot["status"],registrationId:string,centerId:string):DossierSnapshot{
 const approved=status==="APPROVED",legalName=approved?"Nhân sự mẫu PINO":"Ứng viên mẫu PINO";
 const fields:DossierFields={legalName,email:approved?"staff@example.invalid":"applicant@example.invalid",mobile:approved?"+84000000001":"+84000000002",dateOfBirth:"2000-05-20",gender:"FEMALE",currentAddress:"Địa chỉ mẫu, Cần Thơ",governmentIdNumber:approved?"000000000001":"000000000002",governmentIdFront:samplePhoto("front"),governmentIdBack:samplePhoto("back"),bankName:"Vietcombank",bankAccountNumber:"0000000000",bankAccountHolder:approved?"NHAN SU MAU PINO":"UNG VIEN MAU PINO",bankBranch:"Chi nhánh mẫu Cần Thơ"};
 return {id,registrationId,centerId,centerName:"Cần Thơ · Mẫu",status,submittedAt:"2026-11-26T08:00:00.000Z",consentAccepted:true,original:structuredClone(fields),current:fields,version:1,changes:[]};
}
const limits={legalName:160,email:320,mobile:30,dateOfBirth:10,currentAddress:500,governmentIdNumber:12,bankName:160,bankAccountNumber:34,bankAccountHolder:160,bankBranch:160};
export function validateDossierField(field:DossierField,value:unknown):DossierFields[DossierField]{
 if(field==="gender"){if(!isStaffGender(value))throw Error("Giới tính không hợp lệ");return value;}
 if(field==="governmentIdFront"||field==="governmentIdBack"){
  if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Chọn ảnh JPG, PNG hoặc WEBP");
  const photo=value as Record<string,unknown>;
  if(Object.keys(photo).length!==2||typeof photo.fileName!=="string"||!photo.fileName.trim()||photo.fileName.length>160||typeof photo.src!=="string"||photo.src.length>6990600||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo.src))throw Error("Ảnh mẫu không hợp lệ (tối đa 5 MB)");
  return {fileName:photo.fileName,src:photo.src};
 }
 if(!Object.hasOwn(limits,field))throw Error("Không thể sửa trường này");
 if(value===null&&field==="bankBranch")return null;
 if(typeof value!=="string")throw Error("Giá trị không hợp lệ");
 const v=value.trim();
 if(field==="bankBranch"&&!v)return null;
 if(!v||v.length>limits[field])throw Error("Thông tin không hợp lệ hoặc quá dài");
 if(field==="email"&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))throw Error("Email không hợp lệ");
 if(field==="mobile"&&!/^\+?[0-9][0-9 ()-]{6,29}$/.test(v))throw Error("Số điện thoại không hợp lệ");
 if(field==="dateOfBirth"&&(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v||v>"2026-11-30"))throw Error("Ngày sinh không hợp lệ");
 if(field==="governmentIdNumber"&&!/^\d{9,12}$/.test(v))throw Error("CCCD phải có 9–12 chữ số");
 if(field==="bankName"&&!VIETNAM_REGISTRATION_BANKS.some(bank=>bank.name===v))throw Error("Chọn ngân hàng trong danh mục");
 return v;
}
export function createStaffDossierInlineM1Fixture(admittedCenterId=STAFF_DOSSIER_CENTER){
 const records=new Map<string,DossierSnapshot>([[STAFF_DIRECTORY_MOCK_ID,seed(STAFF_DIRECTORY_MOCK_ID,"APPROVED","STAFF-APPROVED-REGISTRATION-MOCK-001",admittedCenterId)],[STAFF_PENDING_DOSSIER_MOCK_ID,seed(STAFF_PENDING_DOSSIER_MOCK_ID,"PENDING",STAFF_PENDING_DOSSIER_MOCK_ID,admittedCenterId)]]);
 const get=(centerId:string,id:string)=>{const row=records.get(id);if(centerId!==admittedCenterId||!row)throw Error("Hồ sơ mẫu không thuộc phạm vi");return row;};
 return {read(centerId:string,id:string){return structuredClone(get(centerId,id));},edit(centerId:string,id:string,expectedVersion:number,field:DossierField,value:unknown){
  const row=get(centerId,id);
  if(row.version!==expectedVersion)throw Error("Hồ sơ đã thay đổi; tải lại trước khi lưu");
  const bankField=STAFF_BANK_FIELDS.find(key=>key===field);
  const next=row.status==="APPROVED"&&bankField?normalizeStaffBankValue(bankField,value):validateDossierField(field,value),before=row.current[field];
  if(JSON.stringify(before)===JSON.stringify(next))return structuredClone(row);
  const version=row.version+1,current={...row.current,[field]:next} as DossierFields;
  const updated:DossierSnapshot={...row,version,current,changes:[...row.changes,{field,version,before:structuredClone(before),after:structuredClone(next),actor:"M1 Manager · Mẫu",at:new Date(Date.parse(row.submittedAt)+version*60000).toISOString()}]};
  records.set(id,updated);return structuredClone(updated);
 }};
}
export type StaffDossierInlineM1Fixture=ReturnType<typeof createStaffDossierInlineM1Fixture>;
