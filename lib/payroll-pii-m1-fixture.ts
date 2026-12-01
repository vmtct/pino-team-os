/** PAP-2481 / PLT-PERSON: isolated fictional Payroll read boundary, never a permission grant. */
import type {periodApi,BoPayPeriodRead,PeriodStaffPage,SettlementPreview} from "./bo-payroll-period-api";
import type {IncomePage} from "./bo-payroll-income-read";
import type {BoStaffCompensationEntry} from "./bo-model";

export const PAYROLL_PII_CENTER="00000000-0000-7000-8000-000000248101";
export const PAYROLL_PII_PERIOD="00000000-0000-7000-8000-000000248102";
export const PAYROLL_PII_STAFF="00000000-0000-7000-8000-000000248103";
export const PAYROLL_PII_RATE="00000000-0000-7000-8000-000000248104";
export const PAYROLL_PII_DAY="2026-11-20";
const settlement="00000000-0000-7000-8000-000000248105";
const stamp="2026-11-21T00:00:00Z";
export type PayrollPiiReviewPort={
 readonly stageCenterId?:string;
 periodApi:Pick<typeof periodApi,"list"|"get"|"staff"|"history"|"incomeHistory"|"preview">;
 staffRole:(centerId:string,staffId:string)=>Promise<{id:string;roleLabel:string}>;
 compensation:(staffId:string,centerId:string)=>Promise<BoStaffCompensationEntry[]>;
};
export function isLocalPayrollPiiReview(origin:string,path:string,search:string,hash:string,frameOrigin:string){
 if(!["http://desktop-isrdren:8800","http://desktop-isrdren.tail3ee007.ts.net:8800"].includes(origin)||path!=="/bo/payroll-periods"||hash||frameOrigin!=="null")return false;
 return search===""||search==="?record=PAYROLL-PII-MOCK-001";
}
export function assertPayrollPiiLocalRoute(centerId:string,periodId?:string,staffId?:string){
 if(typeof window==="undefined"||!isLocalPayrollPiiReview(location.origin,location.pathname,location.search,location.hash,self.origin)||centerId!==PAYROLL_PII_CENTER||(periodId!==undefined&&periodId!==PAYROLL_PII_PERIOD)||(staffId!==undefined&&staffId!==PAYROLL_PII_STAFF))throw Error("Local synthetic Payroll review only");
}
export type PayrollPiiStageProof={centerId:string;verifyRead:()=>Promise<boolean>};
const stageUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isPayrollPiiStageLocation(origin:string,path:string,search:string,hash:string,selectedCenter?:string){
 if(origin!=="https://bo.staging.pinohouse.art"||path!=="/bo/payroll-periods"||hash||(selectedCenter!==undefined&&!stageUuid.test(selectedCenter)))return false;
 const q=new URLSearchParams(search),keys=["centerId","record","tab","incomeStaff","incomeDrawer","incomeDay","fromSettlement"];
 if([...q.keys()].some(k=>!keys.includes(k)||q.getAll(k).length!==1))return false;
 if(q.has("centerId")&&(!stageUuid.test(q.get("centerId")??"")||(selectedCenter&&q.get("centerId")!==selectedCenter)))return false;
 if(q.has("record")&&q.get("record")!==PAYROLL_PII_PERIOD)return false;
 if((q.has("incomeStaff")&&q.get("incomeStaff")!==PAYROLL_PII_STAFF)||(q.has("incomeDrawer")&&q.get("incomeDrawer")!==PAYROLL_PII_STAFF))return false;
 if((q.has("incomeDay")&&q.get("incomeDay")!==PAYROLL_PII_DAY)||(q.has("fromSettlement")&&q.get("fromSettlement")!=="1"))return false;
 if(!q.has("record")&&[...q.keys()].some(k=>k!=="centerId"))return false;
 if(q.has("incomeStaff")&&q.has("incomeDrawer"))return false;
 if(q.has("incomeDrawer")&&(q.get("tab")!=="settlements"||q.has("incomeDay")||q.has("fromSettlement")))return false;
 if((q.has("incomeDay")&&!q.has("incomeStaff"))||(q.has("fromSettlement")&&!q.has("incomeDay")))return false;
 const tab=q.get("tab");
 return !q.has("tab")||Boolean(tab&&(q.has("incomeStaff")?["overview","specialized","history"]:["overview","settlements","history"]).includes(tab));
}
export function assertPayrollPiiReviewRoute(port:PayrollPiiReviewPort,centerId:string,periodId?:string,staffId?:string){
 if(!port.stageCenterId){assertPayrollPiiLocalRoute(centerId,periodId,staffId);return;}
 if(typeof window==="undefined"||port.stageCenterId!==centerId||!isPayrollPiiStageLocation(location.origin,location.pathname,location.search,location.hash,centerId)||(periodId!==undefined&&periodId!==PAYROLL_PII_PERIOD)||(staffId!==undefined&&staffId!==PAYROLL_PII_STAFF))throw Error("Scoped synthetic Payroll Staging review only");
}
export function createPayrollPiiM1Fixture(privateRead:"allowed"|"denied"="allowed",stage?:PayrollPiiStageProof):PayrollPiiReviewPort{
 const C=stage?.centerId??PAYROLL_PII_CENTER;
 if(stage&&!stageUuid.test(C))throw Error("Invalid Staging Center");
 async function scope(centerId:string,periodId=PAYROLL_PII_PERIOD,staffId=PAYROLL_PII_STAFF,offset=0){
  if(centerId!==C||periodId!==PAYROLL_PII_PERIOD||staffId!==PAYROLL_PII_STAFF||offset!==0)throw Error("Synthetic Payroll scope mismatch");
  return stage?await stage.verifyRead():true;
 }
 const period:BoPayPeriodRead={id:PAYROLL_PII_PERIOD,centerId:C,name:"Lương tháng 11 - Cần Thơ · Mẫu",startDate:"2026-11-01",endDate:"2026-11-30",status:"ACTIVE",version:1,dateLocked:true,createdAt:stamp,updatedAt:null,createdBy:null,updatedBy:null,canEdit:false,canCancel:false};
 const preview:SettlementPreview={centerId:C,periodId:PAYROLL_PII_PERIOD,periodVersion:1,periodStartDate:period.startDate,periodEndDate:period.endDate,staffMemberId:PAYROLL_PII_STAFF,amountMinor:36000,adjustmentsMinor:0,extraTimeMinor:0,days:[{workDate:PAYROLL_PII_DAY,status:"READY",paidMinutes:60,amountMinor:36000,base:{centerId:C,staffMemberId:PAYROLL_PII_STAFF,workDate:PAYROLL_PII_DAY,hourlyRateMinor:36000,rateEntryId:PAYROLL_PII_RATE,rateVersion:1,assignmentIds:[],sessionIds:[]}}],adjustments:[],extraTimeDecisions:[],warnings:[],sourceFingerprint:"PAP2481-SYNTHETIC-FROZEN"};
 const capabilities={centerId:C,canManageSettlement:false,canReviewExtraTime:false};
 const rollup:PeriodStaffPage={period,rows:[{staffMemberId:PAYROLL_PII_STAFF,staffName:"Nhân sự mẫu",status:"FINALIZED",amountMinor:36000,provisionalAmountMinor:null,warnings:[],preview,settlementId:settlement,hasTimekeepingEvidence:true}],totalStaffCount:1,staffWithWorkEvidenceCount:1,limit:25,offset:0,nextOffset:null,totalsScope:"FULL_PERIOD",periodTotals:{knownMinor:36000,draftMinor:0,finalizedMinor:36000,paidMinor:0,pendingProvisionalMinor:0,draftCount:0,pendingCount:0,finalizedCount:1,paidCount:0,archivedUnavailableCount:0,hasPending:false,hasUnavailable:false},asOf:stamp,financialCapabilities:capabilities};
 const income:IncomePage={centerId:C,staffMemberId:PAYROLL_PII_STAFF,anchorPeriodId:PAYROLL_PII_PERIOD,current:{period,staff:rollup.rows[0]!},rows:[],offset:0,nextOffset:null,financialCapabilities:capabilities};
 const rate:BoStaffCompensationEntry={id:PAYROLL_PII_RATE,staffMemberId:PAYROLL_PII_STAFF,effectiveFrom:"2026-11-01",periodUntilExclusive:null,state:"CURRENT",amountMinor:36000,currency:"VND",note:null,version:1,updatedAt:stamp};
 const clone=<T,>(value:T):T=>structuredClone(value);
 return {
  ...(stage?{stageCenterId:C}:{}),periodApi:{
   async list(centerId,offset=0){await scope(centerId,PAYROLL_PII_PERIOD,PAYROLL_PII_STAFF,offset);return {data:{data:[clone(period)],total:1,nextOffset:null,centerId,canCreate:false}};},
   async get(centerId,id){await scope(centerId,id);return {data:clone(period)};},
   async staff(centerId,id,offset=0){await scope(centerId,id,PAYROLL_PII_STAFF,offset);return {data:clone(rollup)};},
   async history(centerId,id,offset=0){await scope(centerId,id,PAYROLL_PII_STAFF,offset);return {data:{centerId,periodId:id,offset:0,nextOffset:null,events:[]}};},
   async incomeHistory(centerId,id,staffId,offset=0){await scope(centerId,id,staffId,offset);return {data:clone(income)};},
   async preview(){throw Error("Synthetic finalized Payroll is read-only");},
  },
  async staffRole(centerId,staffId){await scope(centerId,PAYROLL_PII_PERIOD,staffId);return {id:staffId,roleLabel:"Nhân viên mẫu"};},
  async compensation(staffId,centerId){const allowed=await scope(centerId,PAYROLL_PII_PERIOD,staffId);if(!allowed||privateRead!=="allowed")throw Error("Synthetic private rate denied");return [clone(rate)];}
 };
}
