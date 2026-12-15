/** PAP-1400 / platform Epic PAP-938, business Epic PAP-727.
 * Founder 2026-11-03: TOS Diary may use explicit "Vào lớp không mở ca".
 * This is an entry-mode check, NOT Core authorization or a class-opening record.
 * Server must still authorize Staff, Center, student roster and Mission.
 */
import type {ClassroomV4ViewModel,ScheduledClass} from "./tos-classroom-v4-view-model";
import type {ClassOpeningSnapshot} from "./tos-class-opening-client";

export function hasScopedDiaryClassroom(model:ClassroomV4ViewModel,classroom:ScheduledClass):boolean{
 if(!model?.centerId||
  !model?.today||classroom.id!==classroom.runningClassId+":"+model.today)return false;
 const actual=model.classes.find(c=>c.id===classroom.id);
 const participants=model.data.participants[classroom.id];
 if(!actual||actual.runningClassId!==classroom.runningClassId||
  !participants||!Array.isArray(actual.eligibleStudentIds)||
  actual.eligibleStudentIds.length===0)return false;
 return actual.eligibleStudentIds.every(id=>participants.includes(id)&&
  model.data.students.some(s=>s.id===id)&&!model.conflictStudentIds.includes(id));
}

/** PAP-2773: only a current, server-validated Checklist opening may substitute
 * for deliberate legacy Skip entry. The server still owns every Diary ACL,
 * roster, Assignment, version and link decision. */
export function isConfirmedSkipDiaryEntry(
 model:ClassroomV4ViewModel,classroom:ScheduledClass,confirmedClassId:string,
):boolean{
 return !!confirmedClassId&&confirmedClassId===classroom.id&&hasScopedDiaryClassroom(model,classroom);
}

export function isVerifiedChecklistDiaryEntry(
 model:ClassroomV4ViewModel,classroom:ScheduledClass,snapshot:ClassOpeningSnapshot|null,
):boolean{
 if(!hasScopedDiaryClassroom(model,classroom)||!snapshot||snapshot.canConfirm||
  snapshot.checklistContract?.requirements!==null)return false;
 const opening=snapshot.opening,checklist=snapshot.checklistContract.checklist;
 return !!opening&&!!checklist&&typeof opening.receiptId==="string"&&
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(opening.receiptId)&&
  checklist.openingReceiptId===opening.receiptId&&checklist.centerId===model.centerId&&
  checklist.runningClassId===classroom.runningClassId&&checklist.localDate===model.today&&
  Number.isSafeInteger(opening.version)&&opening.version>0&&checklist.version===opening.version&&
  checklist.openedAt===opening.openedAt&&checklist.history.length===checklist.version;
}
