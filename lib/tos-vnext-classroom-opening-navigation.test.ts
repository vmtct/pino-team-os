import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const adapter=readFileSync("app/components/tos-vnext/TosVNextClassroom.tsx","utf8");
const renderer=readFileSync("app/components/tos-vnext/ClassroomV4Presentation.tsx","utf8");
const shell=readFileSync("app/prototype/tos-vnext-integration/TosVNextIntegrationClient.tsx","utf8");
test("PAP-2450 canonical opening navigation only from authorized current occurrence",()=>{
 assert.match(adapter,/canonicalNavigation&&!nativeRead&&!readOnly&&!openingRoute\?\(classId:string\)/);
 assert.match(adapter,/model.centerId!==centerId\|\|model.today!==localDate/);
 assert.match(adapter,/model.classes.filter\(c=>c.id===classId\)/);
 assert.match(adapter,/if\(matches.length!==1\)return false/);
 assert.match(adapter,/matches\[0\].id!==matches\[0\].runningClassId\+":"\+localDate/);
 assert.match(adapter,/window.location.assign\(tosVNextScopedHref\(path,centerId\)\);return true/);
 assert.match(shell,/canonicalNavigation=\{canonicalEntry\?\.route.app==="classroom"\}/);
});
test("PAP-2450 opening navigation seam preserves explicit gate and legacy flow",()=>{
 assert.match(renderer,/const askOpen=\(s:ScheduledClass\)=>\{if\(openingWriteLock.current\)return;if\(onOpeningNavigate\?\.\(s.id\)\)return;setSession\(""\);setConfirmedSkipClassId\(""\)/);
 assert.match(renderer,/const enter=\(s:ScheduledClass\)=>\{if\(nativeRead\|\|data.openings\[s.id\]\)/);
 assert.match(renderer,/const toLauncher=\(\)=>\{if\(openingWriteLock.current\|\|openingBusy\|\|appendBusy\)return;if\(onLauncherNavigate\?\.\(\)\)return/);
 assert.match(renderer,/if\(onLauncherNavigate\?\.\(\)\)return;setOpening\(""\);setOpeningImage\(""\)/);
 assert.match(adapter,/canonicalNavigation&&!nativeRead&&!readOnly&&openingRoute\?\(\)=>\{/);
 assert.match(adapter,/window.location.assign\(tosVNextScopedHref\("\/tos\/classroom",centerId\)\);return true/);
 assert.match(adapter,/onOpeningNavigate=\{navigateOpening\} onLauncherNavigate=\{navigateLauncher\}/);
});

test("PAP-2706 native read-only class viewing cannot act as opening or skip",()=>{
 assert.match(renderer,/if\(nativeRead&&\(!readOnly\|\|localReview\|\|stagingChecklistReview\)\)/);
 assert.match(renderer,/if\(nativeRead\)return;if\(!opening/);
 assert.match(adapter,/nativeRead=\{nativeRead\} readOnly=\{readOnly\|\|!!nativeRead\}/);
});
