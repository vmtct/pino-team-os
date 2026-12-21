import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

test("PAP-1136 wires TOS V4 calendar to Staff-owned Core availability, not mock state",async()=>{
 const ui=await readFile("app/components/tos-vnext/TosVNextAvailability.tsx","utf8");
 const shift=await readFile("app/components/tos-vnext/TosVNextShift.tsx","utf8");
 assert.ok(shift.includes('<TosVNextAvailability key={centerId+":"+weekStart}'));
 for(const call of [
  /workforceApi\.context\(\)/,
  /workforceApi\.availabilityWeeks\(centerId\)/,
  /workforceApi\.availabilityWindow\(centerId,matched\.id\)/,
  /workforceApi\.availability\(centerId,matched\.id\)/,
  /workforceApi\.availabilityDraft\(centerId,scoped\.weekId\)/,
  /workforceApi\.replaceAvailability\(\{centerId,termWeekId:editScope\.weekId,/,
  /workforceApi\.submitAvailability\(\{centerId,termWeekId:editScope\.weekId,/
 ])assert.match(ui,call);
 assert.match(ui,/expectedVersion:editScope\.submission\.version/);
 assert.match(ui,/submission\.status==="VOIDED"/);
 assert.match(ui,/!context\.data\.staffMemberId/);
 assert.match(ui,/context\.data\.centers\.some\(c=>c\.id===centerId\)/);
 assert.match(ui,/matched=context\.data\.termWeeks\.find/);
 assert.match(ui,/role="alert"/);
 assert.match(ui,/"Gửi đăng ký"/);
 assert.doesNotMatch(ui,/localStorage|mockAvailability|fakeSuccess/);
});

test("PAP-1136 distinguishes availability preference from real shift assignment",async()=>{
 const ui=await readFile("app/components/tos-vnext/TosVNextAvailability.tsx","utf8");
 assert.match(ui,/Chọn các ca bạn có thể làm trong tuần\. Quản lý sẽ xác nhận lịch làm việc sau\./);
 assert.match(ui,/Không thể tải dữ liệu đăng ký/);
 assert.match(ui,/Core chưa xác nhận trạng thái SUBMITTED/);
 assert.match(ui,/Đăng ký không thể chỉnh trong trạng thái hiện tại/);
 assert.match(ui,/setRead\(\{centerId,weekStart,weekId:/);
});

test("PAP-2932 weekly registration uses a modal with submit outside the scrolling list",async()=>{
 const ui=await readFile("app/components/tos-vnext/TosVNextAvailability.tsx","utf8");
 const css=await readFile("app/components/tos-vnext/shift.module.css","utf8");
 assert.match(ui,/node\.showModal\(\)/);
 assert.doesNotMatch(ui,/AppSheet|Gửi cho Manager/);
 assert.match(ui,/<dialog[^>]*aria-labelledby="registration-title"/);
 assert.match(ui,/styles\.registrationBody[\s\S]*?editScope\.templates\.map[\s\S]*?<\/div>\s*<div className=\{styles\.registrationFooter\}>[\s\S]*?void submit\(\)/);
 assert.match(css,/\.registrationBody\s*\{[^}]*overflow:auto/);
 assert.match(css,/\.registrationFooter\s*\{[^}]*flex:none/);
});

test("PAP-2933 confirms only a matching submitted registration and offers close",async()=>{
 const ui=await readFile("app/components/tos-vnext/TosVNextAvailability.tsx","utf8");
 const submit=ui.slice(ui.indexOf("async function submit()"),ui.indexOf("const formatDate"));
 assert.equal(ui.split("setConfirmed(true)").length,2);
 assert.match(submit,/await workforceApi\.submitAvailability[\s\S]*result.data.id!==editScope.submission.id[\s\S]*result.data.centerId!==centerId[\s\S]*result.data.termWeekId!==editScope.weekId[\s\S]*result.data.status!=="SUBMITTED"\)throw[\s\S]*setConfirmed\(true\);\s*\}catch/);
 assert.ok(ui.includes('editingSubmitted?"Đã cập nhật đăng ký ca":"Đã gửi đăng ký ca"'));
 assert.ok(ui.includes('<AppButton onClick={close}>Đóng lại</AppButton>'));
 assert.ok(ui.includes('setOpen(false);setConfirmed(false);'));
});
