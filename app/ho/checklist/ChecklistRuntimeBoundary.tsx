"use client";
import {RuntimeChecklistContent} from "./ChecklistContent";
import {indexedCatalogCreateJournal} from "@/lib/checklist-catalog-journal";
import {loadHoChecklistRuntime,type HoChecklistProof,type ChecklistRuntimeProof,type ChecklistRuntimePorts} from "@/lib/checklist-configuration-session";
import {checklistProofKey,useChecklistRuntimeLoad} from "@/lib/checklist-runtime-load";
type Props={proof:HoChecklistProof;ports:ChecklistRuntimePorts;initialRecord?:string};
const load=async(proof:ChecklistRuntimeProof,ports:ChecklistRuntimePorts,signal:AbortSignal)=>{
 if(proof.surface!=="HO")throw Error("CHECKLIST_RUNTIME_UNVERIFIED");
 return loadHoChecklistRuntime(proof,ports,indexedCatalogCreateJournal(proof.operationScope),signal);
};
/** Runtime-only boundary. The parent supplies current admitted proof and
 * canonical refresh epoch. No additional TDD toolbar or fixture fallback. */
export function ChecklistRuntimeBoundary(props:Props){
 let proofKey:string;
 try{proofKey=checklistProofKey(props.proof);}catch{return <p role="alert">Chưa xác minh được danh mục Checklist.</p>;}
 return <Session key={proofKey} proofKey={proofKey} ports={props.ports} initialRecord={props.initialRecord}/>;
}
function Session({proofKey,ports,initialRecord}:{proofKey:string;ports:ChecklistRuntimePorts;initialRecord?:string}){
 const state=useChecklistRuntimeLoad(proofKey,ports,load);
 return state.kind==="loading"?<p role="status">Đang tải Checklist…</p>:state.kind==="error"?<p role="alert">Chưa xác minh được danh mục Checklist.</p>:<RuntimeChecklistContent {...state.value} initialRecord={initialRecord}/>;
}
