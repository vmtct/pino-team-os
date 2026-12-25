import type {ClassroomV4ViewModel,ScheduledClass} from "./tos-classroom-v4-view-model";
import type {MissionTabGroup} from "./tos-mission-assignment-tab-read";

export function learnerRows(model:ClassroomV4ViewModel,group:ScheduledClass){
 if(group.id!==group.runningClassId+":"+model.today||!model.classes.includes(group))return [];
 const participants=new Set(model.data.participants[group.id]??[]);
 const allowed=new Set(group.eligibleStudentIds);
 return model.data.students.filter(s=>participants.has(s.id)&&allowed.has(s.id)).map(student=>({
  student,diaries:model.data.diaries.filter(d=>d.studentId===student.id&&d.teachingContextKey===group.id)
 }));
}
export function selectedGroups(groups:readonly MissionTabGroup[],studentId?:string){
 return studentId===undefined?groups:groups.filter(g=>g.studentId===studentId);
}
