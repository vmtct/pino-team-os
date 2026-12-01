"use client";
import {RuntimeRunningClassChecklistTab} from "./RunningClassChecklistTab";
import {loadBoChecklistRuntime,type BoChecklistProof,type ChecklistRuntimeProof,type ChecklistRuntimePorts} from "@/lib/checklist-configuration-session";
import type {AssignmentConfiguration} from "@/lib/checklist-configuration-contract";
import {checklistProofKey,useChecklistRuntimeLoad} from "@/lib/checklist-runtime-load";
type Props={proof:BoChecklistProof;ports:ChecklistRuntimePorts;onVerified:(value:AssignmentConfiguration)=>void};
const load=async(proof:ChecklistRuntimeProof,ports:ChecklistRuntimePorts,signal:AbortSignal)=>{
 if(proof.surface!=="BO")throw Error("CHECKLIST_RUNTIME_UNVERIFIED");
 return loadBoChecklistRuntime(proof,ports,signal);
};
/** Runtime-only boundary. The existing parent refresh changes the proof epoch. */
export function ChecklistAssignmentRuntimeBoundary(props:Props){
 let proofKey:string;
 try{proofKey=checklistProofKey(props.proof);}catch{return <p role="alert">Chưa xác minh được Checklist của lớp.</p>;}
 return <Session key={proofKey} proofKey={proofKey} ports={props.ports} onVerified={props.onVerified}/>;
}
function Session({proofKey,ports,onVerified}:{proofKey:string;ports:ChecklistRuntimePorts;onVerified:Props["onVerified"]}){
 const state=useChecklistRuntimeLoad(proofKey,ports,load);
 return state.kind==="loading"?<p role="status">Đang tải Checklist…</p>:state.kind==="error"?<p role="alert">Chưa xác minh được Checklist của lớp.</p>:<RuntimeRunningClassChecklistTab {...state.value} onVerified={onVerified}/>;
}
