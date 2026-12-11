import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {preparePrivateReadTransport,withPrivateReadTransport} from './team-wave-private-read-transport.mjs';
import {privateRehearsalNames} from './team-wave-private-provider-contract.mjs';
import {SafeBoundaryReadError,makeRehearsalFailureReceipt,isSafeBoundaryFailure} from './team-wave-rehearsal-diagnostics.mjs';
const sha='a'.repeat(64),source='b'.repeat(40),accountId='c'.repeat(32),run='42';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const digest=x=>createHash('sha256').update(x).digest('hex');
const origin='https://bo.pinohouse.art',center=id(10),week=id(11);
function fixture(){
 const names=privateRehearsalNames(run,source);
 const expectedBindings=[{name:'ASSETS',type:'assets'}];
 const prepared={names,config:{name:names.name,compatibility_date:'2026-09-01',workers_dev:false,preview_urls:false},expectedBindings,bindingInventory:[['ASSETS','assets']]};
 const files=[{path:'assets/_next/static/a.js',bytes:2,sha256:sha},{path:'assets/space name.css',bytes:3,sha256:sha}];
 const packageProof={files,assetsCount:2,packageManifestSha256:digest(JSON.stringify(files))};
 const candidate={source,status:'NONPROMOTING_CANDIDATE_PASS',releaseAuthorized:false,version:id(1),baseline:{version:id(2),deployment:id(3)},packageManifestSha256:packageProof.packageManifestSha256};
 const target={id:id(4),annotations:{'workers/message':names.marker},resources:{bindings:expectedBindings}};
 const caller={id:id(5),annotations:{'workers/message':names.callerMarker},resources:{bindings:[{name:'TARGET',type:'service',service:names.name}]}};
 const observed={target,caller,targetDeployment:{id:id(6),versions:[{version_id:target.id,percentage:100}]},callerDeployment:{id:id(7),versions:[{version_id:caller.id,percentage:100}]},targetPreview:{enabled:false,previews_enabled:false},callerPreview:{enabled:false,previews_enabled:false},scripts:[{id:names.name},{id:names.callerName}],domains:[],routes:[]};
 return {run,prepared,candidate,packageProof,accountId,observed};
}
async function caller(f=fixture()){
 const spec=preparePrivateReadTransport(f);
 const handler=(await import('data:text/javascript;base64,'+Buffer.from(spec.source).toString('base64'))).default;
 const seen=[];
 const env={TARGET:{fetch:async req=>{seen.push(req);return new Response('ok',{status:200,headers:{'set-cookie':'synthetic-cookie'}});}}};
 return {spec,seen,call:(path,init)=>handler.fetch(new Request(origin+path,init),env),direct:req=>handler.fetch(req,env)};
}
test('generated source, exact manifest and isolated configs are deterministic',()=>{
 const f=fixture(),a=preparePrivateReadTransport(f),b=preparePrivateReadTransport(f);
 assert.deepEqual(a,b);assert.equal(a.sourceSha256,digest(a.source));
 assert.deepEqual(a.callerConfig.services,[{binding:'TARGET',service:f.prepared.names.name}]);
 assert.deepEqual(a.clientConfig.services,[{binding:'CALLER',service:f.prepared.names.callerName,remote:true}]);
 for(const c of [a.callerConfig,a.clientConfig]){assert.equal(c.workers_dev,false);assert.equal(c.preview_urls,false);assert.equal(c.keep_vars,false);}
});
test('caller passes only allowed role reads and strips unrelated headers',async()=>{
 const c=await caller(),r=await c.call('/api/bo/workforce/planning/weekly?centerId='+center+'&termWeekId='+week,{headers:{cookie:'pino_staff_password_session=synthetic',authorization:'discard','x-forwarded-host':'discard'}});
 assert.equal(r.status,200);assert.equal(c.seen.length,1);
 const q=c.seen[0];assert.equal(q.headers.get('cookie'),'pino_staff_password_session=synthetic');assert.equal(q.headers.get('authorization'),null);assert.equal(q.headers.get('x-forwarded-host'),null);assert.equal(q.headers.get('host'),'bo.pinohouse.art');assert.equal(q.redirect,'manual');
});
test('exact asset observation and canonical auth lifecycle only',async()=>{
 const c=await caller();
 assert.equal((await c.call('/space%20name.css')).status,200);
 assert.equal(c.seen[0].headers.get('accept-encoding'),'identity');
 const r=await c.call('/api/staff-auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'synthetic@example.invalid',password:'synthetic'})});
 assert.equal(r.status,200);assert.equal(r.headers.get('set-cookie'),'synthetic-cookie');
 assert.deepEqual(await c.seen[1].json(),{email:'synthetic@example.invalid',password:'synthetic'});
 assert.equal((await c.call('/api/staff-auth/logout',{method:'POST',headers:{cookie:'pino_staff_password_session=synthetic'}})).status,200);
 assert.equal(c.seen.length,3);
});
for(const [label,path,init] of [
 ['nonpilot','/bo/bills',{}],['arbitrary API','/api/bo/bills',{}],['business write','/api/bo/workforce/planning/weekly',{method:'POST'}],['query injection','/api/bo/context?centerId='+center+'&extra=1',{}],['duplicate query','/api/bo/context?centerId='+center+'&centerId='+center,{}],['invalid UUID','/api/bo/context?centerId=wrong',{}],['unknown asset','/unknown.js',{}],['asset query','/_next/static/a.js?x=1',{}],['asset cookie','/_next/static/a.js',{headers:{cookie:'pino_staff_password_session=synthetic'}}],['other cookie','/api/bo/context',{headers:{cookie:'other=synthetic'}}],['host mismatch','/api/bo/context',{headers:{host:'example.invalid'}}],['login extra fields','/api/staff-auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'synthetic@example.invalid',password:'synthetic',url:'https://example.invalid'})}],['logout without session','/api/staff-auth/logout',{method:'POST'}],['login query','/api/staff-auth/login?x=1',{method:'POST'}]
])test('rejects '+label+' without invoking binding',async()=>{const c=await caller();assert.equal((await c.call(path,init)).status,404);assert.equal(c.seen.length,0);});
test('rejects noncanonical request URL',async()=>{const c=await caller();assert.equal((await c.direct(new Request('https://example.invalid/api/bo/context'))).status,404);assert.equal(c.seen.length,0);});
for(const [label,mutate] of [['manifest drift',f=>f.packageProof.files[0].path='assets/x'],['public preview',f=>f.prepared.config.preview_urls=true],['caller retarget',f=>f.prepared.names.callerName='other'],['release authority',f=>f.candidate.releaseAuthorized=true]])test('preparation rejects '+label,()=>{const f=fixture();mutate(f);assert.throws(()=>preparePrivateReadTransport(f));});
test('client checks exact config and before/after provider pins and disposes proxy',async()=>{
 const f=fixture(),dir=await mkdtemp(join(tmpdir(),'pino-wave-')),path=join(dir,'client.json');let disposed=0,reads=0;
 try{
  const spec=preparePrivateReadTransport(f);await writeFile(path,JSON.stringify(spec.clientConfig));
  const opts={...f,clientConfigPath:path,observeProvider:async()=>{reads++;return structuredClone(f.observed);},observeCallerSource:async version=>({version,sourceBytes:Buffer.from(spec.source)}),platformProxy:async o=>{assert.deepEqual(o,{configPath:path,persist:false,remoteBindings:true});return {env:{CALLER:{fetch:async()=>new Response('ok')}},dispose:async()=>{disposed++;}};},execute:async transport=>{assert.equal((await transport(new Request(origin+'/api/bo/context'))).status,200);return 'synthetic-result';}};
  assert.equal(await withPrivateReadTransport(opts),'synthetic-result');assert.equal(reads,2);assert.equal(disposed,1);
  await assert.rejects(()=>withPrivateReadTransport({...opts,execute:async()=>{throw Error('synthetic failure');}}));assert.equal(disposed,2);
  await assert.rejects(()=>withPrivateReadTransport({...opts,observeProvider:async()=>({...f.observed,callerPreview:{enabled:true,previews_enabled:false}})}));assert.equal(disposed,2);
  await assert.rejects(()=>withPrivateReadTransport({...opts,observeCallerSource:async version=>({version,sourceBytes:Buffer.from('drift')})}));assert.equal(disposed,2);
  await assert.rejects(()=>withPrivateReadTransport({...opts,observeCallerSource:async()=>({version:id(99),sourceBytes:Buffer.from(spec.source)})}));assert.equal(disposed,2);
  await writeFile(path,JSON.stringify({...spec.clientConfig,preview_urls:true}));await assert.rejects(()=>withPrivateReadTransport(opts));assert.equal(disposed,2);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('hosted fixed boundary probes reach target, contain no valid write input and cannot carry caller credentials',async()=>{
 const f=fixture(),spec=preparePrivateReadTransport(f),handler=(await import('data:text/javascript;base64,'+Buffer.from(spec.source).toString('base64'))).default,seen=[];
 const env={TARGET:{fetch:async req=>{seen.push(req);if(req.method==='POST')return Response.json({error:{code:'PLATFORM_INVALID_INPUT',message:'Idempotency-Key is required'}},{status:400});return new Response(null,{status:404});}}};
 const path=origin+'/__pino_private_boundary_probe';
 for(const req of [new Request(path+'?x=1'),new Request(path,{method:'POST'}),new Request(path,{headers:{cookie:'pino_staff_password_session=synthetic'}}),new Request(path,{headers:{authorization:'synthetic'}})])assert.equal((await handler.fetch(req,env)).status,404);
 assert.equal(seen.length,0);
 const r=await handler.fetch(new Request(path),env),o=await r.json();assert.equal(r.status,200);assert.equal(o.rows.length,7);assert.ok(o.rows.every(x=>x.pass));
 assert.equal(seen.length,7);const writes=seen.filter(x=>x.method==='POST');assert.equal(writes.length,1);assert.equal(writes[0].body,null);assert.equal(writes[0].headers.has('idempotency-key'),false);
 assert.ok(seen.every(x=>!x.headers.has('cookie')&&!x.headers.has('authorization')));
 assert.equal(seen.filter(x=>x.headers.get('host')==='invalid.example').length,2);
});
test('fixed boundary probe does not accept unexpected success or a different input error',async()=>{
 const f=fixture(),spec=preparePrivateReadTransport(f),handler=(await import('data:text/javascript;base64,'+Buffer.from(spec.source).toString('base64'))).default;
 for(const [write,reason,status] of [[()=>new Response('ok'),'TARGET_STATUS',200],[()=>Response.json({error:{code:'OTHER'}},{status:400}),'TARGET_WRITE_RECEIPT',400],[()=>new Response('SECRET_FIXTURE_BODY',{status:400}),'TARGET_WRITE_RECEIPT',400]]){
  let reads=0;const r=await handler.fetch(new Request(origin+'/__pino_private_boundary_probe'),{TARGET:{fetch:async req=>{reads++;return req.method==='POST'?write():new Response(null,{status:404});}}});
  assert.deepEqual(await r.json(),{kind:'FIXED_TARGET_BOUNDARY_FAILURE',index:0,reason,httpStatus:status});assert.equal(reads,1);
 }
});

test('target transport/refusal failures stop at the exact row without disclosing text or probing again',async()=>{
 const f=fixture(),spec=preparePrivateReadTransport(f),handler=(await import('data:text/javascript;base64,'+Buffer.from(spec.source).toString('base64'))).default;
 for(const [fault,reason,status] of [[()=>{throw Error('SECRET_FIXTURE');},'TARGET_TRANSPORT',null],[()=>new Response('PRIVATE_FIXTURE',{status:403}),'TARGET_STATUS',403],[()=>new Response('PRIVATE_FIXTURE',{status:429}),'TARGET_STATUS',429],[()=>({status:'404'}),'TARGET_RESPONSE',null]]){
  let calls=0;const r=await handler.fetch(new Request(origin+'/__pino_private_boundary_probe'),{TARGET:{fetch:async req=>{calls++;if(calls===1)return new Response(null,{status:405});return fault();}}});
  assert.equal(r.status,200);assert.deepEqual(await r.json(),{kind:'FIXED_TARGET_BOUNDARY_FAILURE',index:1,reason,httpStatus:status});assert.equal(calls,2);
 }
});
const expectedRows=()=>['writeDenied','otherHostDenied','hoDenied','tosBoundaryPreserved','otherHostDenied','hoDenied','tosBoundaryPreserved'].map((check,i)=>({check,status:i===0?405:404,pass:true}));
async function probe(fetcher){
 const f=fixture(),dir=await mkdtemp(join(tmpdir(),'wave-boundary-')),path=join(dir,'client.json'),spec=preparePrivateReadTransport(f);
 let disposed=0,calls=0;try{
  await writeFile(path,JSON.stringify(spec.clientConfig));
  let result,error;
  try{result=await withPrivateReadTransport({...f,clientConfigPath:path,observeProvider:async()=>structuredClone(f.observed),observeCallerSource:async version=>({version,sourceBytes:Buffer.from(spec.source)}),platformProxy:async()=>({env:{CALLER:{fetch:async()=>{calls++;return fetcher();}}},dispose:async()=>{disposed++;}}),execute:async(_,observeBoundary)=>observeBoundary()});}catch(e){error=e;}
  assert.equal(calls,1);assert.equal(disposed,1);return {result,error};
 }finally{await rm(dir,{recursive:true,force:true});}
}
test('exact seven-row boundary observation qualifies both previously allowed write-denial statuses',async()=>{
 for(const status of [400,405]){
  const rows=expectedRows();rows[0].status=status;
  const {result,error}=await probe(()=>Response.json({kind:'FIXED_TARGET_BOUNDARY_OBSERVATION',rows}));
  assert.equal(error,undefined);assert.equal(result.kind,'ACTUAL_PRIVATE_BOUNDARY_NEGATIVE_OBSERVATION');assert.equal(result.writeDenialNoEffectVerified,true);assert.equal(result.synthetic,false);
 }
});
test('probe diagnostics reject transport/refusal/malformed responses and retain only static evidence',async()=>{
 const cases=[
  [()=>{throw Error('PRIVATE_FIXTURE_SECRET');},null,'PROBE_TRANSPORT',null],
  [()=>null,null,'PROBE_RESPONSE',null],
  [()=>new Response('PRIVATE_FIXTURE',{status:403}),null,'PROBE_STATUS',403],
  [()=>new Response('PRIVATE_FIXTURE',{status:429}),null,'PROBE_STATUS',429],
  [()=>new Response('PRIVATE_FIXTURE'),null,'PROBE_JSON',200],
  [()=>Response.json({kind:'FIXED_TARGET_BOUNDARY_FAILURE',index:2,reason:'TARGET_STATUS',httpStatus:307}),2,'TARGET_STATUS',307],
  [()=>Response.json({kind:'FIXED_TARGET_BOUNDARY_FAILURE',index:0,reason:'TARGET_WRITE_RECEIPT',httpStatus:400}),0,'TARGET_WRITE_RECEIPT',400],
  [()=>Response.json({kind:'FIXED_TARGET_BOUNDARY_FAILURE',index:1,reason:'PRIVATE_FIXTURE',httpStatus:403}),null,'PROBE_SHAPE',200],
  [()=>Response.json({kind:'FIXED_TARGET_BOUNDARY_FAILURE',index:7,reason:'TARGET_STATUS',httpStatus:403}),null,'PROBE_SHAPE',200],
  [()=>Response.json({kind:'FIXED_TARGET_BOUNDARY_FAILURE',index:1,reason:'TARGET_STATUS',httpStatus:403,body:'PRIVATE_FIXTURE'}),null,'PROBE_SHAPE',200],
  [()=>Response.json({kind:'FIXED_TARGET_BOUNDARY_OBSERVATION',rows:expectedRows().slice(0,6)}),null,'PROBE_SHAPE',200],
  [()=>{const rows=expectedRows();rows[1].check='hoDenied';return Response.json({kind:'FIXED_TARGET_BOUNDARY_OBSERVATION',rows});},1,'PROBE_CHECK',404],
  [()=>{const rows=expectedRows();rows[3].status=200;return Response.json({kind:'FIXED_TARGET_BOUNDARY_OBSERVATION',rows});},3,'PROBE_CHECK',200],
  [()=>{const rows=expectedRows();rows[4].pass=false;return Response.json({kind:'FIXED_TARGET_BOUNDARY_OBSERVATION',rows});},4,'PROBE_CHECK',404],
  [()=>{const rows=expectedRows();rows[5].body='PRIVATE_FIXTURE';return Response.json({kind:'FIXED_TARGET_BOUNDARY_OBSERVATION',rows});},5,'PROBE_CHECK',404],
 ];
 for(const [fetcher,index,reason,httpStatus] of cases){
  const {result,error}=await probe(fetcher);assert.equal(result,undefined);assert.ok(error instanceof SafeBoundaryReadError);
  const receipt=makeRehearsalFailureReceipt({stage:'LIFECYCLE_BOUNDARY',error,run,source});
  assert.deepEqual(receipt.boundary,{index,reason,httpStatus});assert.equal(receipt.qualified,false);assert.equal(receipt.releaseAuthorized,false);
  assert.doesNotMatch(JSON.stringify(receipt),/PRIVATE_FIXTURE|https:|headers|stack|message/);
 }
});
test('boundary diagnostic allowlist rejects dynamic fields and out-of-range values',()=>{
 for(const evidence of [{index:-1,reason:'TARGET_STATUS',httpStatus:403},{index:1,reason:'TARGET_WRITE_RECEIPT',httpStatus:400},{index:0,reason:'TARGET_TRANSPORT',httpStatus:403},{index:null,reason:'PROBE_STATUS',httpStatus:200},{index:null,reason:'PROBE_STATUS',httpStatus:999},{index:0,reason:'SECRET',httpStatus:404}])assert.equal(isSafeBoundaryFailure(evidence),false);
 assert.throws(()=>new SafeBoundaryReadError(1,'PRIVATE_FIXTURE',403));
});

test('diagnostic caller denial marker only on anonymous fixed probe; unchanged status and no target effect',async()=>{
 const c=await caller(),p='/__pino_private_boundary_probe';
 const invalid=[
  [new Request(origin+p,{headers:{host:'wrong.invalid'}}),'CALLER_ORIGIN'],
  [new Request('https://wrong.invalid'+p),'CALLER_ORIGIN'],
  [new Request(origin+p+'?unexpected=1'),'CALLER_INPUT'],
  [new Request(origin+p,{method:'HEAD'}),'CALLER_INPUT']
 ];
 for(const [req,expected] of invalid){
  const r=await c.direct(req);assert.equal(r.status,404);
  assert.equal(r.headers.get('x-pino-private-probe-denial'),expected);assert.equal(await r.text(),'');
 }
 for(const req of [new Request(origin+p,{headers:{authorization:'fixture'}}),new Request(origin+p,{headers:{cookie:'fixture'}}),new Request(origin+p,{method:'POST',body:'fixture'}),new Request(origin+'/api/bo/context',{headers:{host:'wrong.invalid'}})]){
  const r=await c.direct(req);assert.equal(r.status,404);assert.equal(r.headers.get('x-pino-private-probe-denial'),null);
 }
 assert.equal(c.seen.length,0);
});
test('outer 404 attribution uses closed marker only, never treats absence or arbitrary values as proof',async()=>{
 for(const [status,marker,reason] of [[404,'CALLER_ORIGIN','PROBE_CALLER_ORIGIN'],[404,'CALLER_INPUT','PROBE_CALLER_INPUT'],[404,'PRIVATE_FIXTURE','PROBE_STATUS'],[404,null,'PROBE_STATUS'],[403,'CALLER_ORIGIN','PROBE_STATUS']]){
  const {result,error}=await probe(()=>new Response('PRIVATE_FIXTURE',{status,headers:marker===null?{}:{'x-pino-private-probe-denial':marker}}));
  assert.equal(result,undefined);assert.ok(error instanceof SafeBoundaryReadError);
  const receipt=makeRehearsalFailureReceipt({stage:'LIFECYCLE_BOUNDARY',error,run,source});
  assert.deepEqual(receipt.boundary,{index:null,reason,httpStatus:status});assert.equal(receipt.qualified,false);assert.equal(receipt.releaseAuthorized,false);assert.doesNotMatch(JSON.stringify(receipt),/PRIVATE_FIXTURE|https:|headers|stack|message/);
 }
 assert.equal(isSafeBoundaryFailure({index:null,reason:'PROBE_CALLER_ORIGIN',httpStatus:403}),false);
 assert.equal(isSafeBoundaryFailure({index:0,reason:'PROBE_CALLER_INPUT',httpStatus:404}),false);
});
