import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {preparePrivateReadTransport,withPrivateReadTransport} from './team-wave-private-read-transport.mjs';
import {privateRehearsalNames} from './team-wave-private-provider-contract.mjs';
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
 for(const write of [()=>new Response('ok'),()=>Response.json({error:{code:'OTHER'}},{status:400})]){
 const r=await handler.fetch(new Request(origin+'/__pino_private_boundary_probe'),{TARGET:{fetch:async req=>req.method==='POST'?write():new Response(null,{status:404})}});
 assert.equal((await r.json()).rows[0].pass,false);}
});
