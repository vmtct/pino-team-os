/** PAP-2942 M1B fictional projection only. No fixture IDs are sent to Core. */
import type {BoRecord} from "@/lib/bo-registration";
import type {BoBillSummary,BoLearnerSubscription} from "@/lib/bo-model";
import {reviewId as id,REVIEW_SUB_ID} from "./bills-review-admission";
import type {BillRow} from "./schema";
import type {BillRelation,BillRelations} from "./issued-bill-provider";
const date="2026-12-20T00:00:00.000Z";
export const reviewStudent:BoRecord={id:id(2),name:"Học viên mẫu A",status:"ACTIVE",birthYear:2016,paths:"Mỹ thuật"};
export const reviewParent:BoRecord={id:id(3),name:"Phụ huynh mẫu A",maskedContact:"•••• 0123",studentCount:1,centers:"Cơ sở mẫu"};
export const reviewSubscription:BoLearnerSubscription={id:REVIEW_SUB_ID,studentProfileId:reviewStudent.id,pathProgramId:id(5),pathDisplayName:"Mỹ thuật",lifecycle:"ACTIVE",serviceStartsOn:"2026-12-20",contractualStartsOn:"2026-12-20",contractualEndsOn:"2027-03-14",productPlanId:id(6),termWeeks:12,weeklyCommitment:2,predecessorSubscriptionId:null,transitionType:null,commercialReference:"bill:"+id(7),completedAt:null,version:1,historicalBalance:null,effectiveAvailableUnits:null};
export const reviewSubRecord:BoRecord={id:reviewSubscription.id,name:reviewStudent.name,path:reviewSubscription.pathDisplayName,status:reviewSubscription.lifecycle,weekly:2,termWeeks:12,start:reviewSubscription.serviceStartsOn,end:reviewSubscription.contractualEndsOn};
export const reviewSummary:BoBillSummary={bill:{id:id(7),payerParentUserId:reviewParent.id,currency:"VND",billDiscountMinor:0,dueOn:null,campaignReference:null,voidedAt:null,createdAt:date,updatedAt:date,version:1},items:[{id:id(8),billId:id(7),productPlanId:id(6),studentProfileId:reviewStudent.id,subscriptionId:reviewSubscription.id,quantity:1,unitPriceMinor:3900000,discountAmountMinor:0,descriptionSnapshot:"Mỹ thuật · 12 tuần",createdAt:date}],specialtyItems:[],transactions:[],grossAmountMinor:3900000,itemDiscountMinor:0,netAmountMinor:3900000,collectedAmountMinor:0,balanceMinor:3900000,paymentState:"OPEN",isOverdue:false};
const common={center:"Cơ sở mẫu",createdAt:date,createdBy:null,updatedAt:date,updatedBy:null,due:null,note:null,latestPaymentAt:null};
export const reviewOrigins:Readonly<Record<string,"INDEPENDENT_SALE"|"ISSUED_DRAFT">>={ [id(7)]:"INDEPENDENT_SALE",[id(9)]:"ISSUED_DRAFT",[id(10)]:"INDEPENDENT_SALE",[id(11)]:"ISSUED_DRAFT" };
export const reviewRows:BillRow[]=[
 {...common,id:id(7),code:"BILL-MẪU-001",status:"OPEN",parent:reviewParent.name,students:reviewStudent.name,total:3900000,subscriptionCount:1,collected:0,balance:3900000,lines:"Mỹ thuật · 12 tuần · SL 1 · 3.900.000 ₫",payments:"Chưa có giao dịch."},
 {...common,id:id(9),code:"BILL-MẪU-002",status:"PARTIALLY_PAID",parent:"Đã ẩn",students:"Đã ẩn",total:5400000,subscriptionCount:1,collected:2000000,balance:3400000,latestPaymentAt:date,lines:"Không có quyền xem quan hệ",payments:"Đã thu 2.000.000 ₫"},
 {...common,id:id(10),code:"BILL-MẪU-003",status:"PAID",parent:"Đã ẩn",students:"Đã ẩn",total:1200000,subscriptionCount:1,collected:1200000,balance:0,latestPaymentAt:date,lines:"Không có quyền xem quan hệ",payments:"Đã thu 1.200.000 ₫"},
 {...common,id:id(11),code:"BILL-MẪU-004",status:"VOID",parent:"Đã ẩn",students:"Đã ẩn",total:1200000,subscriptionCount:1,collected:0,balance:0,lines:"Không có quyền xem quan hệ",payments:"Bill đã hủy."}
];
export function reviewRelations(billId:string):BillRelations|undefined{
 if(billId!==reviewSummary.bill.id)return undefined;
 return {parent:[{label:reviewParent.name,target:{kind:"parent",id:reviewParent.id,label:reviewParent.name}}],students:[{label:reviewStudent.name,target:{kind:"student",id:reviewStudent.id,label:reviewStudent.name}}],lines:[{label:reviewRows[0]!.lines!,target:{kind:"subscription",id:reviewSubscription.id,studentId:reviewStudent.id,label:"Mỹ thuật · 12 tuần"}}]};
}
export function reviewTarget(target:BillRelation):BoRecord|undefined{return target.kind==="parent"&&target.id===reviewParent.id?reviewParent:target.kind==="student"&&target.id===reviewStudent.id?reviewStudent:target.kind==="subscription"&&target.id===reviewSubscription.id&&target.studentId===reviewStudent.id?reviewSubRecord:undefined}
