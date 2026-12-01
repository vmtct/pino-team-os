/** PAP-2491: BO dossier review is bound to the already-admitted Center. */
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildSync} from "esbuild";
const {outputFiles}=buildSync({entryPoints:["app/bo/workforce/staffs/staff-dossier-inline-m1-fixture.ts"],bundle:true,platform:"node",format:"esm",write:false});
const {createStaffDossierInlineM1Fixture}=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].text).toString("base64"));
const C="00000000-0000-7000-8000-000000000001",S="STAFF-DIRECTORY-MOCK-001";
test("isolated dossier attached to exact admitted Center, no cross-Center access",()=>{
 const f=createStaffDossierInlineM1Fixture(C),s=f.read(C,S);
 assert.equal(s.centerId,C);
 assert.throws(()=>f.read("STAFF-MOCK-CENTER",S));
 assert.throws(()=>f.read("00000000-0000-7000-8000-000000000002",S));
 assert.throws(()=>f.edit("STAFF-MOCK-CENTER",S,1,"gender","MALE"));
 const after=f.edit(C,S,1,"gender","MALE");
 assert.equal(after.current.gender,"MALE");assert.equal(after.original.gender,"FEMALE");
 assert.equal(createStaffDossierInlineM1Fixture(C).read(C,S).current.gender,"FEMALE");
});
test("existing server proof and fresh client check remain before staged synthetic dossier",()=>{
 const page=readFileSync("app/bo/workforce/staffs/page.tsx","utf8"),stage=readFileSync("app/bo/workforce/staffs/StaffDirectoryStageReview.tsx","utf8"),entry=readFileSync("app/bo/workforce/staffs/StaffDirectoryReviewContent.tsx","utf8");
 assert.match(page,/await authorizeStaffStageReview/);
 assert.match(stage,/await verifyStaffStageReview/);
 assert.match(stage,/createBoStaffReviewController\(centerId,verified\)/);
 assert.match(entry,/stageProof\?\.surface==="BO"&&stageProof\.centerId===centerId/);
 assert.match(entry,/createStaffDossierInlineM1Fixture\(centerId\)/);
 assert.match(entry,/options\.centerId!==centerId/);
 assert.match(stage,/proof\.centerId===selected&&candidate===selected/);
 assert.doesNotMatch(entry,/fetch\(|localStorage|sessionStorage/);
});
test("native underline dossier fields, no Save/Cancel blocks, blur/Enter and Escape",()=>{
 const editor=readFileSync("app/bo/workforce/staffs/StaffDossierInlineSection.tsx","utf8");
 assert.match(editor,/className:"pds-direct-field","data-pds-appearance":"underline"/);
 assert.match(editor,/data-tdd-direct-field=\{field\}/);
 assert.match(editor,/onBlur=\{\(\)=>\{if\(cancelled.current\)/);
 assert.match(editor,/e.key==="Enter"/);assert.match(editor,/e.key==="Escape"/);
 assert.match(editor,/onChange=\{e=>commit\(e.target.value/);
 assert.match(editor,/fixture\.edit\(centerId,recordId,version,field,value\)/);
 assert.doesNotMatch(editor,/<button|primary-btn|secondary-btn|edit-input/);
});
