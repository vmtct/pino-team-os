import test from "node:test";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {staffRegistrationShareUrl,copyStaffRegistrationShareUrl,STAFF_REGISTRATION_STAGING_URL} from "../app/bo/staff/staff-registration-share";
test("PAP-2764 exact Staging-only BO origin; no host substring or query spoof",()=>{
  assert.equal(staffRegistrationShareUrl("https://bo.staging.pinohouse.art"),STAFF_REGISTRATION_STAGING_URL);
  for(const origin of ["https://bo.pinohouse.art","https://ho.staging.pinohouse.art","https://tos.staging.pinohouse.art","https://bo.staging.pinohouse.art.evil.invalid","http://bo.staging.pinohouse.art","https://bo.staging.pinohouse.art/?origin=bo","null","http://desktop-isrdren:8800"]){
    assert.equal(staffRegistrationShareUrl(origin),null);
  }
  assert.equal(staffRegistrationShareUrl("http://desktop-isrdren:8800",true),STAFF_REGISTRATION_STAGING_URL);
  assert.equal(staffRegistrationShareUrl("http://desktop-isrdren.tail3ee007.ts.net:8800",true),STAFF_REGISTRATION_STAGING_URL);
  assert.equal(staffRegistrationShareUrl("https://bo.staging.pinohouse.art",true),null);
});
test("PAP-2764 clipboard reports success only after exact URL write; denied, missing, local preview never claim success",async()=>{
  const writes:string[]=[];
  const clipboard={async writeText(value:string){writes.push(value);}};
  assert.equal(await copyStaffRegistrationShareUrl(STAFF_REGISTRATION_STAGING_URL,clipboard),"copied");
  assert.equal(await copyStaffRegistrationShareUrl(STAFF_REGISTRATION_STAGING_URL,undefined),"manual");
  assert.equal(await copyStaffRegistrationShareUrl(STAFF_REGISTRATION_STAGING_URL,{async writeText(){throw Error("denied");}}),"manual");
  assert.equal(await copyStaffRegistrationShareUrl(STAFF_REGISTRATION_STAGING_URL,clipboard,true),"preview");
  assert.equal(await copyStaffRegistrationShareUrl("https://join.pinohouse.art/staff/register",clipboard),"manual");
  assert.deepEqual(writes,[STAFF_REGISTRATION_STAGING_URL]);
});
test("PAP-2764 Manager preview removes the misleading intake card without deleting Founder controls",()=>{
  const manager=readFileSync("app/bo/workforce/staffs/StaffDirectoryReviewContent.tsx","utf8");
  const native=readFileSync("app/bo/staff/StaffRegistrationSection.tsx","utf8");
  assert.doesNotMatch(manager,/<StaffRegistrationIntakeToggle\b/);
  assert.match(manager,/registration=\{<CenterReview\b/);
  assert.match(native,/if\(mode==="founder"\)return <><StaffRegistrationIntakeToggle\/><StaffRegistrationReviewQueue\/><\/>/);
  assert.match(native,/toolbarActions=\{<>\{shareUrl\?<StaffRegistrationShareAction/);
});