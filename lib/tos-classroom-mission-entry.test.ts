import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {classroomEntryWithoutOpening} from "./tos-classroom-mission-entry";
import type {ClassOpeningSnapshot} from "./tos-class-opening-client";

test("PAP-1966 independent Mission navigation: verified Checklist NOT_OPENED and unavailable evidence never imply Diary Skip",()=>{
 const legacy:ClassOpeningSnapshot={opening:null,canConfirm:true};
 const checklist:ClassOpeningSnapshot={opening:null,canConfirm:true,checklistContract:{requirements:null,checklist:null}};
 assert.equal(classroomEntryWithoutOpening(legacy,false),"LEGACY_SKIP");
 assert.equal(classroomEntryWithoutOpening(legacy,true),"LEGACY_SKIP");
 assert.equal(classroomEntryWithoutOpening(checklist,false),"MISSION_ONLY");
 assert.equal(classroomEntryWithoutOpening({...checklist,canConfirm:false},false),"MISSION_ONLY");
 assert.equal(classroomEntryWithoutOpening(null,false),"MISSION_ONLY");
 assert.equal(classroomEntryWithoutOpening(checklist,true),"UNAVAILABLE");
 assert.equal(classroomEntryWithoutOpening(null,true),"UNAVAILABLE");
 assert.equal(classroomEntryWithoutOpening({...checklist,opening:{receiptId:"qa-receipt",version:1,openedAt:"2026-12-15T10:00:00Z",openedBy:"QA",image:"",fileName:""}},false),"OPENED");
});

test("PAP-1966 existing native entry controls, exact occurrence, and independent existing Mission writer; no Diary/roster admission from Mission-only navigation",()=>{
 const ui=readFileSync("app/components/tos-vnext/ClassroomV4Presentation.tsx","utf8");
 assert.match(ui,/!localChecklistReview&&candidate.id!==candidate.runningClassId\+":"\+model.today/);
 assert.match(ui,/!bypassConfirm\|\|openingBusy\|\|openingWriteLock.current/);
 assert.match(ui,/mode==="MISSION_ONLY"\)\{setConfirmedSkipClassId\(""\);setConfirmedMissionEntryClassId\(opening\);\}/);
 assert.match(ui,/confirmedSkipClassId=\{skipConfirmed\?current.id:""\}/);
 assert.match(ui,/if\(readOnly\|\|missionOnlyEntry\|\|!current\|\|!onRosterChanged/);
 assert.match(ui,/\{!readOnly&&bypassControls\}/);
 assert.match(ui,/readOnly=\{readOnly\} visible=\{tab==="missions"\}/);
 assert.match(ui,/Vào lớp không mở ca/);
 assert.match(ui,/Bạn có chắc không mở ca vẫn vào lớp\?/);
 assert.match(ui,/Thông tin này sẽ được gửi đến Quản lý/);
 assert.doesNotMatch(ui,/localStorage|sessionStorage|recordClassBypass/);
});

test("PAP-1966 confirmation focus and scroll remain inside the existing native entry",()=>{
 const ui=readFileSync("app/components/tos-vnext/ClassroomV4Presentation.tsx","utf8");
 assert.ok(ui.includes('panel?.scrollIntoView({block:"nearest",inline:"nearest"})'));
 assert.ok(ui.includes('panel?.querySelector<HTMLButtonElement>("button")?.focus({preventScroll:true})'));
 assert.ok(ui.includes("bypassTriggerRef.current?.focus()"));
 assert.ok(ui.includes('event.key==="Escape"'));
});
