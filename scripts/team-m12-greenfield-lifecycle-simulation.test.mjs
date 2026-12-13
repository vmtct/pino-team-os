
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {simulateGreenfieldLifecycle,exactResources} from './team-m12-greenfield-lifecycle-simulation.mjs';
const fixture=JSON.parse(readFileSync(new URL('./fixtures/pap2724-greenfield-topology-draft.json',import.meta.url)));
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function harness({createFault,removeFault,authorityFault,perimeterFault,observeFault,journalFault,preexisting,driftAfterCreate}={}){
 const state=new Map(),trace=[],journal=[];let seq=0,perimeterReads=0;
 const plan=structuredClone(fixture),planHash=digest(plan);
 const make=s=>({kind:'OWNED',name:s.name,type:s.type,providerKey:'simulated-'+s.key,creationFingerprint:digest([s.name,++seq]),readbackSha256:digest(s.name)});
 if(preexisting){const s=exactResources(plan).find(x=>x.key===preexisting);state.set(s.key,make(s));}
 const absent=s=>({kind:'ABSENT',name:s.name,type:s.type,readbackSha256:digest(['absent',s.key])});
 const adapter={kind:'LOCAL_FAULT_INJECTION_ADAPTER',
 async readAuthority(purpose){trace.push('auth:'+purpose);if(authorityFault?.(purpose,trace))throw Error('sim auth fault');return {kind:'SIMULATED_ADMISSION',purpose,runId:plan.runId,planHash};},
 async readPerimeter(){perimeterReads++;return {kind:'SIMULATED_PERIMETER',servingPinsSha256:digest('pins'),perimeterSha256:digest(perimeterFault?.(perimeterReads)?'drift':'perimeter')};},
 async observe(s){trace.push('observe:'+s.key);if(observeFault?.(s,trace))throw Error('sim read failure');return structuredClone(state.get(s.key)??absent(s));},
 async create(s){trace.push('create:'+s.key);assert.ok(!state.has(s.key));if(createFault?.key===s.key&&createFault.mode==='noeffect')throw Error('sim create failure');const a=make(s);state.set(s.key,a);if(createFault?.key===s.key&&createFault.mode==='lost')throw Error('sim response lost');if(driftAfterCreate===s.key){state.set(s.key,make(s));}return structuredClone(a);},
 async remove(s,expected){trace.push('delete:'+s.key);assert.deepEqual(state.get(s.key),expected);if(removeFault?.key===s.key&&removeFault.mode==='noeffect')throw Error('sim remove failure');state.delete(s.key);if(removeFault?.key===s.key&&removeFault.mode==='lost')throw Error('sim remove response lost');},
 async observeNativeAndAssets(){trace.push('native');return {kind:'SIMULATED_NATIVE_AND_ASSET_OBSERVATION',roles:3,assets:297,roleAndCenterDenials:true,sessionRevocation:true,businessActionQualification:'NOT_RUN'};}
 };
 const record=async o=>{if(journalFault?.(o))throw Error('sim journal fault');journal.push(o);};
 return {plan,state,trace,journal,adapter,async run(){const r=await simulateGreenfieldLifecycle({plan,adapter,record});assert.equal(r.hostedAuthorized,false);assert.equal(r.releaseAuthorized,false);assert.equal(r.providerMutation,false);for(const s of Object.values(r.states)){assert.ok(s.createAttempts<=1);assert.ok(s.deleteAttempts<=1);}return r;}};
}
test('success reverse cleanup and exact journal-before-write',async()=>{const h=harness();const r=await h.run();assert.equal(r.outcome,'SIMULATION_PASS');assert.equal(h.state.size,0);assert.deepEqual(h.trace.filter(x=>x.startsWith('create:')),['create:d1','create:media','create:staffDocs','create:memberMedia','create:core','create:team','create:caller']);assert.deepEqual(h.trace.filter(x=>x.startsWith('delete:')),['delete:caller','delete:team','delete:core','delete:memberMedia','delete:staffDocs','delete:media','delete:d1']);assert.equal(h.journal.filter(x=>x.stage==='CREATE_ARMED').length,7);assert.equal(h.journal.filter(x=>x.stage==='DELETE_ARMED').length,7);});
test('no create without separate cleanup admission',async()=>{const h=harness({authorityFault:p=>p==='CLEANUP'});const r=await h.run();assert.equal(r.outcome,'HOLD');assert.ok(!h.trace.some(x=>x.startsWith('create:')));});
test('pre-existing resource: no writes',async()=>{const h=harness({preexisting:'core'});const r=await h.run();assert.equal(r.outcome,'HOLD');assert.equal(h.state.size,1);assert.ok(!h.trace.some(x=>/^(create|delete):/.test(x)));});
test('lost create without native ownership response: no delete of uncertain object or dependency',async()=>{const h=harness({createFault:{key:'team',mode:'lost'}});const r=await h.run();assert.equal(r.outcome,'HOLD');assert.equal(r.states.team.status,'UNKNOWN');assert.ok(h.state.has('team'));assert.ok(h.state.has('core'));assert.ok(!h.trace.includes('delete:team'));assert.ok(!h.trace.includes('delete:core'));});
test('failed create and observed absence: remove all proven preceding resources, no retry',async()=>{const h=harness({createFault:{key:'core',mode:'noeffect'}});const r=await h.run();assert.equal(r.outcome,'HOLD');assert.equal(r.states.core.status,'NOT_APPLIED');assert.equal(h.state.size,0);assert.equal(h.trace.filter(x=>x==='create:core').length,1);});
test('create readback ownership drift is quarantined',async()=>{const h=harness({driftAfterCreate:'core'});const r=await h.run();assert.equal(r.outcome,'HOLD');assert.equal(r.states.core.status,'UNKNOWN');assert.ok(!h.trace.includes('delete:core'));assert.ok(h.state.has('d1'));});
test('lost remove response with independent absence is clean',async()=>{const h=harness({removeFault:{key:'caller',mode:'lost'}});const r=await h.run();assert.equal(r.outcome,'SIMULATION_PASS');assert.equal(h.state.size,0);});
test('failed remove blocks dependent cleanup and no repeat delete',async()=>{const h=harness({removeFault:{key:'caller',mode:'noeffect'}});const r=await h.run();assert.equal(r.outcome,'HOLD');assert.equal(r.states.caller.status,'UNKNOWN_DELETE');assert.ok(!h.trace.includes('delete:team'));assert.equal(h.trace.filter(x=>x==='delete:caller').length,1);});
test('journal failure before arm prevents create',async()=>{const h=harness({journalFault:o=>o.stage==='CREATE_ARMED'&&o.key==='core'});const r=await h.run();assert.equal(r.outcome,'HOLD');assert.ok(!h.trace.includes('create:core'));assert.equal(h.state.size,0);});
test('perimeter drift prevents further create but known cleanup remains eligible',async()=>{const h=harness({perimeterFault:n=>n>=4});const r=await h.run();assert.equal(r.outcome,'HOLD');assert.equal(h.state.size,0);assert.ok(h.trace.filter(x=>x.startsWith('create:')).length<7);assert.equal(r.finalPerimeter,false);});
test('cleanup authority revoked after creation: no cleanup mutation',async()=>{const h=harness({authorityFault:(p,t)=>p==='CLEANUP'&&t.includes('native')});const r=await h.run();assert.equal(r.outcome,'HOLD');assert.equal(h.state.size,7);assert.ok(!h.trace.some(x=>x.startsWith('delete:')));});
test('reject live binding, namespace or public ingress changes',()=>{for(const change of [p=>p.configs.team.services[0].service='pino-core',p=>p.configs.core.workers_dev=true,p=>p.resourceNames.d1='pino-core-d1',p=>p.configs.team.vars.PAP2715_HO_PRODUCTION_COMPATIBILITY='pap2715-v1',p=>p.sendable=true]){const p=structuredClone(fixture);change(p);assert.throws(()=>exactResources(p),{name:'AssertionError'});}});
test('reject any non-local adapter',async()=>{const h=harness();await assert.rejects(()=>simulateGreenfieldLifecycle({plan:h.plan,adapter:{...h.adapter,kind:'HOSTED'},record:async()=>{}}),{name:'AssertionError'});});
test('terminal journal failure never emits PASS',async()=>{const h=harness({journalFault:o=>o.stage==='LIFECYCLE_TERMINAL'});const r=await h.run();assert.equal(r.outcome,'HOLD');assert.equal(r.failure,'TERMINAL_JOURNAL_FAILED');assert.equal(h.state.size,0);});
