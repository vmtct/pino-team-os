import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveShiftLeadBindings,shiftLeadSupplierPin,assertShiftLeadSupplierVersion,verifyShiftLeadDeployment,shiftLeadFlag,shiftLeadPin} from './pap944-shift-lead-guarded-inputs.mjs';
import {decision} from './team-supplier-preflight.mjs';
const pin='12345678-1234-1234-1234-123456789abc',other='b'+pin.slice(1);
const base={name:'pino-team-os-staging',main:'worker.team-staging.mjs',preview_urls:false,keep_vars:false,vars:{APP_ENV:'staging',BO_UI_ONLY:'enabled'},services:[{binding:'PINO_WORKFORCE_CORE',service:'pino-core-staging',entrypoint:'WorkforceControlPlane'}]};
const env={[shiftLeadFlag]:'enabled',[shiftLeadPin]:pin};
const live=version_id=>({success:true,result:{deployments:[{versions:[{version_id,percentage:100}]}]}});
test('guarded optional supplier binding and drift',()=>{
 assert.equal(resolveShiftLeadBindings(base,{}),base);
 const c=resolveShiftLeadBindings(base,env);assert.deepEqual(c.vars,{...base.vars,...env});
 assert.equal(shiftLeadSupplierPin(c),pin);assertShiftLeadSupplierVersion(c,pin);
 assert.deepEqual(decision(c,live(pin)),['READY','CORE_VERIFIED']);
 assert.deepEqual(decision(c,live(other)),['WAITING_CORE','SHIFT_LEAD']);
 assert.throws(()=>assertShiftLeadSupplierVersion(c,other));
 assert.equal(decision({...c,vars:{...c.vars,CHECKLIST_M3_RUNTIME:'enabled',CHECKLIST_M3_CORE_VERSION_ID:other}},live(pin))[0],'BLOCKED');
});
test('partial, malformed, preconfigured and non-Staging inputs fail closed',()=>{
 for(const input of [{[shiftLeadFlag]:'enabled'},{[shiftLeadPin]:pin},{...env,[shiftLeadFlag]:'true'},{...env,[shiftLeadPin]:'bogus'}])assert.throws(()=>resolveShiftLeadBindings(base,input));
 for(const c of [{...base,name:'pino-team-os'},{...base,vars:{...base.vars,APP_ENV:'production'}},{...base,keep_vars:true},{...base,services:[{...base.services[0],service:'pino-core'}]},{...base,services:[...base.services,...base.services]},{...base,vars:{...base.vars,...env}}])assert.throws(()=>resolveShiftLeadBindings(c,env));
 assert.deepEqual(decision({...base,vars:{...base.vars,[shiftLeadPin]:pin}},live(pin)),['BLOCKED','INVALID_BINDINGS']);
});
test('exact deployed binding evidence; absent, drift, duplicate fail closed',()=>{
 const c=resolveShiftLeadBindings(base,env);
 const metadata=bindings=>({success:true,result:{resources:{bindings}}});
 const bindings=Object.entries(env).map(([name,text])=>({name,text,type:'plain_text'}));
 verifyShiftLeadDeployment(c,metadata(bindings));verifyShiftLeadDeployment(base,metadata([]));
 for(const b of [[],[...bindings,bindings[0]],[bindings[0],{...bindings[1],text:other}]])assert.throws(()=>verifyShiftLeadDeployment(c,metadata(b)));
 assert.throws(()=>verifyShiftLeadDeployment(base,metadata(bindings)));
});
test('only guarded Staging workflow supplies pins and verifies preflight/CAS/readback',()=>{
 const y=readFileSync('.github/workflows/candidate-staging-deploy.yml','utf8');
 assert.ok(y.includes('TOS_SHIFT_LEAD_WORKSPACE_ADMISSION: $'+'{{ secrets.TOS_SHIFT_LEAD_WORKSPACE_ADMISSION }}'));
 assert.ok(y.includes('TOS_SHIFT_LEAD_CORE_VERSION_ID: $'+'{{ secrets.TOS_SHIFT_LEAD_CORE_VERSION_ID }}'));
 let i=-1;for(const token of ['resolveShiftLeadBindings(addStaffRecoveryMail','node scripts/team-supplier-preflight.mjs','assertShiftLeadSupplierVersion','deploy_attempted=0','verifyShiftLeadDeployment','SERVING_BOUNDARY_PASS']){const j=y.indexOf(token,i+1);assert.ok(j>i,token);i=j;}
 for(const name of ['wrangler.jsonc','wrangler.team-release.json']){const raw=readFileSync(name,'utf8');assert.ok(!raw.includes(shiftLeadFlag)&&!raw.includes(shiftLeadPin));}
});
