import type {ClassOpeningSnapshot} from "./tos-class-opening-client";

/** PAP-1966: surface-local navigation only. No Opening/Diary receipt or Mission authorization. */
export function classroomEntryWithoutOpening(snapshot:ClassOpeningSnapshot|null,readOnly:boolean):"OPENED"|"LEGACY_SKIP"|"MISSION_ONLY"|"UNAVAILABLE"{
 if(snapshot?.opening)return "OPENED";
 // Preserve the existing, positively read legacy Skip contract for Diary.
 if(snapshot&&!snapshot.checklistContract)return "LEGACY_SKIP";
 // Checklist and unavailable evidence do not authorize Diary Skip. The existing
 // canonical Classroom model and Mission APIs still enforce actor/scope/eligibility.
 return readOnly?"UNAVAILABLE":"MISSION_ONLY";
}
