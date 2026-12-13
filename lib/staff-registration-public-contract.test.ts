import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { hasAffirmativeStaffRegistrationConsent, parseStaffRegistrationGender } from "./staff-registration-core";

test("public Staff registration status exposes only intake decision and minimal Center options", () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), "app/api/staff-registration/route.ts"),
    "utf8",
  );
  assert.match(source, /data: \{ enabled: state\.enabled, centers: centers\.map/);
  assert.doesNotMatch(source, /data: state/);
  assert.doesNotMatch(source, /updatedByUserId|version: state\.version|updatedAt: state\.updatedAt/);
});

test("public Staff registration forwards the Founder-approved local password contract", () => {
  const binding = fs.readFileSync(path.join(process.cwd(), "lib/staff-registration-core.ts"), "utf8");
  const route = fs.readFileSync(path.join(process.cwd(), "app/api/staff-registration/route.ts"), "utf8");
  const page = fs.readFileSync(path.join(process.cwd(), "app/staff/register/page.tsx"), "utf8");
  assert.match(binding, /email: string;\s+password: string;\s+mobile: string \\| null;/);
  assert.match(route, /password !== confirmPassword/);
  assert.match(route, /value\.length < 10 \|\| value\.length > 128/);
  assert.match(route, /return \{ selectedCenterId, displayLabel, email, password, mobile,/);
  assert.match(page, /name="password" type="password" autoComplete="new-password" minLength=\{10\} maxLength=\{128\}/);
  assert.match(page, /name="confirmPassword" type="password" autoComplete="new-password" minLength=\{10\} maxLength=\{128\}/);
});

test("registration PII requiredness lives in the form, not Core transport",()=>{
 const binding=fs.readFileSync(path.join(process.cwd(),"lib/staff-registration-core.ts"),"utf8");
 const route=fs.readFileSync(path.join(process.cwd(),"app/api/staff-registration/route.ts"),"utf8");
 const page=fs.readFileSync(path.join(process.cwd(),"app/staff/register/page.tsx"),"utf8");
 for(const field of ["dateOfBirth","currentAddress","governmentIdNumber","bankName","bankAccountNumber","bankAccountHolder"]){
   assert.ok(binding.includes(field+": string | null;"),field+" remains nullable in API");
   assert.ok(route.includes('optional(form, "'+field+'"'),field+" uses optional transport");
   assert.ok(new RegExp('name="'+field+'"[^>]*required').test(page),field+" stays required on FE");
 }
 for(const field of ["governmentIdFront","governmentIdBack"]){
   assert.ok(binding.includes(field+": StaffRegistrationDocumentInput | null;"));
   assert.ok(page.includes('name="'+field+'"'));
 }
 assert.match(route,/!hasAffirmativeStaffRegistrationConsent\(form\)/);
});

test("Center picker is required with no default, exact one canonical value forwarded, no private directory fields",()=>{
 const route=fs.readFileSync(path.join(process.cwd(),"app/api/staff-registration/route.ts"),"utf8");
 const page=fs.readFileSync(path.join(process.cwd(),"app/staff/register/page.tsx"),"utf8");
 assert.match(route,/form\.getAll\("selectedCenterId"\)\.length !== 1/);
 assert.match(route,/centers\.map\(\(\{id,displayName\}\)=>\(\{id,displayName\}\)\)/);
 assert.match(page,/name="selectedCenterId"[^>]*required/);
 assert.match(page,/<option value="">Chọn cơ sở<\/option>/);
 assert.match(page,/useState\(""\)/);
});

test("registration consent uses only one affirmative checkbox and forwards an explicit true",()=>{
  const cases: Array<[string, string[], boolean]> = [
    ["affirmative", ["yes"], true],
    ["missing", [], false],
    ["negative", ["no"], false],
    ["empty", [""], false],
    ["duplicate affirmative", ["yes", "yes"], false],
    ["mixed", ["yes", "no"], false],
    ["reverse mixed", ["no", "yes"], false],
    ["case mismatch", ["YES"], false],
  ];
  for (const [label, values, expected] of cases) {
    const form = new FormData();
    form.set("consentAccepted", "true");
    for (const value of values) form.append("confirmAccuracy", value);
    assert.equal(hasAffirmativeStaffRegistrationConsent(form), expected, label);
  }
  const file = new FormData();
  file.append("confirmAccuracy", new Blob(["yes"]), "checkbox.txt");
  assert.equal(hasAffirmativeStaffRegistrationConsent(file), false);
  const binding = fs.readFileSync(path.join(process.cwd(), "lib/staff-registration-core.ts"), "utf8");
  const route = fs.readFileSync(path.join(process.cwd(), "app/api/staff-registration/route.ts"), "utf8");
  assert.match(binding, /consentAccepted: true;/);
  assert.match(route, /if \(!hasAffirmativeStaffRegistrationConsent\(form\)\) throw new ValidationError/);
  assert.match(route, /governmentIdFront, governmentIdBack, consentAccepted: true \};/);
  assert.doesNotMatch(route, /form\.get(?:All)?\("consentAccepted"\)/);
});

test("PAP-2488 canonical public gender field is optional and rejects ambiguous/non-string input",()=>{
  for(const [values,expected] of [[[],{valid:true,value:null}],[[""],{valid:true,value:null}],[["MALE"],{valid:true,value:"MALE"}],[["FEMALE"],{valid:true,value:"FEMALE"}],[["male"],{valid:false}],[["OTHER"],{valid:false}],[[" MALE"],{valid:false}],[["MALE","MALE"],{valid:false}],[["","FEMALE"],{valid:false}]] as const){
    const form=new FormData();for(const value of values)form.append("gender",value);assert.deepEqual(parseStaffRegistrationGender(form),expected);
  }
  const file=new FormData();file.append("gender",new Blob(["MALE"]),"gender.txt");assert.deepEqual(parseStaffRegistrationGender(file),{valid:false});
  const route=fs.readFileSync(path.join(process.cwd(),"app/api/staff-registration/route.ts"),"utf8");
  const page=fs.readFileSync(path.join(process.cwd(),"app/staff/register/page.tsx"),"utf8");
  assert.match(route,/const gender = parseStaffRegistrationGender\(form\)/);assert.match(route,/gender: gender.value/);
  assert.match(page,/<select name="gender" defaultValue="">/);assert.doesNotMatch(page,/localReview&&<label>Giới tính/);
  assert.doesNotMatch(page,/name="gender"[^>]*required/);
});
