"use client";
import {ChecklistPhaseTabs} from "./ChecklistPhaseTabs";
import {useState} from "react";
import {RuntimeRunningClassChecklistTab} from "./RunningClassChecklistTab";
import {loadBoChecklistRuntime,type BoChecklistProof,type ChecklistRuntimeProof,type ChecklistRuntimePorts} from "@/lib/checklist-configuration-session";
import type {AssignmentConfiguration} from "@/lib/checklist-configuration-contract";
import {checklistProofKey,useChecklistRuntimeLoad} from "@/lib/checklist-runtime-load";
type Props={proof:BoChecklistProof;ports:ChecklistRuntimePorts&{closing?:ChecklistRuntimePorts};onVerified:(value:AssignmentConfiguration)=>void};
const load=async(proof:ChecklistRuntimeProof,ports:ChecklistRuntimePorts,signal:AbortSignal)=>{
 if(proof.surface!=="BO")throw Error("CHECKLIST_RUNTIME_UNVERIFIED");
 return loadBoChecklistRuntime(proof,ports,signal);
};
/** Runtime-only boundary. The existing parent refresh changes the proof epoch. */
export function ChecklistAssignmentRuntimeBoundary(props:Props){
 const [closing,setClosing]=useState(false);
 let proofKey:string;
 try{proofKey=checklistProofKey(props.proof);}catch{return <p role="alert">Chưa xác minh được Checklist của lớp.</p>;}
 // RuntimeAssignmentSession updates verified assignment state in place; avoid
 // forwarding to parent epoch refresh which unmounts the tab and loses focus.
 void props.onVerified;
 const keepInPlace=()=>{};
 return <>{props.ports.closing&&<ChecklistPhaseTabs closing={closing} setClosing={setClosing}/>}<Session closing={closing} key={proofKey+String(closing)} proofKey={proofKey} ports={closing&&props.ports.closing?props.ports.closing:props.ports} onVerified={keepInPlace}/></>;
}
function Session({closing,proofKey,ports,onVerified}:{closing:boolean;proofKey:string;ports:ChecklistRuntimePorts;onVerified:Props["onVerified"]}){
 const state=useChecklistRuntimeLoad(proofKey,ports,load);
 let actorId:string|undefined;
 try{const parsed=JSON.parse(proofKey) as {operationScope?:string};const scopeTuple=parsed.operationScope?JSON.parse(parsed.operationScope):null;if(Array.isArray(scopeTuple)&&typeof scopeTuple[2]==="string")actorId=scopeTuple[2];}catch{actorId=undefined;}
 return state.kind==="loading"?<p role="status">Đang tải Checklist…</p>:state.kind==="error"?<p role="alert">Chưa xác minh được Checklist của lớp.</p>:<RuntimeRunningClassChecklistTab closing={closing} {...state.value} actorId={actorId} onVerified={onVerified}/>;
}
