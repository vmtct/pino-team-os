import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {legacyTosStaffDestination as destination} from "./pap2914-legacy-tos-staff-entry";
const center="01a208c1-8909-7aee-891b-109558e986f9";
const actor={staffMemberId:"staff",founderMode:false,centers:[{id:center}]};
test("legacy Staff login goes to canonical Home and scoped extra-time returns to Income",()=>{
 assert.equal(destination({},actor),"/tos");
 assert.equal(destination({centerId:center},actor),"/tos?centerId="+center);
 assert.equal(destination({from:"extra-time",centerId:center},actor),"/tos/shift/income?centerId="+center);
});
test("legacy routing never accepts a foreign, ambiguous, malformed or caller controlled route",()=>{
 for(const q of [{centerId:"bad"},{centerId:"01a208c1-8909-7aee-891b-109558e986f8"},{centerId:[center,center]},{from:["extra-time","extra-time"],centerId:center},{from:"extra-time"},{centerId:center,from:"bad"},{centerId:center,returnTo:"https://evil.invalid"},{cameraReview:"1"}])assert.equal(destination(q,actor),null);
 assert.equal(destination({}, {...actor,founderMode:true}),null);
 assert.equal(destination({}, {...actor,staffMemberId:null}),null);
});
test("legacy page uses real server gate before redirect and canonical Home opens server-scoped Shift",()=>{
 const page=readFileSync("app/tos-v4/page.tsx","utf8");
 const integration=readFileSync("app/prototype/tos-vnext-integration/TosVNextIntegrationClient.tsx","utf8");
 assert.ok(page.indexOf("actor=await authorizeTosV4Staging")<page.indexOf("redirect(destination)"));
 assert.match(page,/incoming.get\("host"\)===TOS_STAGING_RETURN_HOST&&actor.founderMode!==true/);
 assert.match(integration,/canonicalEntry&&next==="shift"\)\{router.push\(tosVNextScopedHref\("\/tos\/shift\/today",centerId\)\)/);
});

test("PAP-3039 route changes keep Center scope and reset the screen without a document reload",()=>{
 const ui=readFileSync("app/prototype/tos-vnext-integration/TosVNextIntegrationClient.tsx","utf8");
 const page=readFileSync("app/tos/[[...segments]]/page.tsx","utf8");
 for(const destination of ['"/tos/shift/today"','"/tos/classroom"','path']){
  assert.ok(ui.includes('router.push(tosVNextScopedHref('+destination+',centerId))'));
 }
 assert.ok(ui.includes('router.push(tosVNextScopedHref("/tos",centerId||null))'));
 assert.ok(ui.includes('if(interactionHeld.current||id===initialShiftTab)return'));
 assert.ok(page.includes('key={tosVNextScopedHref(entry.route.path,entry.centerId)}'));
 assert.ok(ui.includes('if(loading&&canonicalEntry&&(app==="shift"||app==="classroom"))'));
});
