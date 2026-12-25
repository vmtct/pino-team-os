import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

test("PAP-3033 Shift keeps camera panels off the initial static import path",()=>{
 const source=readFileSync("app/components/tos-vnext/TosVNextShift.tsx","utf8");
 for(const panel of ["TosShiftCameraClockReview","TosShiftCameraCheckin","TosShiftCameraRecovery","TosShiftCheckout"]){
  assert.ok(source.includes('import("./'+panel+'")'),panel);
  assert.ok(!source.split("\n").some(line=>/^import (?!type )/.test(line)&&line.includes('from "./'+panel+'"')),panel);
 }
});
