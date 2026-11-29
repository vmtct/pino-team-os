import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const wrapper=readFileSync("app/components/tos-vnext/TosVNextClassroom.tsx","utf8");
test("PAP-2450 opening adapter binds fresh authorized occurrence before passing initial view",()=>{
 assert.match(wrapper,/JSON\.stringify\(\[centerId,localDate,refresh,openingRoute\?\.path\?\?null\]\)/);
 assert.match(wrapper,/loadClassroomV4\(centerId,localDate,profileLabel/);
 assert.match(wrapper,/if\(read\.key!==key\|\|read\.busy\)return/);
 assert.match(wrapper,/openingRoute\?selectTosClassroomOpeningView\(openingRoute,centerId,localDate,read\.model\):undefined/);
 assert.match(wrapper,/if\(openingRoute&&!initialView\)return <p role="alert">/);
 assert.match(wrapper,/<ClassroomV4Presentation key=\{key\} model=\{read\.model\} initialView=\{initialView\?\?undefined\}/);
 assert.ok(wrapper.indexOf("if(openingRoute&&!initialView)")<wrapper.indexOf("return <ClassroomV4Presentation"));
 assert.doesNotMatch(wrapper,/initialView=\{\s*\{\s*(?:classId|tab|skip)|getUserMedia|localStorage|sessionStorage/);
});
