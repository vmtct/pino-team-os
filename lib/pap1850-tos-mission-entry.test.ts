import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const source=(f:string)=>readFileSync(join(process.cwd(),"app/components/tos-vnext",f),"utf8");

test("PAP-1850 Student-tab CTA uses one authorized Mission Assignment editor",()=>{
 const s=source("ClassroomV4Presentation.tsx");
 const m=source("MissionAssignmentTab.tsx");
 assert.match(s,/aria-label=\{"Thêm nhiệm vụ cho "\+s.name\}/);
 assert.match(s,/disabled=\{readOnly\}/);
 assert.match(s,/setMissionCreateRequest\(\{id:missionCreateSequence.current,studentId:s.id\}\)/);
 assert.match(s,/visible=\{tab==="missions"\} createRequest=\{missionCreateRequest\}/);
 assert.match(m,/consumedCreateRequest\.current===createRequest\.id/);
 assert.match(m,/groups\.some\(g=>g.studentId===createRequest.studentId\)/);
 assert.match(m,/open\(createRequest\.studentId\)/);
 assert.match(m,/onCreateRequestConsumed\?\.\(createRequest.id\)/);
 assert.match(m,/hidden=\{!visible\}/);
 assert.match(m,/!visible&&createRequest&&read.state==="UNAVAILABLE"/);
 // The existing authorized editor remains a single modal; the read-only lesson
 // temporarily replaces it, then Back restores the same editor state.
 assert.equal((m.match(/<AppModalRoot\b/g)||[]).length,1);
 assert.match(m,/editor&&!lesson&&<AppModalRoot/);
 assert.ok(m.includes("g.studentId===lesson.studentId"));
 assert.ok(m.includes("c.assignmentId===lesson.assignmentId&&c.missionId===lesson.missionId&&nativeCard(c)"));
 assert.ok(m.includes('lessonAvailable===true&&(!readOnly||historical)&&!providedLessonSource&&status==="ASSIGNED"'));
 assert.ok(m.includes("?readPublishedLesson:lessonReaderSource"));
 assert.match(m,/lesson&&activeSource&&<LessonReader\s+lesson=\{lesson\}\s+source=\{reader\}\s+onBack=\{\(\)=>history\.back\(\)\}/);
 assert.ok(m.includes("useClassroomBack(!!lesson,()=>setLesson(null))"));
 assert.ok(m.includes("activeSource===readPublishedLesson&&entry&&entry.key===warmRef&&entry.key===JSON.stringify(ref)&&entry.until>Date.now()"));
 const historyHook=source("useClassroomBack.ts");
 assert.ok(historyHook.includes('window.addEventListener("popstate",back)'));
 assert.ok(historyHook.includes("event.state?.classroomEntry!==previous.current"));
 assert.ok(historyHook.includes('window.removeEventListener("popstate",back)'));
 assert.match(m,/lessonReaderSource&&selectedAvailable&&editor&&<button/);
});
test("PAP-1850 Mission Add controls use Founder-approved text-only Thêm (PAP-1942); error retry is contextual only",()=>{
 const s=source("MissionAssignmentTab.tsx"),css=source("classroom.module.css");
 assert.equal((s.match(/>\s*Thêm\s*<\/TosIntentButton>/g)||[]).length,2);
 assert.doesNotMatch(s,/faPlus/);
 assert.doesNotMatch(s,/read.state==="UNAVAILABLE"\|\|attempt>0/);
 assert.match(s,/read.state==="UNAVAILABLE"&&<button/);
 assert.match(s,/Tải lại nhiệm vụ/);
 assert.match(css,/\.missionReadRetry/);
 assert.match(css,/\.missionReadError/);
 assert.match(css,/\.missionReadRetry:focus-visible/);
});

test("Reader reuse stays inside the current eligible assignment and original expiry",()=>{
 const s=source("MissionAssignmentTab.tsx");
 assert.ok(s.includes("entry.key===warmRef&&entry.key===JSON.stringify(ref)&&entry.until>Date.now()"));
 assert.ok(s.includes("if(!result)discard()"));
 assert.ok(s.includes("document.hidden"));
 assert.doesNotMatch(s.slice(s.indexOf("const entry=warm.current"),s.indexOf("return entry.value")),/warm.current=null/);
});
