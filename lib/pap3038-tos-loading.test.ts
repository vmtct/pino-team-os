import test from "node:test";
import assert from "node:assert/strict";
import {renderV4} from "./test-support/v4-render";
import {readFileSync} from "node:fs";

for(const shape of ["line","card","list"]){
 test("PAP-3038 accessible noninteractive loading placeholder "+shape,async()=>{
  const html=await renderV4("TosReadSkeleton",{label:"Đang tải lịch ca",shape});
  assert.match(html,/role="status" aria-label="Đang tải lịch ca"/);
  assert.equal(html.match(/aria-hidden="true"/g)?.length,shape==="list"?3:1);
  assert.doesNotMatch(html,/Core|button|tabindex|<a /);
 });
}
test("PAP-3038 no technical loading notes in Staff routes",()=>{
 for(const name of ["TosVNextShift","StationLogicalTv","TosVNextShiftLead","DiaryCapturePanel","TosShiftCameraCheckin","TosShiftCameraRecovery","TosShiftCheckout"]){
  const source=readFileSync("app/components/tos-vnext/"+name+".tsx","utf8");
  assert.doesNotMatch(source,/Đang (tải|đọc|xác nhận|xác minh|chờ)[^<>\n"]*Core/);
 }
});
