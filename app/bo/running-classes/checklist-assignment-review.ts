// PAP-2439 / PAP-759: per-class local assignments; no API or browser persistence.
import {checklistSeed,updateAssignment,type ChecklistAssignment,type ChecklistItem} from "@/lib/pap2439-checklist-fixture";
export type ChecklistAssignmentReview={
 readonly catalog:readonly ChecklistItem[];
 read(classId:string):ChecklistAssignment;
 save(classId:string,itemIds:readonly string[],expectedVersion:number):ChecklistAssignment;
};
export function createChecklistAssignmentReview(hasClass:(classId:string)=>boolean):ChecklistAssignmentReview{
 const states=new Map<string,ChecklistAssignment>([[checklistSeed.assignment.classId,checklistSeed.assignment]]);
 const read=(classId:string)=>{
  if(!hasClass(classId))throw Error("Không tìm thấy lớp mẫu.");
  const value=states.get(classId)??{classId,itemIds:[],version:1};
  return {...value,itemIds:[...value.itemIds]};
 };
 return {catalog:checklistSeed.catalog,read,save(classId,itemIds,expectedVersion){
  const next=updateAssignment(checklistSeed.catalog,read(classId),itemIds,expectedVersion);
  states.set(classId,next);
  return read(classId);
 }};
}
