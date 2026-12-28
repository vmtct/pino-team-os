import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
test("PAP-1612 Ca Lam reuses front camera content and preserves no-write confirmation",()=>{
 const shift=readFileSync("app/components/tos-vnext/TosVNextShift.tsx","utf8");
 const panel=readFileSync("app/check-in/FrontCameraEvidence.tsx","utf8");
 const review=readFileSync("app/components/tos-vnext/TosShiftCameraClockReview.tsx","utf8");
 assert.match(shift,/localCameraReview&&sheet==="checkout"&&mockSession\?\.status==="OPEN"/);
 assert.match(shift,/!localCameraReview&&sheet==="checkout"&&checkoutSession/);
 assert.match(shift,/<TosShiftCameraClockReview phase="CHECK_OUT"/);
 assert.match(shift,/if\(!localCameraReview\)return;/);
 assert.match(shift,/setMockSession\(\{\.\.\.mockSession,status:"CLOSED"/);
 assert.match(review,/<CameraReviewContent/);assert.match(review,/Xác nhận \{label\}/);assert.match(review,/CAMERA_UNAVAILABLE/);assert.doesNotMatch(review,/fetch\(|getUserMedia|workforceApi|localStorage|sessionStorage/);
 assert.match(shift,/<AppSheet title="Chụp bằng chứng Check-in"[^>]*>\{localCameraReview\?<TosShiftCameraClockReview phase="CHECK_IN"[^\n]*?\/>:checkinScope\?<TosShiftCameraCheckin[^\n]*\/>:<ShiftVerificationRetry centerId=\{centerId\}\/>\}<\/AppSheet>/);
 assert.match(shift,/onReadback=\{setVerifiedCurrent\}/);
 assert.match(shift,/if\(!cameraLocked\)\{setSheet\(null\);setCheckoutSession\(null\)/);
 assert.match(shift,/runtimeCameraAdmission\?:true/);
 assert.doesNotMatch(shift,/getUserMedia|facingMode/);
 assert.match(shift,/runtimeCheckoutAdmission\?:true/);
 assert.match(shift,/runtimeCheckoutAdmission&&!localCameraReview&&current\?\.status==="OPEN"/);
 assert.match(shift,/setCheckoutSession\(current\);setSheet\("checkout"\)/);
 assert.match(shift,/sheet==="checkout"&&checkoutSession&&<AppSheet/);
 assert.match(shift,/key=\{checkoutSession.id\} session=\{checkoutSession\}/);
 assert.match(shift,/const recoverySession=lockedRecovery\?\?/);
 assert.match(shift,/setLockedRecovery\(locked\?todayRecovery:null\)/);
 assert.match(shift,/setVerifiedClosed\(row\)/);
 assert.match(shift,/setCheckinScope\(\{centerId,workDate:localDate,assignmentId:currentAssignment.id\}\)/);
 assert.match(shift,/scope=\{checkinScope\}/);
 assert.match(shift,/scopedCamera\?uniqueCameraAssignment\(data\.assignments,centerId,localDate\)/);
 assert.match(shift,/ambiguousAssignment=!!scopedCamera&&!current&&activeToday\.length>1/);
 const host=readFileSync("app/prototype/tos-vnext-integration/TosVNextIntegrationClient.tsx","utf8");
 const page=readFileSync("app/tos/[[...segments]]/page.tsx","utf8");
 assert.match(page,/await authorizeShiftRuntime\(url,incoming,env,entry\)/);
 assert.match(page,/runtimeProof=\{shiftProof\}/);
 assert.match(host,/shiftRuntimeProps\(runtimeProof,ctx,centerId,canonicalEntry\)/);
 assert.match(host,/heldShiftDate\?\?today\(zone\)/);
 assert.match(host,/if\(interactionHeld.current\)return;/);
 assert.match(host,/if\(!interactionHeld.current\)setScheduleRefresh/);
 assert.match(host,/onInteractionChange=\{holdShiftInteraction\}/);
 assert.match(panel,/facingMode: \{ exact: "user" \}/);
 assert.match(panel,/showConfirmation && <button[^>]*disabled=\{!onChoice\|\|!photo\}/);
 assert.match(panel,/onChoice && allowFallback && !photo && <>\s*<button/);
 assert.ok(panel.includes('if (phase === "CHECK_OUT") checkoutWarning.current?.showModal();'));
 assert.ok(panel.includes('else choose({kind:"fallback",reason});'));
 assert.ok(panel.includes('onClick={() => checkoutWarning.current?.close()}>Chụp ảnh</button>'));
 assert.match(panel,/choose\(\{kind:"fallback",reason\}\);\s*\}\}>Checkout không ảnh<\/button>/);
 const recovery=readFileSync("app/components/tos-vnext/TosShiftCameraRecovery.tsx","utf8");
 assert.match(shift,/runtimeCameraAdmission&&!localCameraReview&&!data\.warnings\.timekeeping&&current\?\.status==="OPEN"/);
 assert.match(recovery,/allowFallback=\{false\}/);
 assert.match(recovery,/const \{upload,missing\}=cameraCheckinDependencies\(\)/);
 assert.doesNotMatch(recovery,/workforceApi\.checkIn\(/);
 assert.match(recovery,/state\?\.photoEvidenceStatus==="MISSING_EVIDENCE"/);
 assert.match(recovery,/pending\|\|state\?\.photoEvidenceStatus==="MISSING_EVIDENCE"/);
 assert.match(recovery,/const unresolved=attempt.current.mayHaveSent/);
 assert.match(recovery,/disabled=\{open\|\|busy\|\|pending\}/);
 assert.match(panel,/Chụp lại/);
 assert.match(panel,/Thử lại camera/);
 assert.doesNotMatch(panel,/type="file"|workforceApi\./);
});

test("PAP-2495 admitted checkout mounts camera first and keeps exact attempt until verified finish",()=>{
 const shift=readFileSync("app/components/tos-vnext/TosVNextShift.tsx","utf8");
 const checkout=readFileSync("app/components/tos-vnext/TosShiftCheckout.tsx","utf8");
 const panel=readFileSync("app/check-in/FrontCameraEvidence.tsx","utf8");
 const bo=readFileSync("app/bo/workforce/timekeeping/BoCheckInEvidenceRuntime.tsx","utf8");
 assert.match(shift,/cameraAdmission=\{runtimeCameraAdmission\}/);
 assert.match(checkout,/cameraAdmission\?<CameraCheckout/);
 assert.match(checkout,/<FrontCameraEvidenceContent[^>]*phase="CHECK_OUT" onChoice=\{choose\}/);
 assert.match(checkout,/attempt.current\?\?=new CameraCheckoutAttempt/);
 assert.match(checkout,/const next=await attempt.current.submit\(\)/);
 assert.match(checkout,/result.status==="AUDIT_PENDING"\)return/);
 assert.match(checkout,/onClosed\(result.closed\)/);
 assert.match(panel,/phase==="CHECK_OUT"\?"Check-out":"Check-in"/);
 assert.match(bo,/<PhotoPhase[^>]*phase="CHECK_IN"/);
 assert.match(bo,/<PhotoPhase[^>]*phase="CHECK_OUT"/);
 assert.match(bo,/runtimeEvidenceMediaPath\(row,centerId,phase\)/);
});

test("PAP-2495 recovery after reload selects exact closed history, existing admission and evidence-only UI",()=>{
 const shift=readFileSync("app/components/tos-vnext/TosVNextShift.tsx","utf8");
 const recovery=readFileSync("app/components/tos-vnext/TosShiftCameraRecovery.tsx","utf8");
 const attempt=readFileSync("lib/workforce-camera-checkout-recovery.ts","utf8");
 assert.match(shift,/selectCheckoutRecovery\(closedRecoveryRows,centerId,\{workDate:localDate\}\)/);
 assert.match(shift,/selectCheckoutRecovery\(closedRecoveryRows,centerId,\{id:selectedCheckoutHistory\}\)/);
 assert.match(shift,/checkoutRecoveryAllowed=!!runtimeCameraAdmission&&!localCameraReview/);
 assert.match(shift,/const todayRecovery=recoverySession\?\?todayCheckoutRecovery/);
 assert.match(shift,/setLockedRecovery\(locked\?historyRecovery:null\)/);
 assert.match(recovery,/new CameraCheckoutRecapture\(session,choice/);
 assert.match(recovery,/allowFallback=\{false\} phase=\{phase\}/);
 assert.doesNotMatch(attempt,/workforceApi\.check(In|Out)\(/);
});

test("PAP-2807 canonical history mounts only separate evidence recovery proof, not clock admission",()=>{
 const shift=readFileSync("app/components/tos-vnext/TosVNextShift.tsx","utf8");
 const page=readFileSync("app/tos/[[...segments]]/page.tsx","utf8");
 const admission=readFileSync("lib/pap1431-shift-runtime-admission.ts","utf8");
 assert(page.includes('!cameraProof&&shiftRuntimeRoute(entry)&&entry.centerId)shiftProof=await authorizeShiftRuntime'));
 assert(admission.includes('route==="history"&&proof.historyRecoveryOnly===true)return {runtimeCheckoutRecoveryAdmission:true}'));
 assert(shift.includes('historyCheckoutRecoveryAllowed=!!runtimeCheckoutRecoveryAdmission&&tab==="hours"&&!localCameraReview'));
 assert(shift.includes('historyCheckoutRecovery=historyCheckoutRecoveryAllowed&&selectedCheckoutHistory'));
 assert(shift.includes('historyCheckoutRecoveryAllowed&&selectCheckoutRecovery(closedRecoveryRows,centerId,{id:row.id})'));
 assert(shift.includes('historyRecovery=historyCheckoutRecoveryAllowed?'));
 const historyMount=shift.split("\n").find(line=>line.includes('{historyRecovery&&<section'));
 assert(historyMount?.includes('<TosShiftCameraRecovery')&&historyMount.includes('phase="CHECK_OUT"'));
 for(const line of shift.split("\n").filter(line=>line.includes("runtimeCheckoutRecoveryAdmission"))){
  assert.doesNotMatch(line,/setCheckinScope|setCheckoutSession|workforceApi\.check(?:In|Out)\(/);
 }
});

test("PAP-2812 recovery retains parent refresh fence through explicit safe finish",()=>{
 const recovery=readFileSync("app/components/tos-vnext/TosShiftCameraRecovery.tsx","utf8");
 const host=readFileSync("app/prototype/tos-vnext-integration/TosVNextIntegrationClient.tsx","utf8");
 const close=recovery.split("\n").find(line=>line.includes("function close()"));
 const submit=recovery.slice(recovery.indexOf("async function submit"),recovery.indexOf(" return <>"));
 assert(close?.includes("if(running.current||pending)return;"));
 assert(close?.includes("setOpen(false);")&&close.includes("refresh();onLock(false);"));
 assert.match(submit,/running\.current=true;[^\n]*onLock\(true\)/);
 assert.doesNotMatch(submit,/onLock\((?:false|unresolved)\)/);
 assert.deepEqual([...recovery.matchAll(/onLock\((true|false|unresolved)\)/g)].map(x=>x[1]),["false","true"]);
 assert.match(recovery,/started&&!busy&&!pending&&<AppButton variant="secondary" onClick=\{close\}/);
 assert.match(recovery,/open&&<AppSheet title=\{"Chụp bằng chứng "\+label\} onClose=\{close\}/);
 assert.match(host,/else\{setHeldShiftDate\(null\);setClockNow\(new Date\(\)\);setScheduleRefresh\(n=>n\+1\);\}/);
 assert.match(host,/setShiftLoading\(true\);setData\(\{\}\);setHomeSchedule\(null\)/);
 // The parent tears down the shift tree on unlock; no early unlock may erase a settled result.
 assert.match(submit,/setPending\(unresolved\);if\(unresolved\)/);
 assert.match(submit,/const unresolved=attempt\.current\.mayHaveSent;setPending\(unresolved\);setError/);
});

test("Missing admission never opens a preview-only camera or posts attendance",()=>{
 const shift=readFileSync("app/components/tos-vnext/TosVNextShift.tsx","utf8");
 assert.doesNotMatch(shift,/FrontCameraEvidenceContent/);
 assert.ok(shift.includes("!current&&!runtimeCameraAdmission&&currentAssignment"));
 assert.ok(shift.includes("recentlyClosed:staleAfterClose,cameraReady:!!runtimeCameraAdmission,assignmentReady:!!currentAssignment"));
 assert.ok(shift.includes('gate={shiftActionGate('));
 const retry=shift.slice(shift.indexOf("function ShiftVerificationRetry"),shift.indexOf("function TosVNextShiftBody"));
 assert.ok(retry.includes('window.location.assign("/tos/shift/today?centerId="+encodeURIComponent(centerId))'));
 assert.doesNotMatch(retry,/workforceApi|fetch\(|getUserMedia/);
});
