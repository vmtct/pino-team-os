import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=(name:string)=>readFileSync("app/components/tos-vnext/"+name+".tsx","utf8");
test("PAP-944: one shift checklist action in the persistent workspace header, never duplicate module",()=>{
 const s=source("ShiftLeadWorkspace"),live=source("ShiftLeadLive"),checks=source("ShiftChecks");
 assert.match(s,/brandAction=\{runtime\?\.kind==="standby"\?<TosVNextButton[^>]+>[^<]+<\/TosVNextButton>:runtime\?\.kind==="active"\?<ShiftChecks/);
 assert.match(s,/filter\(t=>t!=="checks"\)/);
 assert.doesNotMatch(live,/<ShiftChecks/);
 assert.match(checks,/variant=\{phase==="open"\?"primary":"secondary"\}/);
 assert.match(checks,/aria-haspopup="dialog"/);
 assert.match(checks,/data-shift-phase=\{phase\}/);
 assert.match(readFileSync("app/components/tos-vnext/shift-lead-workspace.module.css","utf8"),/prefers-reduced-motion:reduce/);
});
test("PAP-944: M1B does not infer station phase from attendance or persist sample state",()=>{
 const s=source("ShiftChecks");
 assert.match(s,/if\(!props.sample\)return setMessage\([^\n]+\);\n  if\(closing/);
 assert.match(s,/title=\{props.sample\?undefined:/);
 assert.match(s,/\{!props.sample&&<>/);
 assert.doesNotMatch(s,/localStorage|sessionStorage|fetch\(/);
 assert.match(source("TosVNextShiftLead"),/key=\{\[runtimeModel.scope.userId,runtimeModel.scope.centerId,runtimeModel.kind==="active"\?runtimeModel.scope.sessionId:"standby",runtimeModel.scope.workDate\]/);
});

test("standby never constructs a live operational client or checklist",()=>{
 const s=source("ShiftLeadWorkspace");
 assert.match(s,/useShiftLeadLive\(runtime\?\.kind==="active"\?runtime.scope:undefined\)/);
 assert.match(s,/runtime\?\.kind==="standby"\?<TosVNextCard>/);
 assert.match(s,/runtime\?\.kind==="active"&&\["overview","classes","reception","handover"\]/);
});