"use client";
/** PAP-2489 uses the accepted native HO shell and TDD Checklist renderer. */
import {useMemo} from "react";
import {HoWorkspace} from "@/app/ho/HoWorkspace";
import {browserChecklistPorts} from "@/lib/checklist-configuration-browser";
import type {HoChecklistAdmission} from "@/lib/checklist-ho-admission";
import {ChecklistRuntimeBoundary} from "./ChecklistRuntimeBoundary";
export function HoChecklistLiveEntry({admission,initialRecord}:{admission:HoChecklistAdmission;initialRecord?:string}){
 const {actorId,environment,epoch}=admission.context;
 const ports=useMemo(()=>browserChecklistPorts({surface:"HO",actorId,environment,epoch}),[actorId,environment,epoch]);
 return <HoWorkspace module="checklist" content={<ChecklistRuntimeBoundary key={JSON.stringify([actorId,initialRecord])} proof={admission.proof} ports={ports} initialRecord={initialRecord}/>}/>;
}
