import test from "node:test";
import assert from "node:assert/strict";
import {createRegistration} from "./m1-preview-provenance.mjs";
const revision="a".repeat(40);
const spec={jiraTask:"PAP-2488",epicCode:"PLT-PERSON",surface:"staff-registration",reviewUrl:"http://desktop-isrdren:8800/staff/register",sourceRevision:revision,fixtureId:"STAFF-REGISTRATION-MOCK-001",sourceFiles:{route:"app/staff/register/page.tsx",renderer:"app/staff/register/page.tsx",schema:"lib/staff-registration-gender.ts",fixture:"app/staff/register/staff-registration-review-fixture.ts"}};
const assets=[{path:"index.html",bytes:Buffer.from("offline")}];
const make=p=>createRegistration({...spec,...p},revision,path=>Buffer.from(path),assets);
test("PAP-2490 exact Staff registration provenance remains offline only",()=>{const r=make({});assert.equal(r.surface,"staff-registration");assert.equal(r.founderGate,"PENDING_MANUAL");assert.equal(r.servingVerified,false);assert.equal(r.admissionVerified,false);});
test("PAP-2490 rejects all non-exact ownership, surface, route and source identities",()=>{for(const p of [{jiraTask:"PAP-2490"},{epicCode:"WFM-ONB"},{fixtureId:"STAFF-MOCK-001"},{surface:"bo"},{reviewUrl:spec.reviewUrl+"?m1Preview=1"},{reviewUrl:spec.reviewUrl+"/"},{reviewUrl:"http://desktop-isrdren:8800/staff/login"},{reviewUrl:"https://join.pinohouse.art/staff/register"},{sourceFiles:{...spec.sourceFiles,route:"app/bo/staff/page.tsx"}}])assert.throws(()=>make(p));});
