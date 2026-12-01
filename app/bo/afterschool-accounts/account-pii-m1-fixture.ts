/** PAP-2479 / PLT-PERSON — fictional read-only account display, never credentials. */
import type {BoRecord} from "@/lib/bo-registration";
export const ACCOUNT_MOCK_CENTER="ACCOUNT-PII-MOCK-CENTER",ACCOUNT_MOCK_SEED="ACCOUNT-PII-MOCK-001";
export function isLocalAccountPiiReview(origin:string,path:string,search:string,hash:string,frameOrigin:string){
 return ["http://desktop-isrdren:8800","http://desktop-isrdren.tail3ee007.ts.net:8800"].includes(origin)&&path==="/bo/afterschool-accounts"&&!search&&!hash&&frameOrigin==="null";
}
export type AccountPiiStageScope={centerId:string;canOpenPicker:boolean};
export function isAccountPiiStageLocation(origin:string,path:string,search:string,hash:string,centerId:string){
 return origin==="https://bo.staging.pinohouse.art"&&path==="/bo/afterschool-accounts"&&!search&&!hash&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(centerId);
}
export function accountPiiM1Page(centerId:string):{rows:BoRecord[];next:null}{
 if(centerId!==ACCOUNT_MOCK_CENTER)throw Error("Synthetic Center required");
 return {rows:[{id:ACCOUNT_MOCK_SEED,name:"Nguyễn Phụ Huynh Mẫu",maskedPhone:"+84000000000",center:"Cần Thơ · Mẫu",lastLoginAt:null,pinStatus:"Đã kích hoạt",temporaryPinExpiresAt:null,createdAt:null,createdBy:null,updatedAt:null,updatedBy:null}],next:null};
}

/** A separate eligible fictional Person, not the already-active account row. */
export const ACCOUNT_PICKER_MOCK_ID="ACCOUNT-PICKER-MOCK-001";
export function accountPiiM1Picker(centerId:string) {
 if(centerId!==ACCOUNT_MOCK_CENTER)throw Error("Synthetic Center required");
 return [{personId:ACCOUNT_PICKER_MOCK_ID,displayName:"Người dùng mẫu chưa kích hoạt",mobileLastFour:null,roles:["Parent"],mobile:"+84000000001"}];
}
export function accountPiiM1PickerPhone(centerId:string,personId:string):string|null{
 return accountPiiM1Picker(centerId).find(p=>p.personId===personId)?.mobile??null;
}