import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolvePersonAccountReviewBindings as resolve,verifyPersonAccountReviewDeployment as verify,flag,fixture} from "./pap2816-person-account-guarded-inputs.mjs";
const base=JSON.parse(readFileSync(new URL("../wrangler.ho-staging.json",import.meta.url),"utf8"));
const id="12345678-abcd-7000-8000-123456789abc",on={[flag]:"1",[fixture]:id};
const version=(c)=>({success:true,result:{resources:{bindings:[{name:"APP_ENV",type:"plain_text",text:"staging"},{name:"PINO_BO_CORE",type:"service",service:"pino-core-staging",entrypoint:"BoAccessControlPlane"},...Object.entries(c.vars).filter(([k])=>k===flag||k===fixture).map(([name,text])=>({name,type:"plain_text",text}))]}}});
test("default off and valid dormant pin do not change config",()=>{assert.equal(resolve(base,{}),base);assert.equal(resolve(base,{[fixture]:id}),base);verify(base,version(base));});
test("exact protected inputs add only two vars, preserve existing binds and do not mutate base",()=>{const c=resolve(base,on);assert.deepEqual(c,{...base,vars:{...base.vars,...on}});assert.equal(Object.hasOwn(base.vars,flag),false);verify(c,version(c));});
test("reject tracked flags, wrong environment or service, and incomplete or malformed activation",()=>{
 for(const b of [{...base,name:"pino-team-os"},{...base,keep_vars:true},{...base,vars:{...base.vars,APP_ENV:"production"}},{...base,vars:{...base.vars,[flag]:"1"}},{...base,services:base.services.map(s=>s.binding==="PINO_BO_CORE"?{...s,service:"pino-core"}:s)}])assert.throws(()=>resolve(b,on));
 for(const i of [{[flag]:"1"},{...on,[flag]:"true"},{...on,[fixture]:"bad"},{...on,[fixture]:"00000000-0000-7000-8000-000000000001"},{[fixture]:"bad"}])assert.throws(()=>resolve(base,i));
});
test("serving readback rejects missing, wrong, duplicate or unexpectedly enabled inputs",()=>{const c=resolve(base,on),v=version(c);assert.throws(()=>verify(base,v));assert.throws(()=>verify(c,version(base)));const wrong=structuredClone(v);wrong.result.resources.bindings.find(b=>b.name===fixture).text="wrong";assert.throws(()=>verify(c,wrong));const dup=structuredClone(v);dup.result.resources.bindings.push(dup.result.resources.bindings.find(b=>b.name===flag));assert.throws(()=>verify(c,dup));});
test("only guarded CD composes protected inputs and verifies returned version; PR and CD run tests",()=>{const cd=readFileSync(new URL("../.github/workflows/candidate-staging-deploy.yml",import.meta.url),"utf8"),ci=readFileSync(new URL("../.github/workflows/pr-validation.yml",import.meta.url),"utf8");for(const k of [flag,fixture])assert.ok(cd.includes(k+": ${{ secrets."+k+" }}"));assert.ok(cd.includes("resolvePersonAccountReviewBindings(resolveStudentHouseReviewBindings("));assert.ok(cd.includes("verifyPersonAccountReviewDeployment(JSON.parse"));for(const w of [cd,ci])assert.ok(w.includes("node --test scripts/pap2816-person-account-guarded-inputs.test.mjs"));});
