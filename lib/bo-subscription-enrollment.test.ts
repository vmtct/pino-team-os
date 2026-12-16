import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {enrollmentStatus,validExclusiveEnd,isEligibleClass,isActiveCenter,todayInHouseTimeZone} from "./bo-enrollment-contract";
const row={effectiveFromLocalDate:"2026-10-27",effectiveUntilExclusiveLocalDate:"2026-11-04"};
test("PAP-1035 exclusive dates show historical/upcoming/current status",()=>{
 assert.equal(enrollmentStatus(row,"2026-10-26"),"UPCOMING");
 assert.equal(enrollmentStatus(row,"2026-10-27"),"CURRENT");
 assert.equal(enrollmentStatus(row,"2026-11-03"),"CURRENT");
 assert.equal(enrollmentStatus(row,"2026-11-04"),"ENDED");
 assert.equal(enrollmentStatus({...row,effectiveUntilExclusiveLocalDate:null},"2028-01-01"),"CURRENT");
 assert.equal(validExclusiveEnd("2026-10-27","2026-10-27"),false);
 assert.equal(validExclusiveEnd("2026-10-27","2026-10-28"),true);
});
test("PAP-1035 center and Path are distinct authoritative constraints",()=>{
 const cls={status:"ACTIVE",centerId:"C1",pathProgramId:"LP-ART"};
 assert.equal(isEligibleClass(cls,"LP-ART","C1"),true);
 assert.equal(isEligibleClass(cls,"LP-PIANO","C1"),false);
 assert.equal(isEligibleClass(cls,"LP-ART","C2"),false);
 assert.equal(isEligibleClass({...cls,status:"INACTIVE"},"LP-ART","C1"),false);
});
test("PAP-1035 Vietnam-local asOf date is independent of browser timezone",()=>{
 assert.equal(todayInHouseTimeZone(new Date("2026-10-26T18:00:00Z")),"2026-10-27");
});
test("PAP-1035 Full Detail Enrollment uses shared DS and Core reads, no table clone",()=>{
 const tab=readFileSync("app/bo/subscriptions/BoSubscriptionEnrollmentTab.tsx","utf8");
 const detail=readFileSync("app/bo/components/registration/BoFullDetail.tsx","utf8");
 const api=readFileSync("lib/bo-api.ts","utf8");
 assert.match(detail, /<BoSubscriptionEnrollmentTab subscriptionId=\{record.id\}/);
 assert.match(tab,/data-bo-s3-enrollment="core"/);
 assert.match(tab,/<BoDataGrid/);
 assert.doesNotMatch(tab,/<table/);
 const native=readFileSync("app/bo/subscriptions/SubscriptionDirectoryDsa.tsx","utf8");
 assert.match(native,/<BoSubscriptionEnrollmentTab[^>]*centerId=\{centerId\}/);
 assert.match(tab,/readSubscriptionCenterDetail\(subscriptionId,centerId,ctl.signal\)/);
 for(const method of ["list","placement","capacity","attach","transfer"])
  assert.match(tab,new RegExp("client\\."+method+"\\("));
 assert.doesNotMatch(tab,/boApi\.(?:subscriptionById|subscriptionEnrollments|subscriptionPlacement|enrollmentCapacity|placeEnrollment|transferEnrollment)\(/);
 assert.match(api,/enrollments\/capacity/);
 assert.match(api,/enrollments\/bulk-preflight/);
 assert.match(tab,/effectiveUntilExclusiveLocalDate/);
 assert.match(tab,/predecessorEnrollmentId/);
});
test("PAP-1035 mutations remain separately authenticated, replay same key and version",()=>{
 const tab=readFileSync("app/bo/subscriptions/BoSubscriptionEnrollmentTab.tsx","utf8");
 assert.match(tab,/crypto\.randomUUID\(\),policyEffectiveAt:new Date\(\)\.toISOString\(\)/);
 assert.match(tab,/policyEffectiveAt:attempt.policyEffectiveAt/);
 assert.match(tab,/if\(pending\)/);
 assert.match(tab,/attempt.key/);
 assert.doesNotMatch(tab,/activateSubscription|Kích hoạt|action==="activate"/);
 assert.match(tab,/assertCenterDetail\(subscription,subscriptionId,centerId\)/);
 assert.doesNotMatch(tab,/historicalCenters|selectedCenterId/);
 assert.doesNotMatch(tab,/createBillingSale/);
});

test("PAP-1104 Founder Enrollment UI omits day-status controls and End action, while preserving Core end contract",()=>{
 const tab=readFileSync("app/bo/subscriptions/BoSubscriptionEnrollmentTab.tsx","utf8");
 const quick=readFileSync("app/bo/components/registration/BoQuickView.tsx","utf8");
 const api=readFileSync("lib/bo-api.ts","utf8");
 assert.doesNotMatch(tab,/Trạng thái theo ngày|Xem tại ngày|setAsOf|open\("end"|boApi\.endEnrollment/);
 assert.doesNotMatch(tab,/Kết thúc Enrollment|Kết thúc trước ngày \(exclusive\)|sub-enroll-end-date/);
 assert.match(tab,/hideDetailAction/);
 assert.match(quick,/hideDetailAction/);
 assert.match(tab,/label:"Enrollment ID"/);
 assert.match(tab,/header:"Thao tác"/);
 assert.match(tab,/onClick=\{\(\)=>open\("transfer",r\)\}/);
 assert.match(tab,/placement\.effectiveEnrollmentCount/);
 assert.match(api,/endEnrollment/);
});
test("PAP-1104 Attach has no end-date input; Transfer retains derived exclusive-date contract",()=>{
 const tab=readFileSync("app/bo/subscriptions/BoSubscriptionEnrollmentTab.tsx","utf8");
 assert.doesNotMatch(tab,/endDate|effectiveUntilExclusiveLocalDate:attempt.date/);
 assert.match(tab,/transferLocalDate:attempt.date/);
 assert.match(tab,/predecessorEnrollmentId/);
 assert.match(tab,/crypto\.randomUUID/);
});

test("PAP-1036 bootstrap Center status lowercase active is valid, inactive rejected",()=>{
 assert.equal(isActiveCenter({status:"active"}),true);
 assert.equal(isActiveCenter({status:"ACTIVE"}),true);
 assert.equal(isActiveCenter({status:"inactive"}),false);
 const tab=readFileSync("app/bo/subscriptions/BoSubscriptionEnrollmentTab.tsx","utf8");
 assert.match(tab,/scope\.centers\.filter\(c=>c.id===centerId&&isActiveCenter\(c\)\)/);
 assert.match(tab,/if\(centers.length!==1\)throw/);
});

test("PAP-2869 Enrollment Quick View uses shared property rows and permission-gated paired controls",()=>{
 const tab=readFileSync("app/bo/subscriptions/BoSubscriptionEnrollmentTab.tsx","utf8");
 assert.match(tab,/<PropertySections variant="drawer"/);
 assert.match(tab,/useBoEditPermission\("membership.subscription.manage"\)/);
 assert.match(tab,/scheduleEligible=canManageEnrollment&&/);
 assert.match(tab,/canEdit=\{field=>scheduleEligible&&/);
 assert.match(tab,/directControl=\{field=>schedule\?\.rowId===active.id/);
 assert.match(tab,/personalStart[\s\S]*type="time"/);
 assert.match(tab,/personalEnd[\s\S]*type="time"/);
 assert.match(tab,/action:"schedule"[\s\S]*minutes:scheduleEnd-scheduleStart/);
});