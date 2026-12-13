
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {expectedGreenfieldWorkerBindings,assertGreenfieldWorkerVersion,assertExactPrivateDryRun} from './team-m12-greenfield-protected-worker-provider.mjs';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const config={name:'pino-qa-m12-1-core',compatibility_date:'2026-08-13',compatibility_flags:['nodejs_compat'],vars:{APP_ENV:'production'},d1_databases:[{binding:'DB',database_id:id}],r2_buckets:[{binding:'MEDIA',bucket_name:'pino-qa-m12-1-media'}]};
const marker='PAP2724-M12-1-core-123456789abc',secrets=['STAFF_PASSWORD_PEPPER'];
const version=()=>({id,annotations:{'workers/message':marker},resources:{script_runtime:{compatibility_date:config.compatibility_date,compatibility_flags:config.compatibility_flags},bindings:expectedGreenfieldWorkerBindings(config,secrets)}});
test('private Core native binding inventory exact',()=>{assert.equal(assertGreenfieldWorkerVersion({config,version:version(),marker,secretNames:secrets}).version,id);});
test('reject live D1/R2, additional secrets, route marker drift and wrong runtime',()=>{for(const mutate of [
 v=>v.resources.bindings.find(b=>b.name==='DB').database_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
 v=>v.resources.bindings.find(b=>b.name==='MEDIA').bucket_name='pino-media',
 v=>v.resources.bindings.push({name:'NOTION_TOKEN',type:'secret_text'}),
 v=>v.annotations['workers/message']='unrelated',
 v=>v.resources.script_runtime.compatibility_date='2026-01-01',
 v=>v.resources.bindings.push({name:'OTHER',type:'service',service:'pino-core',environment:'production'})
 ]){const v=version();mutate(v);assert.throws(()=>assertGreenfieldWorkerVersion({config,version:v,marker,secretNames:secrets}),{name:'AssertionError'});}});
test('Team/Caller service binding must point to run-owned Worker and production service environment',()=>{
 const c={compatibility_date:'2026-08-13',services:[{binding:'TARGET',service:'pino-qa-m12-1-team'}]};
 const v={id,annotations:{'workers/message':marker},resources:{script_runtime:{compatibility_date:c.compatibility_date},bindings:expectedGreenfieldWorkerBindings(c)}};
 assertGreenfieldWorkerVersion({config:c,version:v,marker});
 v.resources.bindings[0].service='pino-team-os';assert.throws(()=>assertGreenfieldWorkerVersion({config:c,version:v,marker}),{name:'AssertionError'});
});
test('dry-run exact module and no accidental bundled assets',()=>{
 const d=mkdtempSync(join(tmpdir(),'pino-m12-worker-test-'));
 try{const b=Buffer.from('export default {};');writeFileSync(join(d,'README.md'),'dry run');writeFileSync(join(d,'index.js'),b);const sha=createHash('sha256').update(b).digest('hex');
 assertExactPrivateDryRun(d,'index.js',sha);mkdirSync(join(d,'assets'));assert.throws(()=>assertExactPrivateDryRun(d,'index.js',sha),{name:'AssertionError'});
 }finally{rmSync(d,{recursive:true,force:true});}
});
