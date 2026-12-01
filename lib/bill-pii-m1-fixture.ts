/** PAP-2477 / PLT-PERSON — one fictional bill only, never a runtime decoder or grant. */
import {projectBillTable} from "@/app/bo/bills/schema";
import {billRow} from "@/app/ho/billing/bills/schema";
import type {BillTableItem} from "./bo-bill-table-contract";
import type {HoBill} from "./ho-bills-contract";

export const BILL_PII_MOCK_ID="BILL-PII-MOCK-001";
export const BILL_PII_MOCK_CENTER="BILL-PII-MOCK-CENTER";
const payer={id:"PARENT-MOCK-001",label:"Nguyễn Phụ Huynh Mẫu"} as const;
const student={id:"STUDENT-MOCK-001",label:"Học viên mẫu"} as const;
const created="2026-11-20T08:00:00.000Z",paid="2026-11-21T08:00:00.000Z",total=1200000;
const redacted=()=>({state:"REDACTED" as const,label:null});
export function isLocalBillPiiReview(origin:string,path:string,search:string,hash:string,frameOrigin:string){
 if(!["http://desktop-isrdren:8800","http://desktop-isrdren.tail3ee007.ts.net:8800"].includes(origin)||!["/bo/bills","/ho/billing/bills"].includes(path)||hash||frameOrigin!=="null")return false;
 const q=new URLSearchParams(search);
 return [...q.keys()].every(k=>k==="record")&&q.getAll("record").length<=1&&(!q.has("record")||q.get("record")===BILL_PII_MOCK_ID);
}
export function createBillPiiM1Fixture(){
 const table:BillTableItem={draftId:BILL_PII_MOCK_ID,billId:BILL_PII_MOCK_ID,centerId:BILL_PII_MOCK_CENTER,billCode:null,billCodeState:"UNAVAILABLE",payerParentUserId:payer.id,payerDisplay:redacted(),distinctStudentCount:1,students:[{studentProfileId:student.id,display:redacted()}],studentsTruncated:false,subscriptionLineCount:1,currency:"VND",financialSource:"ISSUED_LEDGER",financialState:"AVAILABLE",netAmountMinor:total,collectedAmountMinor:total,balanceMinor:0,status:"PAID",latestConfirmedPaymentAt:paid,createdAt:created,creationSource:"BILL_DRAFT",freshness:{draftVersion:1,billVersion:1,transactionCount:1,transactionVersionSum:1,updatedAt:paid}};
 const bill:HoBill={bill:{id:BILL_PII_MOCK_ID,payerParentUserId:payer.id,currency:"VND",billDiscountMinor:0,dueOn:null,campaignReference:null,voidedAt:null,createdAt:created,updatedAt:paid,version:1},items:[{id:"BILL-PII-MOCK-LINE-001",billId:BILL_PII_MOCK_ID,studentProfileId:student.id,subscriptionId:"SUBSCRIPTION-MOCK-001",productPlanId:"PRODUCT-PLAN-MOCK-001",quantity:1,unitPriceMinor:total,discountAmountMinor:0,descriptionSnapshot:"Gói học mẫu",createdAt:created}],transactions:[{id:"BILL-PII-MOCK-PAYMENT-001",billId:BILL_PII_MOCK_ID,transactionKind:"PAYMENT",amountMinor:total,occurredAt:paid,method:"CASH",reference:null,note:null,status:"CONFIRMED",createdAt:paid,updatedAt:paid,version:1}],specialtyItems:[],walkinItems:[],grossAmountMinor:total,itemDiscountMinor:0,netAmountMinor:total,collectedAmountMinor:total,balanceMinor:0,paymentState:"PAID",isOverdue:false,history:[]};
 // The current runtime projectors remain redacted. The explicit fictional relation
 // is supplied only by this isolated M1 data boundary, never inferred from a live ID.
 const bo={...projectBillTable(table),parent:payer.label,students:student.label,center:"Cần Thơ · Mẫu",lines:student.label+" · Gói học mẫu · SL 1",payments:"Đã thu: 1.200.000 ₫ · Còn lại: 0 ₫"};
 const ho={...billRow(bill),payer:payer.label,students:student.label,center:"Cần Thơ · Mẫu"};
 return {bill,table,bo,ho,studentLabel:(id:string)=>id===student.id?student.label:null};
}