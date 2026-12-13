/** Exact new route/fixture/source contract and legacy rejection. */
import test from "node:test";
import assert from "node:assert/strict";
import {createRegistration} from "./m1-preview-provenance.mjs";
const rev="a".repeat(40),origin="http://desktop-isrdren:8800";
const common={schema:"lib/pap2768-student-house-gift.ts",fixture:"lib/pap2768-student-house-gift-review.ts",entry:"scripts/native-m1-local/pap2768-student-house-entry.tsx",adapter:"scripts/native-m1-local/pap2768-student-house-review.tsx",journey:"lib/pap2768-student-house-journey-review.ts",art:"lib/pap2768-student-house-review-art.ts",builder:"scripts/build-native-m1-student-house.mjs"};
const station={jiraTask:"PAP-2768",epicCode:"PNR-TV",surface:"tos",sourceRevision:rev,reviewUrl:origin+"/tos/station/overview",fixtureId:"STUDENT-HOUSE-GIFT-MOCK-001",sourceFiles:{route:"app/tos/[[...segments]]/page.tsx",renderer:"app/components/tos-vnext/TosVNextStation.tsx",...common}};
const tv={...station,surface:"pinoria-tv",reviewUrl:origin+"/tv/house-ambient/tvp2-house-ambient-pap2768-mock-001",sourceFiles:{route:"app/tv/house-ambient/[policyRef]/page.tsx",renderer:"app/pinoria-tv/dressing-avatar-scene.tsx",...common}};
const make=s=>createRegistration(s,rev,p=>Buffer.from(p),[{path:"index.html",bytes:Buffer.from("synthetic")}]);
test("exact route pair, committed source roles, no runtime approval",()=>{for(const s of [station,tv]){const r=make(s);assert.equal(r.reviewUrl,s.reviewUrl);assert.equal(Object.keys(r.sourceFiles).length,9);assert.equal(r.admissionVerified,false);assert.equal(r.founderGate,"PENDING_MANUAL");}});
test("wrong identities, arbitrary TV/Station routes and source substitution denied",()=>{for(const s of [station,tv])for(const delta of [{jiraTask:"PAP-2450"},{epicCode:"PLT-TOS"},{fixtureId:"PAYROLL-CAMERA-MOCK-001"},{reviewUrl:origin+"/tos"},{reviewUrl:origin+"/tos/station/students"},{reviewUrl:origin+"/tv/house-ambient/real-policy"},{reviewUrl:s.reviewUrl+"?centerId=real"},{sourceFiles:{...s.sourceFiles,route:"app/bo/staff/page.tsx"}},{sourceFiles:{...s.sourceFiles,entry:"scripts/evil.tsx"}}])assert.throws(()=>make({...s,...delta}));});
