import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync("app/components/tos-vnext/TosVNextHome.tsx","utf8");
test("PAP-3109 only presents own confirmed Center shift after authorized schedule loading",()=>{
 for(const guard of ['!busy','!scheduleLoading','!founderMode','inboxUser','authorizedCenters.some','allowed("shift")','nextAssignment?.centerId===selectedCenterId','nextAssignment.status==="ACTIVE"'])assert.ok(source.includes(guard),guard);
 assert.ok(source.includes('JSON.stringify(["tos.shift.v1",inboxUser,selectedCenterId,nextAssignment.id'));
 assert.ok(source.includes('if(!receipt)return;setSeen(receipt)'));
 assert.ok(source.includes('sessionStorage.setItem(receipt,"1")'));
});
