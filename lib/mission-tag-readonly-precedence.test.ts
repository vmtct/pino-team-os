import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("PAP-2900 canonical Mission read-only lane is selected before legacy review flag",()=>{
 const host=readFileSync("app/ho/learning/missions/HoMissionsTdd.tsx","utf8");
 const start=host.indexOf("const open=async():Promise<ActiveReady>");
 const end=host.indexOf("void open().then",start);
 assert.ok(start>=0&&end>start);
 const lane=host.slice(start,end);
 assert.ok(lane.indexOf("if(boundary.integratedMetadata===true&&!boundary.preview)")<lane.indexOf("if(!admission)"));
 assert.ok(lane.indexOf("await openMissionReadOnlyWorkspace")<lane.indexOf("await openMissionTagNativeWorkspace"));
 assert.match(lane,/if\(readOnlyReady\).*return \{adapter:readOnlyReady.adapter/);
 assert.match(lane,/const value=await boundary.open\(controller.signal\);dispose=\(\)=>value.adapter.dispose\(\);return value;/);
});