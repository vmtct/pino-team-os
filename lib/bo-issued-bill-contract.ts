// PAP-2942 / PAP-2806 — versioned BO issued Bill contract, never fabricate a Draft ID.
import {BoApiError} from "./bo-api-error";
import {parseBillLinkedDisplay} from "./bill-table-presentation";
import {billTableCursor,billTableQuery} from "./bo-bill-table-contract";
const id=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const count=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
const time=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const object=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const invalid=():never=>{throw new BoApiError(502,"Invalid Center-bound issued Bill response",null);};
export const issuedBillRoot="/api/bo/billing/issued-bill-table";
export const subscriptionBillsRoot="/api/bo/billing/subscription-bills";
export type IssuedBillTarget={kind:"list"|"exact"|"reverse";centerId:string;recordId?:string};
export function issuedBillTarget(path:string):IssuedBillTarget|null{
 const table=/^\/api\/bo\/billing\/issued-bill-table\/center\/([^/]+)(?:\/bill\/([^/]+))?$/.exec(path);
 if(table&&id(table[1])&&(table[2]===undefined||id(table[2])))return {kind:table[2]?"exact":"list",centerId:table[1],recordId:table[2]};
 const reverse=/^\/api\/bo\/billing\/subscription-bills\/center\/([^/]+)\/subscription\/([^/]+)$/.exec(path);
 return reverse&&id(reverse[1])&&id(reverse[2])?{kind:"reverse",centerId:reverse[1],recordId:reverse[2]}:null;
}
export const issuedBillCursor=(v:unknown):v is string=>billTableCursor(v)&&v.startsWith("ISSUED~");
export function issuedBillQuery(params:URLSearchParams,target:IssuedBillTarget){
 if(target.kind!=="list")return params.size===1&&params.getAll("centerId").length===1&&params.get("centerId")===target.centerId?{limit:1,after:null}:null;
 const q=billTableQuery(params,target.centerId);
 return q&&(q.after===null||issuedBillCursor(q.after))?q:null;
}
export function parseIssuedBillRow(raw:unknown,center:string,expectedBill?:string){
 const r=object(raw),f=object(r.freshness),payerDisplay=parseBillLinkedDisplay(r.payerDisplay),sale=r.creationSource==="INDEPENDENT_SALE";
 if(!id(center)||r.centerId!==center||!id(r.billId)||(expectedBill!==undefined&&r.billId!==expectedBill)||
  !id(r.payerParentUserId)||!payerDisplay||r.billCode!==null||r.billCodeState!=="UNAVAILABLE"||
  (sale?r.draftId!==null||f.draftVersion!==null:r.creationSource!=="BILL_DRAFT"||!id(r.draftId)||!count(f.draftVersion)||f.draftVersion<1)||
  r.currency!=="VND"||r.financialSource!=="ISSUED_LEDGER"||r.financialState!=="AVAILABLE"||
  !count(r.netAmountMinor)||!count(r.collectedAmountMinor)||!count(r.balanceMinor)||r.collectedAmountMinor>r.netAmountMinor||r.balanceMinor!==r.netAmountMinor-r.collectedAmountMinor||
  typeof r.status!=="string"||!["OPEN","PAID","PARTIALLY_PAID","VOID"].includes(r.status)||
  (["OPEN","VOID"].includes(r.status)&&r.collectedAmountMinor!==0)||(r.status==="PAID"&&(r.netAmountMinor===0||r.balanceMinor!==0))||
  (r.status==="PARTIALLY_PAID"&&(r.collectedAmountMinor===0||r.balanceMinor===0))||
  !count(r.subscriptionLineCount)||r.subscriptionLineCount<1||!count(r.distinctStudentCount)||r.distinctStudentCount<1||r.distinctStudentCount>r.subscriptionLineCount||
  !Array.isArray(r.students)||r.students.length!==Math.min(100,r.distinctStudentCount)||r.studentsTruncated!==(r.distinctStudentCount>100)||
  !time(r.createdAt)||!time(f.updatedAt)||f.updatedAt<r.createdAt||!count(f.billVersion)||f.billVersion<1||
  !count(f.transactionCount)||!count(f.transactionVersionSum)||f.transactionVersionSum<f.transactionCount||
  (f.transactionCount===0&&f.transactionVersionSum!==0)||!(r.latestConfirmedPaymentAt===null||time(r.latestConfirmedPaymentAt))||
  (r.latestConfirmedPaymentAt!==null&&f.transactionCount===0)||(r.collectedAmountMinor>0&&r.latestConfirmedPaymentAt===null))return invalid();
 const students=r.students.map(row=>{const s=object(row),display=parseBillLinkedDisplay(s.display);if(!id(s.studentProfileId)||!display)return invalid();return {studentProfileId:s.studentProfileId,display};});
 if(new Set(students.map(s=>s.studentProfileId)).size!==students.length)return invalid();
 return {billId:r.billId,draftId:r.draftId as string|null,centerId:center,billCode:null,billCodeState:"UNAVAILABLE" as const,
  creationSource:r.creationSource as "BILL_DRAFT"|"INDEPENDENT_SALE",payerParentUserId:r.payerParentUserId,payerDisplay,
  students,distinctStudentCount:r.distinctStudentCount,studentsTruncated:r.studentsTruncated as boolean,subscriptionLineCount:r.subscriptionLineCount,
  currency:"VND" as const,financialSource:"ISSUED_LEDGER" as const,financialState:"AVAILABLE" as const,
  netAmountMinor:r.netAmountMinor,collectedAmountMinor:r.collectedAmountMinor,balanceMinor:r.balanceMinor,status:r.status as "OPEN"|"PAID"|"PARTIALLY_PAID"|"VOID",
  latestConfirmedPaymentAt:r.latestConfirmedPaymentAt,createdAt:r.createdAt,
  freshness:{draftVersion:f.draftVersion as number|null,billVersion:f.billVersion,transactionCount:f.transactionCount,transactionVersionSum:f.transactionVersionSum,updatedAt:f.updatedAt}};
}
export type IssuedBillRow=ReturnType<typeof parseIssuedBillRow>;
export function parseIssuedBillPage(raw:unknown,center:string,limit:number){
 const p=object(raw);
 if(p.scopeCenterId!==center||p.coverage!=="CENTER_BOUND_ISSUED_SUBSCRIPTION_BILLS"||p.snapshot!=="SINGLE_SQL_STATEMENT"||
  typeof p.hasMore!=="boolean"||!Array.isArray(p.items)||p.items.length>limit||(p.hasMore?(!issuedBillCursor(p.nextCursor)||p.items.length!==limit):p.nextCursor!==null))return invalid();
 const items=p.items.map(item=>parseIssuedBillRow(item,center));
 if(new Set(items.map(i=>i.billId)).size!==items.length)return invalid();
 if(items.some((r,i)=>i>0&&(r.createdAt>items[i-1]!.createdAt||r.createdAt===items[i-1]!.createdAt&&r.billId>=items[i-1]!.billId)))return invalid();
 const last=items.at(-1);
 if(p.hasMore&&p.nextCursor!==("ISSUED~"+last?.createdAt+"~"+last?.billId))return invalid();
 return {scopeCenterId:center,coverage:"CENTER_BOUND_ISSUED_SUBSCRIPTION_BILLS" as const,snapshot:"SINGLE_SQL_STATEMENT" as const,items,hasMore:p.hasMore,nextCursor:p.nextCursor as string|null};
}
export function parseSubscriptionBillRelation(raw:unknown,center:string,subscription:string){
 const p=object(raw);
 if(!id(center)||!id(subscription)||p.scopeCenterId!==center||p.subscriptionId!==subscription||!Array.isArray(p.items)||p.items.length>100)return invalid();
 const items=p.items.map(row=>{
  const r=object(row);
  if(!id(r.itemId)||!id(r.billId)||r.subscriptionId!==subscription||!count(r.quantity)||r.quantity<1||
   !count(r.unitPriceMinor)||!count(r.discountAmountMinor)||!count(r.netItemAmountMinor)||
   !Number.isSafeInteger(r.quantity*r.unitPriceMinor)||r.quantity*r.unitPriceMinor-r.discountAmountMinor!==r.netItemAmountMinor||
   typeof r.descriptionSnapshot!=="string"||!r.descriptionSnapshot.trim()||r.descriptionSnapshot.length>200)return invalid();
  return {itemId:r.itemId,billId:r.billId,subscriptionId:subscription,quantity:r.quantity,unitPriceMinor:r.unitPriceMinor,
   discountAmountMinor:r.discountAmountMinor,netItemAmountMinor:r.netItemAmountMinor,descriptionSnapshot:r.descriptionSnapshot};
 });
 if(new Set(items.map(i=>i.itemId)).size!==items.length)return invalid();
 return {scopeCenterId:center,subscriptionId:subscription,items};
}
