import type {BoRecord} from "@/lib/bo-registration";
import type {decodeEvidenceList} from "@/lib/bo-timekeeping-evidence-runtime";
export type RuntimeEvidencePage=ReturnType<typeof decodeEvidenceList>;
export type RuntimeEvidenceRow=RuntimeEvidencePage["rows"][number];
export function runtimeEvidenceRecord(row:RuntimeEvidenceRow):BoRecord{
 return {id:row.id,name:row.name,workDate:row.workDate,assignment:row.assignment,checkInAt:row.checkInAt,checkOutAt:row.checkOutAt,evidence:row.checkoutEvidence?"Vào: "+row.evidence+" · Ra: "+row.checkoutEvidence.evidence:row.evidence,missingReason:row.checkoutEvidence?([row.missingReason?"Vào: "+row.missingReason:null,row.checkoutEvidence.missingReason?"Ra: "+row.checkoutEvidence.missingReason:null].filter(Boolean).join(" · ")||null):row.missingReason,createdAt:row.createdAt,createdBy:row.createdBy,updatedAt:row.updatedAt,updatedBy:row.updatedBy};
}
export function selectedRuntimeEvidence(page:RuntimeEvidencePage|null,centerId:string,selectedId:string|null){
 if(!page||!selectedId||page.rows.some(r=>r.centerId!==centerId)||new Set(page.rows.map(r=>r.id)).size!==page.rows.length)return null;
 return page.rows.find(r=>r.id===selectedId)??null;
}
export function runtimeEvidenceMediaPath(row:RuntimeEvidenceRow,centerId:string,phase:"CHECK_IN"|"CHECK_OUT"="CHECK_IN"){
 const canonical=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
 if(row.centerId!==centerId||![row.id,row.staffId,centerId].every(v=>canonical.test(v)))return null;
 if(phase!=="CHECK_IN"&&phase!=="CHECK_OUT")return null;
 const receipt=phase==="CHECK_OUT"?(row.recorded.checkOutAt!==null&&row.effective.checkOutAt!==null?row.checkoutEvidence:null):row;
 if(receipt?.state!=="BOUND_RECEIPT")return null;
 const expected="/api/bo/workforce/timekeeping/"+row.id+"/photo/"+row.staffId+"/media?centerId="+centerId+(phase==="CHECK_OUT"?"&phase=CHECK_OUT":"");
 return receipt.mediaPath===expected?expected:null;
}
