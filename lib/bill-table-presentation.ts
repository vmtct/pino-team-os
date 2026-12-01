// PAP-1526 / PAP-1422 · PAP-1362 (PLT-BILL-HO). Scoped linked identity display only.
export const maskedBillIdentity = "Đã ẩn";
export const unavailableBillCode = "Chưa có mã";

/** Read the existing authorized ledger only; refunds and voids are not collections. */
export function latestBillPayment(transactions: readonly {
  transactionKind: string; status: string; occurredAt: string;
}[]): string | null {
  let latest: string | null = null;
  for (const t of transactions) {
    if (t.transactionKind !== "PAYMENT" || t.status !== "CONFIRMED") continue;
    if (!Number.isFinite(Date.parse(t.occurredAt))) throw Error("Ngày thanh toán không hợp lệ.");
    const at = new Date(t.occurredAt).toISOString();
    if (latest === null || at > latest) latest = at;
  }
  return latest;
}

export type BillLinkedDisplay={state:"REDACTED";label:null}|{state:"AVAILABLE";label:string};
export function billLinkedLabel(display:BillLinkedDisplay):string{
 return display.state==="AVAILABLE"?display.label:maskedBillIdentity;
}

export type BillLinkedIdentity={
 draftId:string;billId:string|null;centerId:string;payerParentUserId:string;
 draftVersion:number;billVersion:number|null;payerDisplay:BillLinkedDisplay;
 students:{studentProfileId:string;display:BillLinkedDisplay}[];
 studentsTruncated:false;distinctStudentCount:number;
};
export type ExpectedBillIdentity={
 billId:string|null;billVersion:number|null;payerParentUserId:string;
 studentProfileIds:readonly string[];draftId?:string;draftVersion?:number;centerId?:string;
};
const linkedObject=(v:unknown):Record<string,unknown>|null=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
const linkedId=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const linkedVersion=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0;
export function parseBillLinkedDisplay(value:unknown):BillLinkedDisplay|null{
 const v=linkedObject(value);
 if(v?.state==="REDACTED"&&v.label===null)return {state:"REDACTED",label:null};
 if(v?.state==="AVAILABLE"&&typeof v.label==="string"&&v.label.trim()&&![...v.label].some(c=>{const n=c.charCodeAt(0);return n<32||n===127;}))return {state:"AVAILABLE",label:v.label};
 return null;
}
/** The authenticated response is the authority; verify the same record and versions
 * before projecting labels, and never use a previous list response for detail. */
export function parseBillLinkedIdentity(value:unknown,expected:ExpectedBillIdentity):BillLinkedIdentity|null{
 const r=linkedObject(value),wanted=new Set(expected.studentProfileIds);
 if(!r||!linkedId(r.draftId)||!linkedId(r.centerId)||!linkedId(r.payerParentUserId)||
    !linkedVersion(r.draftVersion)||r.billId!==expected.billId||r.billVersion!==expected.billVersion||
    (r.billId===null?r.billVersion!==null:!linkedId(r.billId)||!linkedVersion(r.billVersion))||
    r.payerParentUserId!==expected.payerParentUserId||
    (expected.draftId!==undefined&&r.draftId!==expected.draftId)||
    (expected.centerId!==undefined&&r.centerId!==expected.centerId)||
    (expected.draftVersion!==undefined&&r.draftVersion!==expected.draftVersion)||
    r.studentsTruncated!==false||wanted.size>100||[...wanted].some(s=>!linkedId(s))||
    !Array.isArray(r.students)||r.students.length!==wanted.size||r.distinctStudentCount!==wanted.size)return null;
 const payerDisplay=parseBillLinkedDisplay(r.payerDisplay);
 if(!payerDisplay)return null;
 const students:BillLinkedIdentity["students"]=[],seen=new Set<string>();
 for(const raw of r.students as unknown[]){
  const s=linkedObject(raw),display=parseBillLinkedDisplay(s?.display);
  if(!s||!linkedId(s.studentProfileId)||!wanted.has(s.studentProfileId)||seen.has(s.studentProfileId)||!display)return null;
  seen.add(s.studentProfileId);students.push({studentProfileId:s.studentProfileId,display});
 }
 return {draftId:r.draftId,billId:expected.billId,centerId:r.centerId,payerParentUserId:r.payerParentUserId,
  draftVersion:r.draftVersion,billVersion:expected.billVersion,payerDisplay,students,studentsTruncated:false,distinctStudentCount:wanted.size};
}
export function billLinkedNames(identity:BillLinkedIdentity|null|undefined):{payer:string;students:string}{
 return {payer:identity?billLinkedLabel(identity.payerDisplay):maskedBillIdentity,
  students:identity?.students.map(s=>billLinkedLabel(s.display)).join(", ")||maskedBillIdentity};
}
