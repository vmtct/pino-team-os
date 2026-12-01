import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildSync} from "esbuild";
const {outputFiles}=buildSync({entryPoints:["app/bo/workforce/staffs/staff-assignment-m1-fixture.ts"],bundle:true,platform:"node",format:"esm",write:false});
const {createStaffAssignmentM1Fixture,STAFF_ASSIGNMENT_MOCK_ID}=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].text).toString("base64"));
const S="STAFF-DIRECTORY-MOCK-001",C="STAFF-MOCK-CENTER";
function request(f){const r=f.read(S,C);return {staffId:S,centerId:C,accountId:r.snapshot.accountId,assignmentId:STAFF_ASSIGNMENT_MOCK_ID,expectedVersion:r.snapshot.revision,roleId:r.roleId,scopeKey:r.scopeKey};}
test("post-approval synthetic role and scope replacements preserve employment and affiliation",()=>{
 const f=createStaffAssignmentM1Fixture(C),a=request(f);
 const b=f.replace({...a,roleId:"STAFF-ROLE-MOCK-002"});
 assert.equal(b.roleId,"STAFF-ROLE-MOCK-002");assert.equal(b.scopeKey,"CENTER");
 const after=f.replace({...request(f),scopeKey:"STAFF-CLASS-MOCK-001"});
 assert.equal(after.snapshot.assignments.length,1);assert.equal(after.scopeKey,"STAFF-CLASS-MOCK-001");assert.equal(after.snapshot.revision,3);assert.equal(after.snapshot.employment,"active");assert.deepEqual(after.snapshot.affiliationIds,[C]);
 assert.throws(()=>f.replace(a));assert.equal(f.read(S,C).snapshot.revision,3);
});
test("reject foreign staff/Center/account, protected or unknown role, global/foreign scope",()=>{
 const f=createStaffAssignmentM1Fixture(C),a=request(f);
 for(const bad of [{staffId:"STAFF-DOSSIER-MOCK-001"},{staffId:"foreign"},{centerId:"foreign"},{accountId:"foreign"},{assignmentId:"foreign"},{roleId:"founder"},{scopeKey:"GLOBAL"},{scopeKey:"foreign"}])assert.throws(()=>f.replace({...a,...bad}));
 assert.equal(f.read(S,C).snapshot.revision,1);assert.throws(()=>f.read("foreign",C));
});
test("only approved detail mounts assignment fields, direct native style, no live mutation",()=>{
 const editor=readFileSync("app/bo/workforce/staffs/StaffAssignmentFields.tsx","utf8"),controller=readFileSync("app/bo/workforce/staffs/StaffDirectoryReviewContent.tsx","utf8"),detail=readFileSync("app/bo/workforce/staffs/StaffLifecycleDetail.tsx","utf8");
 assert.match(editor,/data-pds-appearance":"underline"/);assert.match(editor,/fixture\.replace/);assert.doesNotMatch(editor,/fetch\(|boApi\.|localStorage|sessionStorage|<button/);
 assert.match(controller,/dossier\?createStaffAssignmentM1Fixture\(centerId\):undefined/);
 assert.match(controller,/role:assignment\?\.read/);
 assert.match(detail,/assignment&&centerId&&<StaffAssignmentFields/);
 assert.doesNotMatch(controller,/dossierContent=\{[^\n]+StaffAssignmentFields/);
});
test("deduplicate active fields and pending metadata; unchanged original values are not repeated",()=>{
 const detail=readFileSync("app/bo/workforce/staffs/StaffLifecycleDetail.tsx","utf8"),dossier=readFileSync("app/bo/workforce/staffs/StaffDossierInlineSection.tsx","utf8"),queue=readFileSync("app/bo/staff/StaffRegistrationSection.tsx","utf8");
 assert.match(detail,/!hasDossier\?\[\{key:"displayLabel"/);assert.match(detail,/!hasDossier\?\[\{key:"email"/);assert.match(detail,/!assignment\?\[\{key:"role"/);
 assert.match(dossier,/propsFor\(changedFields,true\)/);assert.match(dossier,/registrationCenterInHistory/);assert.match(queue,/dossierView\?\?\(/);
});
