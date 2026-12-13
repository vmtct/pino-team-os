import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {executePrivateLifecycle} from './team-wave-private-lifecycle.mjs';
import {assertRehearsalStage,makeRehearsalFailureReceipt,SafeBoundaryReadError} from './team-wave-rehearsal-diagnostics.mjs';
import {GREENFIELD_REHEARSAL_MODE,ISOLATED_CHECKS} from './team-wave-greenfield-evidence.mjs';
import {privateRehearsalNames} from './team-wave-private-provider-contract.mjs';
import {CONFIG_SHA,SCOPE} from './team-wave-contract.mjs';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const sha='a'.repeat(40),tree='b'.repeat(40),h='c'.repeat(64),hash=b=>createHash('sha256').update(b).digest('hex');
function fixture(){
 const temp=mkdtempSync(join(tmpdir(),'wave-lifecycle-')),run='42';
 const pin=n=>({source:sha,version:uid(n),deployment:uid(n+1)});
 const a={schemaVersion:1,mode:GREENFIELD_REHEARSAL_MODE,source:sha,tree,configSha256:CONFIG_SHA,candidateVersion:uid(1),candidateRun:'11',candidateArtifact:'21',candidateReceiptSha256:h,core:pin(2),evaluator:pin(4),baseline:{version:uid(6),deployment:uid(7)},scope:SCOPE};
 const names=privateRehearsalNames(run,sha),bindings=[{name:'ASSETS',type:'assets'}],worker=Buffer.from('sealed-worker'),asset=Buffer.from('asset');
 const files=[{path:'assets/a.js',bytes:asset.length,sha256:hash(asset)}],packageProof={files,assetsCount:1,workerSha256:hash(worker),packageManifestSha256:hash(JSON.stringify(files))};
 const candidate={source:sha,tree,configSha256:CONFIG_SHA,scope:SCOPE,core:a.core,evaluator:a.evaluator,baseline:a.baseline,run:a.candidateRun,version:a.candidateVersion,status:'NONPROMOTING_CANDIDATE_PASS',releaseAuthorized:false,bundleManifestSha256:h,packageManifestSha256:packageProof.packageManifestSha256,workerSha256:hash(worker),sealSha256:h};
 const candidateBytes=Buffer.from(JSON.stringify(candidate,null,2));a.candidateReceiptSha256=hash(candidateBytes);
 const isolatedRoleProof={kind:'EXACT_BUNDLE_ISOLATED_ACL_PROOF',run:'31',artifact:'32',archiveSha256:h,receiptSha256:h,source:sha,tree,configSha256:CONFIG_SHA,coreSource:sha,coreTree:tree,workerSha256:hash(worker),packageManifestSha256:packageProof.packageManifestSha256,sealSha256:h,syntheticD1:true,actualCandidateBundle:true,liveProductionRoleChecks:false,providerProof:false,checks:Object.fromEntries(ISOLATED_CHECKS.map(k=>[k,'PASS']))};
 const body=JSON.stringify({name:names.name}),prepared={names,config:{name:names.name,compatibility_date:'2026-09-01',workers_dev:false,preview_urls:false},body,configDeltaSha256:hash(body),expectedBindings:bindings,bindingInventory:[['ASSETS','assets']]};
 const e={candidate,candidateBytes,packageProof,isolatedRoleProof};
 const initial={status:'EXACT_REHEARSAL_BASELINE_VERIFIED',authorization:a,bodySha256:hash(JSON.stringify(a,null,2)),evidence:e,observed:{prepared,perimeterSha256:h},releaseAuthorized:false};
 const pkg={temp,evidence:e,isolatedRoleProof,packageProof};
 const p={team:a.baseline,core:a.core,evaluator:a.evaluator},map=new Map(),log=[],flags={};
 const target={name:names.name,version:{id:uid(8),annotations:{'workers/message':names.marker},resources:{bindings}},deployment:{id:uid(9),versions:[{version_id:uid(8),percentage:100}]},preview:{enabled:false,previews_enabled:false}};
 const caller={name:names.callerName,version:{id:uid(10),annotations:{'workers/message':names.callerMarker},resources:{bindings:[{name:'TARGET',type:'service',service:names.name}]}},deployment:{id:uid(11),versions:[{version_id:uid(10),percentage:100}]},preview:{enabled:false,previews_enabled:false}};
 const provider={perimeter:async()=>({scripts:[...map.keys()].map(id=>({id})),domains:[],routes:[],pins:p,perimeterSha256:h}),
 readOwned:async n=>structuredClone(map.get(n)??null),
 deploy:async n=>{log.push('create:'+n);const o=n===names.name?target:caller;map.set(n,structuredClone(o));if(flags.lost&&n===names.callerName)throw Error('lost response');return structuredClone(o);},
 remove:async(n,o)=>{assert.deepEqual(map.get(n),o);log.push('remove:'+n);if(flags.cleanupFail)throw Error('unresolved');map.delete(n);if(flags.lostDelete)throw Error('lost response');},
 observeProvider:async()=>({...await provider.perimeter(),target:target.version,caller:caller.version,targetDeployment:target.deployment,callerDeployment:caller.deployment,targetPreview:target.preview,callerPreview:caller.preview}),
 observeWorkerSource:async version=>({version,sourceBytes:flags.workerDrift?Buffer.from('wrong'):worker}),observeCallerSource:async()=>{throw Error('test adapter only');}};
 const identity={email:'founder@example.invalid',userId:uid(12),staffMemberId:null},centerId=uid(13),databaseId=uid(14),plan={identity,centerId,databaseId,core:a.core};
 const inventory={kind:'GREENFIELD_FOUNDER_ONLY_INVENTORY',readOnly:true,core:a.core,databaseId,activeUsers:1,activeGlobalFounders:1,activePasswordCredentials:1,founderUserId:identity.userId,activeCenterIds:[centerId],termWeekCount:0};
 let active=false;
 const transport=async req=>{const path=new URL(req.url).pathname;
  if(path==='/a.js')return new Response(flags.assetFail?'PRIVATE_FIXTURE_ASSET_BODY':asset);
  if(path==='/api/staff-auth/login'){if(flags.roleFail)throw Error('PRIVATE_FIXTURE_ROLE_ERROR');active=true;return Response.json({data:{...identity,passwordChangeRequired:false}},{headers:{'set-cookie':'pino_staff_password_session=synthetic; Path=/; Secure; HttpOnly'}});}
  if(path==='/api/staff-auth/logout'){active=false;return Response.json({data:{revoked:true}});}
  if(path==='/api/staff-auth/status')return Response.json({data:active?{authenticated:true,...identity}:{authenticated:false}});
  if(path.startsWith('/bo/'))return active?new Response('x'.repeat(1200),{headers:{'content-type':'text/html'}}):new Response(null,{status:307,headers:{location:'/staff-login'}});
  if(!active)return Response.json({error:{}},{status:401});
  if(path.endsWith('/context'))return Response.json({data:{...identity,surface:'BO',entitled:true,permissionKeys:['workforce.plan.view']}});
  if(path.endsWith('/bootstrap'))return Response.json({data:{centers:[{id:centerId,status:'active'}]}});
  if(path.endsWith('/global-weeks'))return Response.json({data:{termWeeks:[]}});
  throw Error('unexpected request');
 };
 const boundary=async()=>{if(flags.boundaryEvidence)throw new SafeBoundaryReadError(2,'TARGET_STATUS',403);if(flags.boundaryFail)throw Error('PRIVATE_FIXTURE_BOUNDARY_ERROR');return {kind:'ACTUAL_PRIVATE_BOUNDARY_NEGATIVE_OBSERVATION',productionBusinessWrites:false,synthetic:false,writeDenialNoEffectVerified:true,checks:Object.fromEntries(['writeDenied','otherHostDenied','hoDenied','tosBoundaryPreserved'].map(k=>[k,'PASS']))};};
 const opts={run,initial,pkg,provider,plan,secretFor:async()=>flags.noPassword?'':'fixture-only',observeInventory:async()=>inventory,refreshAuthority:async()=>({authorization:a,bodySha256:initial.bodySha256}),record:async r=>log.push(r.stage),withTransport:async o=>{if(flags.transportFail)throw Error('provider transport failed');return o.execute(transport,boundary);}};
 return {opts,map,log,flags,names,run:()=>executePrivateLifecycle(opts),close:()=>rmSync(temp,{recursive:true,force:true})};
}
test('composed rehearsal lifecycle binds observation, removes caller then target, qualifies only after cleanup',async()=>{const f=fixture();try{const r=await f.run();assert.equal(r.productionAcceptance,false);assert.equal(r.releaseAuthorized,false);assert.equal(f.map.size,0);assert.deepEqual(f.log.filter(x=>x.startsWith('remove:')),['remove:'+f.names.callerName,'remove:'+f.names.name]);const j=JSON.parse(r.files['qualified-rehearsal.json']);assert.equal(j.checks.staffDenied,'DEFERRED_NO_ACTIVE_IDENTITY');assert.equal(j.qualification.privateResourcesRemoved,true);}finally{f.close();}});
for(const [flag,expect] of [['lost','CALLER_CREATE'],['workerDrift','PROVIDER_READBACK'],['transportFail','ACTUAL_PRIVATE_OBSERVATION']])test('failure '+flag+' cleans owned resources without replay',async()=>{const f=fixture();try{f.flags[flag]=true;await assert.rejects(f.run(),new RegExp(expect));assert.equal(f.map.size,0);assert.equal(f.log.filter(x=>x.startsWith('create:')).length,2);}finally{f.close();}});
test('lost delete response reconciles actual absence without retry',async()=>{const f=fixture();try{f.flags.lostDelete=true;await f.run();assert.equal(f.log.filter(x=>x.startsWith('remove:')).length,2);assert.equal(f.map.size,0);}finally{f.close();}});
test('failed cleanup never qualifies',async()=>{const f=fixture();try{f.flags.cleanupFail=true;await assert.rejects(f.run(),/CLEANUP_OR_FINAL_EVIDENCE_UNRESOLVED/);assert.equal(f.map.size,2);}finally{f.close();}});
for(const [flag,expected] of [
 ['lost','LIFECYCLE_CALLER_CREATE'],['workerDrift','LIFECYCLE_WORKER_SOURCE'],
 ['transportFail','LIFECYCLE_TRANSPORT_SETUP'],['boundaryFail','LIFECYCLE_BOUNDARY'],
 ['assetFail','LIFECYCLE_ASSETS'],['roleFail','LIFECYCLE_FOUNDER_READS'],
 ['cleanupFail','LIFECYCLE_CLEANUP_RESOURCE']
])test('post-arm failure localizes '+flag+' without disclosure or replay',async()=>{
 const f=fixture();let stage;const stages=[];
 try{
  f.flags[flag]=true;f.opts.onStage=s=>{stage=assertRehearsalStage(s);stages.push(s);};
  let failure;try{await f.run();}catch(e){failure=e;}
  assert.ok(failure);assert.equal(stage,expected);
  const receipt=makeRehearsalFailureReceipt({stage,error:failure,run:'42',source:sha});
  assert.deepEqual(receipt,{schemaVersion:1,kind:'SANITIZED_PRIVATE_REHEARSAL_FAILURE',status:'HOLD',stage:expected,run:'42',source:sha,qualified:false,releaseAuthorized:false,reason:'GUARD_OR_OTHER_FAILURE'});
  assert.doesNotMatch(JSON.stringify(receipt),/PRIVATE_FIXTURE|fixture-only|founder@example/);
  assert.equal(f.log.filter(x=>x.startsWith('create:')).length,2);
  if(flag!=='cleanupFail'){assert.equal(f.map.size,0);assert.ok(stages.includes('LIFECYCLE_CLEANUP_JOURNAL'));}
 }finally{f.close();}
});
test('post-arm diagnostic allowlist rejects raw input',()=>{assert.throws(()=>assertRehearsalStage('PRIVATE_FIXTURE_DYNAMIC'));});
test('missing Founder custody fails before private creation',async()=>{const f=fixture();try{f.flags.noPassword=true;await assert.rejects(f.run(),/protected Founder credential missing/);assert.equal(f.map.size,0);assert.equal(f.log.length,0);}finally{f.close();}});

import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
test('protected workflow is issue-only, exact main, dedicated custody and success-only qualification',()=>{
 const w=readFileSync('.github/workflows/team-wave-qualified-private-rehearsal.yml','utf8');
 assert.match(w,/types: \[opened\]/);assert.match(w,/github.event.issue.user.login == 'vmtct'/);assert.match(w,/github.ref == 'refs\/heads\/main'/);assert.match(w,/group: pino-team-production/);assert.match(w,/environment: g5-team-private-rehearsal/);assert.match(w,/if: success\(\)[\s\S]*name: team-wave-qualified-private-rehearsal-receipt/);assert.match(w,/if: failure\(\) \|\| cancelled\(\)/);
 assert.doesNotMatch(w,/pull_request:|workflow_dispatch:|versions deploy/);
});
test('CLI without protected custody exits before provider operation and emits sanitized HOLD',()=>{
 const clean={};for(const k of ['PATH','Path','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','HOME','USERPROFILE','LOCALAPPDATA'])if(process.env[k])clean[k]=process.env[k];
 const r=spawnSync(process.execPath,['scripts/team-wave-private-rehearsal-cli.mjs'],{env:clean,encoding:'utf8',timeout:10000});
 assert.equal(r.status,1);assert.match(r.stderr,/PRIVATE_REHEARSAL_HOLD/);assert.equal(r.stdout,'');
});

test('failed protected workflow retains sanitized pre-arm failure receipt',()=>{const w=readFileSync('.github/workflows/team-wave-qualified-private-rehearsal.yml','utf8');assert.match(w,/team-wave-private-rehearsal\/failure\.json/);const cli=readFileSync('scripts/team-wave-private-rehearsal-cli.mjs','utf8');assert.doesNotMatch(cli,/console\.error\([^\n]*(?:error\.message|error\.stack)/);});

test('missing provider custody writes a pre-arm failure file without qualification or credentials',()=>{
 const temp=mkdtempSync(join(tmpdir(),'wave-prearm-failure-'));
 try{
  const env={};for(const k of ['PATH','Path','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','HOME','USERPROFILE','LOCALAPPDATA'])if(process.env[k])env[k]=process.env[k];
  Object.assign(env,{GITHUB_REPOSITORY:'vmtct/pino-team-os',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'issues',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'42',GITHUB_SHA:'a'.repeat(40),RUNNER_TEMP:temp,PINO_GREENFIELD_FOUNDER_PASSWORD:'SECRET_FIXTURE'});
  const r=spawnSync(process.execPath,['scripts/team-wave-private-rehearsal-cli.mjs'],{env,encoding:'utf8',timeout:10000});
  assert.equal(r.status,1);assert.equal(r.stdout,'');assert.doesNotMatch(r.stderr,/SECRET_FIXTURE/);
  const receipt=JSON.parse(readFileSync(join(temp,'team-wave-private-rehearsal','failure.json'),'utf8'));
  assert.deepEqual(receipt,{schemaVersion:1,kind:'SANITIZED_PRIVATE_REHEARSAL_FAILURE',status:'HOLD',stage:'PROVIDER_CUSTODY',run:'42',source:'a'.repeat(40),qualified:false,releaseAuthorized:false,reason:'GUARD_OR_OTHER_FAILURE'});
 }finally{rmSync(temp,{recursive:true,force:true});}
});

test('static boundary error survives successful cleanup without qualifying or retrying',async()=>{
 const f=fixture();let stage;try{
  f.flags.boundaryEvidence=true;f.opts.onStage=s=>stage=assertRehearsalStage(s);
  let error;try{await f.run();}catch(e){error=e;}
  assert.ok(error instanceof SafeBoundaryReadError);assert.equal(stage,'LIFECYCLE_BOUNDARY');assert.equal(f.map.size,0);
  assert.deepEqual(makeRehearsalFailureReceipt({stage,error,run:'42',source:sha}).boundary,{index:2,reason:'TARGET_STATUS',httpStatus:403});
  assert.equal(f.log.filter(x=>x.startsWith('create:')).length,2);assert.equal(f.log.filter(x=>x.startsWith('remove:')).length,2);
 }finally{f.close();}
});
test('unresolved cleanup takes precedence over an earlier static boundary error',async()=>{
 const f=fixture();let stage;try{
  f.flags.boundaryEvidence=true;f.flags.cleanupFail=true;f.opts.onStage=s=>stage=assertRehearsalStage(s);
  let error;try{await f.run();}catch(e){error=e;}
  assert.match(error.message,/CLEANUP_OR_FINAL_EVIDENCE_UNRESOLVED/);assert.equal(stage,'LIFECYCLE_CLEANUP_RESOURCE');
  const receipt=makeRehearsalFailureReceipt({stage,error,run:'42',source:sha});assert.equal(receipt.boundary,undefined);assert.equal(receipt.qualified,false);assert.equal(f.map.size,2);
 }finally{f.close();}
});
