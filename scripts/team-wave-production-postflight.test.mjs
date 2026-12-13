import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {parse} from 'yaml';
import {assertProductionReview} from './team-wave-guarded-production-cli.mjs';
import {createPublicServingReadTransport,liveTeamBoundaryConfig,withLiveTeamBoundary,assertLiveTeamTransportReady,observeLiveTeamBoundary,executeFounderServingPostflight} from './team-wave-production-postflight.mjs';
import {assertGuardedProductionPostflight} from './team-wave-receipt-guard.mjs';
import {GREENFIELD_RELEASE_MODE} from './team-wave-greenfield-evidence.mjs';
const origin='https://bo.pinohouse.art',envName='g5-team-wave-production',uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),sha='a'.repeat(40);
const reviewFixture=()=>({environment:{name:envName,id:42,can_admins_bypass:false,deployment_branch_policy:{custom_branch_policies:true,protected_branches:false},protection_rules:[{type:'required_reviewers',prevent_self_review:false,reviewers:[{type:'User',reviewer:{login:'vmtct'}}]}]},branches:{total_count:1,branch_policies:[{name:'main',type:'branch'}]},approvals:[{state:'approved',user:{login:'vmtct'},environments:[{name:envName,id:42}]}],watchdog:{path:'.github/workflows/production-release-recovery-watchdog.yml',state:'active'}});
test('protected production admission verifies actual separate environment, exact review and active watchdog',()=>assert.equal(assertProductionReview(reviewFixture()),true));
for(const [label,change] of [['admin bypass',f=>f.environment.can_admins_bypass=true],['rehearsal environment',f=>f.environment.name='g5-team-private-rehearsal'],['missing approval',f=>f.approvals=[]],['wrong reviewer',f=>f.approvals[0].user.login='other'],['rejected',f=>f.approvals[0].state='rejected'],['wrong branch',f=>f.branches.branch_policies[0].name='*'],['disabled watchdog',f=>f.watchdog.state='disabled_manually']])test('production gate rejects '+label,()=>{const f=reviewFixture();change(f);assert.throws(()=>assertProductionReview(f));});
test('new release workflow is one exact issue, main, mutex, separate gate and real Chromium',()=>{
 const w=parse(readFileSync('.github/workflows/team-wave-guarded-production-release.yml','utf8')),j=w.jobs.release;
 assert.deepEqual(w.on,{issues:{types:['opened']}});assert.equal(j.environment,envName);assert.equal(j.concurrency.group,'pino-team-production');assert.equal(j.concurrency['cancel-in-progress'],false);
 assert.equal(j.if,"github.event.issue.title == '[GPT] Team wave guarded production release' && github.event.issue.user.login == 'vmtct' && github.ref == 'refs/heads/main'");
 assert.ok(j.steps.some(s=>s.run==='npx --no-install playwright install --with-deps chromium'));assert.ok(j.steps.some(s=>s.run==='node scripts/team-wave-guarded-production-cli.mjs'));
 assert.doesNotMatch(JSON.stringify(w),/workflow_dispatch|pull_request|g5-team-private-rehearsal/);
});
test('CLI refuses unprotected invocation without provider call or raw diagnostic',()=>{
 const r=spawnSync(process.execPath,['scripts/team-wave-guarded-production-cli.mjs'],{env:{PATH:process.env.PATH,Path:process.env.Path,SystemRoot:process.env.SystemRoot},encoding:'utf8',timeout:10000});
 assert.equal(r.status,2);assert.equal(r.stdout,'');assert.match(r.stderr,/GUARDED_TEAM_WAVE_HOLD: PROTECTED_CONTEXT/);
});
test('serving read transport denies foreign origin, host, valid business write and auth on static assets',async()=>{
 const calls=[];const t=createPublicServingReadTransport({packageProof:{files:[{path:'assets/a.js'}],assetsCount:1},fetchImpl:async r=>{calls.push(r);return new Response('asset');}});
 await t(new Request(origin+'/a.js',{redirect:'manual'}));assert.equal(calls.length,1);
 for(const [url,options] of [['https://other.invalid/a.js',{}],[origin+'/a.js',{headers:{cookie:'bad'}}],[origin+'/a.js',{headers:{host:'other.invalid'}}],[origin+'/api/bo/workforce/planning/assignment',{method:'POST'}],[origin+'/api/staff-auth/logout',{method:'POST'}],[origin+'/api/staff-auth/login',{method:'POST',headers:{'content-type':'application/json',cookie:'bad'},body:'{}'}],[origin+'/a.js?x=1',{}]])await assert.rejects(t(new Request(url,{redirect:'manual',...options})));
 assert.equal(calls.length,1);
});
test('live boundary observes only fixed anonymous negative requests and closes exact remote binding proxy',async()=>{
 const temp=mkdtempSync(join(tmpdir(),'wave-remote-')),cfg=join(temp,'wrangler.jsonc');let closed=0,calls=[];
 try{
  writeFileSync(cfg,JSON.stringify(liveTeamBoundaryConfig()));
  const platformProxy=async o=>{assert.deepEqual(o,{configPath:cfg,persist:false,remoteBindings:true});return {env:{TEAM:{fetch:async req=>{calls.push(req);const p=new URL(req.url).pathname;if(p.endsWith('/status'))return Response.json({data:{authenticated:false}});return new Response(null,{status:req.method==='POST'?405:404});}}},dispose:async()=>closed++};};
  await withLiveTeamBoundary({configPath:cfg,platformProxy,execute:async t=>{await assertLiveTeamTransportReady(t);assert.deepEqual(await observeLiveTeamBoundary(t),{writeDenied:'PASS',otherHostDenied:'PASS',hoDenied:'PASS',tosBoundaryPreserved:'PASS'});}});
  assert.equal(closed,1);assert.equal(calls.length,8);assert.ok(calls.every(r=>!r.headers.has('cookie')&&!r.headers.has('authorization')&&!r.headers.has('Idempotency-Key')&&r.body===null));
  await assert.rejects(withLiveTeamBoundary({configPath:cfg,platformProxy,execute:async()=>{throw Error('read fail');}}));assert.equal(closed,2);
  writeFileSync(cfg,'{}');await assert.rejects(withLiveTeamBoundary({configPath:cfg,platformProxy,execute:async()=>{}}));assert.equal(closed,2);
 }finally{rmSync(temp,{recursive:true,force:true});}
});
test('boundary rejects actual non-denial or unrelated validation error',async()=>{
 await assert.rejects(observeLiveTeamBoundary(async()=>new Response(null,{status:200})));
 await assert.rejects(observeLiveTeamBoundary(async()=>Response.json({error:{code:'PLATFORM_INVALID_INPUT',message:'wrong error'}},{status:400})));
});
function servingFixture(){
 const pin=n=>({source:sha,version:uid(n),deployment:uid(n+1)}),a={mode:GREENFIELD_RELEASE_MODE,source:sha,core:pin(1),evaluator:pin(3),baseline:{version:uid(5),deployment:uid(6)},candidateVersion:uid(7)};
 const runId='42',ownedDeployment=uid(8),marker='PINO_TEAM_WAVE_PRODUCTION:'+sha+':42:1:'+a.candidateVersion;
 const history=[{id:ownedDeployment,versions:[{version_id:a.candidateVersion,percentage:100}],annotations:{'workers/message':marker}},{id:a.baseline.deployment,versions:[{version_id:a.baseline.version,percentage:100}]}];
 const identity={email:'founder@example.invalid',userId:uid(9),staffMemberId:null},centerId=uid(10),databaseId=uid(11),plan={identity,centerId,core:a.core,databaseId},calls=[],flags={};
 const bytes=Buffer.from('asset'),hash=b=>createHash('sha256').update(b).digest('hex'),files=[{path:'assets/a.js',bytes:bytes.length,sha256:hash(bytes)}],packageManifestSha256=hash(JSON.stringify(files));
 const evidence={authorization:a,candidate:{packageManifestSha256},packageProof:{files,assetsCount:1,packageManifestSha256},observed:{perimeterSha256:'b'.repeat(64)}};
 let active=false,closed=false,pageClosed=false,url='',reads=0,refreshes=0;
 const json=(data,status=200)=>Response.json({data},{status});
 const transport=async req=>{
  const path=new URL(req.url).pathname,session=req.headers.get('cookie')==='pino_staff_password_session=synthetic-founder';
  if(path==='/a.js')return new Response(flags.assetDrift?'other':bytes);
  if(path.endsWith('/login')){assert.equal(active,false);active=true;calls.push('login');return Response.json({data:{...identity,passwordChangeRequired:false}},{headers:{'set-cookie':'pino_staff_password_session=synthetic-founder; Path=/; HttpOnly; Secure'}});}
  if(path.endsWith('/logout')){assert.ok(active&&session);assert.ok(closed);active=false;calls.push('logout');return json({revoked:true});}
  if(path.endsWith('/status'))return json(active&&session?{...identity,authenticated:true}:{authenticated:false});
  if(path.startsWith('/bo/'))return active&&session?new Response('.'.repeat(1200),{headers:{'content-type':'text/html'}}):new Response(null,{status:307,headers:{location:'/staff-login'}});
  if(!active||!session)return Response.json({error:{}},{status:401});
  if(path.endsWith('/context'))return json({...identity,surface:'BO',entitled:true,permissionKeys:['workforce.plan.view']});
  if(path.endsWith('/bootstrap'))return json({centers:[{id:centerId,status:'active'}]});
  if(path.endsWith('/global-weeks'))return json({termWeeks:[]});
  throw Error('unknown request');
 };
 const inventory={kind:'GREENFIELD_FOUNDER_ONLY_INVENTORY',readOnly:true,core:a.core,databaseId,activeUsers:1,activeGlobalFounders:1,activePasswordCredentials:1,founderUserId:identity.userId,activeCenterIds:[centerId],termWeekCount:0};
 const resp=(data)=>({status:()=>200,json:async()=>({data})});
 const locator=()=>({filter:locator,waitFor:async()=>{},count:async()=>flags.realRows?1:0});
 const page={setDefaultTimeout(){},on(){},route:async()=>{},goto:async u=>{url=u;return resp({authenticated:true,...identity});},url:()=>url,evaluate:async(fn,arg)=>arg?{status:200,...identity,surface:'BO',entitled:true,workforceRead:true}:true,waitForResponse:async pred=>{const r={...resp({termWeeks:[]}),url:()=>origin+'/api/bo/workforce/planning/global-weeks?centerId='+centerId,request:()=>({method:()=> 'GET'})};assert.ok(pred(r));return r;},locator,close:async()=>{pageClosed=true;},isClosed:()=>pageClosed};
 const browser={newContext:async opts=>{assert.equal(opts.serviceWorkers,'block');return {addCookies:async xs=>{assert.equal(xs.length,1);assert.equal(xs[0].value,'synthetic-founder');assert.equal(xs[0].domain,'bo.pinohouse.art');assert.ok(active);},newPage:async()=>page,serviceWorkers:()=>[],close:async()=>{closed=true;}};}};
 const opts={authorization:a,runId,ownedDeployment,evidence,provider:{read:async()=>structuredClone(history)},observeServing:async()=>({perimeterSha256:flags.perimeterDrift?'d'.repeat(64):evidence.observed.perimeterSha256,core:a.core,evaluator:a.evaluator,team:{version:a.candidateVersion,deployment:ownedDeployment},privateResourcesAbsent:true,providerPerimeterVerified:true}),observeInventory:async()=>{reads++;return structuredClone(inventory);},plan,secretFor:async()=> 'fixture-password',publicTransport:transport,boundaryTransport:async r=>new Response(null,{status:r.method==='POST'?405:404}),browser,refreshAuthority:async()=>{refreshes++;}};
 return {opts,flags,calls,get active(){return active;},get closed(){return closed;},get reads(){return reads;},get refreshes(){return refreshes;}};
}
test('full serving postflight composes exact promotion ancestry, real-observation adapters, browser and revoked session',async()=>{
 const f=servingFixture(),obs=await executeFounderServingPostflight(f.opts);
 assert.equal(assertGuardedProductionPostflight({authorization:f.opts.authorization,releaseRun:'42',observed:obs}).status,'GUARDED_PRODUCTION_POSTFLIGHT_PASS');
 assert.deepEqual(f.calls,['login','logout']);assert.equal(f.active,false);assert.equal(f.closed,true);assert.equal(f.reads,2);assert.equal(f.refreshes,2);assert.doesNotMatch(JSON.stringify(obs),/synthetic-founder|fixture-password|example.invalid/);
});
for(const flag of ['assetDrift','perimeterDrift','realRows'])test('actual postflight refuses '+flag+' without leaving a Founder session',async()=>{const f=servingFixture();f.flags[flag]=true;await assert.rejects(executeFounderServingPostflight(f.opts));assert.equal(f.active,false);});
