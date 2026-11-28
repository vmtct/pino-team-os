import {createStaffRegistrationM1Service,STAFF_DOSSIER_MOCK_ID} from "./staff-registration-m1-service";
import {projectStaffHoDecision,type StaffHoDecisionReadback} from "./staff-ho-decision-readback";
import type {StaffDossierReviewPort,StaffDossierReviewReceipt,StaffDossierReviewRow,StaffDossierSubmission} from "./staff-dossier-review";
function samplePhoto(side:"front"|"back") {
 const title=side==="front"?"MAT TRUOC":"MAT SAU";
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="560" height="350"><rect width="560" height="350" rx="22" fill="#edf2f8"/><rect x="22" y="22" width="516" height="306" rx="14" fill="none" stroke="#546680" stroke-width="2"/><text x="280" y="105" text-anchor="middle" font-family="sans-serif" font-size="26" fill="#25354c">CCCD - '+title+'</text><text x="280" y="191" text-anchor="middle" font-family="sans-serif" font-size="38" font-weight="bold" fill="#6c3340">DU LIEU MAU</text><text x="280" y="257" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#25354c">PINO STAGING</text></svg>';
 return {fileName:"cccd-mau-"+side+".svg",src:"data:image/svg+xml,"+encodeURIComponent(svg)};
}
/** PAP-2411: BO reviews documents only; HO finalization is not emulated as an Access grant. */
export function createStaffDossierM1Fixture({completeDocuments=true,readHoDecision}:{completeDocuments?:boolean;readHoDecision?:(receipt:StaffDossierReviewReceipt)=>Promise<StaffHoDecisionReadback|null>}={}){
 const base=createStaffRegistrationM1Service({completeDocuments,dossierOnly:true});
 const centerId="STAFF-MOCK-CENTER";
 const submission:StaffDossierSubmission={
  legalName:"Ứng viên mẫu PINO",dateOfBirth:"2000-05-20",currentAddress:"Địa chỉ mẫu, Cần Thơ",
  governmentIdNumber:"000000000000",bankName:"Vietcombank",bankAccountNumber:"0000000000",
  bankAccountHolder:"UNG VIEN MAU PINO",bankBranch:"Chi nhánh mẫu Cần Thơ",confirmAccuracy:true,
  governmentIdFront:completeDocuments?samplePhoto("front"):null,
  governmentIdBack:completeDocuments?samplePhoto("back"):null,
 };
 const pendingAudit=(row:StaffDossierReviewRow):StaffDossierReviewRow=>({...row,mobile:"0000000000",submission,createdAt:row.submittedAt,createdBy:"M1 Applicant",updatedAt:row.submittedAt,updatedBy:"M1 Applicant"});
 const reviewedAudit={updatedAt:"2026-11-26T08:05:00.000Z",updatedBy:"M1 BO Reviewer"};
 let reviewed:StaffDossierReviewReceipt|null=null,terminalRow:StaffDossierReviewRow|null=null,busy=false;
 const receipts=new Map<string,{fingerprint:string;receipt:StaffDossierReviewReceipt}>();
 const dossierReview:StaffDossierReviewPort={centerId,centerName:"C\u1ea7n Th\u01a1 (M1)",list:async()=>{if(terminalRow?.reviewStage==="REVIEWED_FOR_HO"&&reviewed&&readHoDecision){const expected=terminalRow,receipt=structuredClone(reviewed),decision=await readHoDecision(receipt);if(terminalRow===expected&&decision)terminalRow={...projectStaffHoDecision(expected,receipt,decision),updatedAt:null,updatedBy:null};}return terminalRow?[structuredClone(terminalRow)]:(await base.staffRegistrationRequests()).map(pendingAudit);},submit:async(id,version,center,key)=>{
  const fingerprint=JSON.stringify([id,version,center]);
  const prior=receipts.get(key);
  if(prior){if(prior.fingerprint!==fingerprint)throw Error("Conflicting fixture receipt");return structuredClone(prior.receipt);}
  if(busy||terminalRow||id!==STAFF_DOSSIER_MOCK_ID||center!==centerId||!key.trim())throw Error("Invalid dossier review");
  busy=true;
  try {
   const row=(await base.staffRegistrationRequests()).find(r=>r.id===id);
   if(!row||row.version!==version||!row.documents.front||!row.documents.back)throw Error("Invalid dossier review");
   reviewed={registrationRequestId:id,centerId,status:"REVIEWED_FOR_HO",reviewedVersion:version,reviewedBy:"M1 BO Reviewer"};
   terminalRow={...pendingAudit(row),...reviewedAudit,reviewStage:"REVIEWED_FOR_HO",reviewedVersion:version,reviewedBy:"M1 BO Reviewer"};
   receipts.set(key,{fingerprint,receipt:reviewed});
   return structuredClone(reviewed);
  }finally{busy=false;}
 }};
 return {dossierReview,service:{...base,staffRegistrationRequests:async()=>reviewed?[]:base.staffRegistrationRequests(),approveStaffRegistration:async()=>{throw Error("HO finalization is not a BO command");},rejectStaffRegistration:async(...args:Parameters<typeof base.rejectStaffRegistration>)=>{
  if(reviewed||busy)throw Error("Dossier already reviewed or busy");
  busy=true;
  try {
   const [id,reason]=args;
   const row=(await base.staffRegistrationRequests()).find(r=>r.id===id);
   const result=await base.rejectStaffRegistration(...args);
   if(row)terminalRow={...pendingAudit(row),...reviewedAudit,reviewStage:"REJECTED",reviewedVersion:row.version,reviewedBy:"M1 BO Reviewer",rejectReason:reason.trim()};
   return result;
  }finally{busy=false;}
 }},readback:()=>structuredClone(reviewed)};
}
