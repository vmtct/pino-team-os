"use client";
/** PAP-2537: same native bank field renderer for live authorized corrections and isolated M1 review. No transport here. */
import { PropertySections,type PropertyField,type PropertyValue,type PropertyCommitResult } from "@pino/design-system/react";
import { STAFF_BANK_FIELDS,type StaffBankField,type StaffBankValues } from "@/lib/staff-current-bank-contract";
import { VIETNAM_REGISTRATION_BANKS } from "@/lib/vietnam-registration-banks";
const labels:Record<StaffBankField,string>={bankName:"Ng\u00e2n h\u00e0ng",bankAccountNumber:"S\u1ed1 t\u00e0i kho\u1ea3n",bankAccountHolder:"T\u00ean ch\u1ee7 t\u00e0i kho\u1ea3n",bankBranch:"Chi nh\u00e1nh"};
function bankFields():PropertyField[]{
  return STAFF_BANK_FIELDS.map(field=>{
    if(field!=="bankName")return {key:field,label:labels[field],type:"text"};
    const options=VIETNAM_REGISTRATION_BANKS.map(bank=>({value:bank.name,label:bank.label}));
    return {key:field,label:labels[field],type:"select",options};
  });
}

type Props={recordKey:string;values:StaffBankValues;canEdit:(key:string)=>boolean;onCommit:(key:string,value:PropertyValue,options:{signal:AbortSignal})=>Promise<PropertyCommitResult>};
export function StaffCurrentBankFields({recordKey,values,canEdit,onCommit}:Props){
 return <PropertySections recordKey={recordKey} fields={bankFields()} values={values} sections={[{id:"staff-current-bank",label:"Thông tin ngân hàng hiện tại",fields:STAFF_BANK_FIELDS}]} variant="detail" surface="bo" canEdit={canEdit} onCommit={onCommit} onSaved={()=>{}}/>;
}
