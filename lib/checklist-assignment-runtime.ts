/** PAP-2439: native assignment presentation bridge. The caller supplies the
 * admitted scoped transport; no permission, network or activation is implied. */
import {assignmentCommand,parseAssignmentConfiguration,parseAssignmentWrite,type AssignmentConfiguration,type ClassScope} from "./checklist-configuration-contract";
import type {ChecklistAssignment,ChecklistItem} from "./pap2439-checklist-fixture";
export function assignmentPresentation(value:unknown,scope:ClassScope):Readonly<{assignment:ChecklistAssignment;catalog:readonly ChecklistItem[]}>{
 const state=parseAssignmentConfiguration(value,scope);
 return Object.freeze({assignment:Object.freeze({classId:scope.runningClassId,itemIds:state.assignment.itemIds,version:state.assignment.version}),catalog:Object.freeze(state.catalog.map(({itemId,...row})=>Object.freeze({id:itemId,...row})))});
}
type Command=ReturnType<typeof assignmentCommand>;
export type AssignmentPorts={save:(command:Command,signal:AbortSignal)=>Promise<unknown>;read:(scope:ClassScope,signal:AbortSignal)=>Promise<unknown>};
export async function saveVerifiedAssignment(scope:ClassScope,prior:AssignmentConfiguration,selection:readonly string[],ports:AssignmentPorts,signal:AbortSignal):Promise<AssignmentConfiguration>{
 signal.throwIfAborted();
 const state=parseAssignmentConfiguration(prior,scope),command=assignmentCommand(state,scope,selection);
 const saved=parseAssignmentWrite(await ports.save(command,signal),scope,state.assignment.version,command.body.itemIds);
 signal.throwIfAborted();
 const current=parseAssignmentConfiguration(await ports.read(scope,signal),scope);
 signal.throwIfAborted();
 if(current.assignment.version!==saved.version||current.assignment.itemIds.length!==saved.itemIds.length||current.assignment.itemIds.some((id,i)=>id!==saved.itemIds[i]))throw Error("CHECKLIST_ASSIGNMENT_READBACK_CONFLICT");
 return current;
}
