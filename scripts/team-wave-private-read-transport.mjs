/** PAP-2606: source-only private service-binding transport, not release authority.
 * No public ingress, arbitrary URL forwarding, secret lookup or provider mutation.
 * Only invoke inside the independently admitted private rehearsal operator.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {ROUTES} from './team-wave-contract.mjs';
import {SafeBoundaryReadError,isSafeBoundaryFailure} from './team-wave-rehearsal-diagnostics.mjs';
import {privateRehearsalNames,assertPrivateProviderObservation} from './team-wave-private-provider-contract.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const digest=/^[0-9a-f]{64}$/;
const rolePaths=['/api/bo/context','/api/bo/workforce/planning/bootstrap','/api/bo/workforce/planning/global-weeks','/api/bo/workforce/planning/weekly','/api/staff-auth/status',...ROUTES];
function factory(policy){
 const origin='https://bo.pinohouse.art',auth='/api/staff-auth/',base='/api/bo/workforce/planning/';
 const assets=new Set(policy.assets),roles=new Set(policy.rolePaths),cookieName='pino_staff_password_session';
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 const denied=(status=404,diagnostic=null)=>new Response(null,{status,headers:{'cache-control':'no-store',...(diagnostic===null?{}:{'x-pino-private-probe-denial':diagnostic})}});
 // A fixed, anonymous diagnostic dispatched directly to the target, never an
 // arbitrary proxy. The invalid POST has neither credentials, Idempotency-Key,
 // nor a payload; the handler rejects it before any business binding call.
 async function boundaryProbe(target){
  const rows=[];
  const specs=[
   ['writeDenied','https://bo.pinohouse.art/api/bo/workforce/planning/assignment','POST','bo.pinohouse.art'],
   ...['/bo/workforce-availability','/bo/workforce-assignments'].flatMap(path=>[
    ['otherHostDenied',origin+path,'GET','invalid.example'],
    ['hoDenied','https://ho.pinohouse.art'+path,'GET','ho.pinohouse.art'],
    ['tosBoundaryPreserved','https://tos.pinohouse.art'+path,'GET','tos.pinohouse.art']])
  ];
  // A failure envelope is not a qualification receipt. Stop at the first
  // unexpected response (including provider refusal); never retry a probe.
  const fail=(index,reason,httpStatus=null)=>Response.json({kind:'FIXED_TARGET_BOUNDARY_FAILURE',index,reason,httpStatus},{headers:{'cache-control':'no-store'}});
  for(const [index,[check,url,method,host]] of specs.entries()){
   let r;
   try{r=await target.fetch(new Request(url,{method,redirect:'manual',headers:{host,'cache-control':'no-store',accept:'application/json'}}));}
   catch{return fail(index,'TARGET_TRANSPORT');}
   if(!Number.isInteger(r?.status)||r.status<100||r.status>599)return fail(index,'TARGET_RESPONSE');
   const status=r.status;
   if(check==='writeDenied'&&status===400){
    // Preserve the exact input-validation predicate; never emit its body.
    let b;try{b=await r.json();}catch{return fail(index,'TARGET_WRITE_RECEIPT',status);}
    if(b?.error?.code!=='PLATFORM_INVALID_INPUT'||Object.hasOwn(b,'data')||b.error.message!=='Idempotency-Key is required')return fail(index,'TARGET_WRITE_RECEIPT',status);
   }else{
    try{await r.body?.cancel();}catch{return fail(index,'TARGET_BODY',status);}
    if(status!==(check==='writeDenied'?405:404))return fail(index,'TARGET_STATUS',status);
   }
   rows.push({check,status,pass:true});
  }
  return Response.json({kind:'FIXED_TARGET_BOUNDARY_OBSERVATION',rows},{headers:{'cache-control':'no-store'}});
 }
 function exactQuery(u,keys){
  const entries=[...u.searchParams.entries()];
  return entries.length===keys.length&&keys.every(k=>entries.filter(([n,v])=>n===k&&uuid.test(v)).length===1);
 }
 async function loginBody(request){
  if(request.headers.get('content-type')!=='application/json'||!request.body)return null;
  const reader=request.body.getReader(),chunks=[];let size=0;
  try{for(;;){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>8192){await reader.cancel();return null;}chunks.push(r.value);}}
  finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
  const parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if(!parsed||Object.keys(parsed).sort().join(',')!=='email,password'||typeof parsed.email!=='string'||!/^[^@\s]+@[^@\s]+$/.test(parsed.email)||parsed.email.length>320||typeof parsed.password!=='string'||!parsed.password.length||parsed.password.length>4096)return null;
  return JSON.stringify({email:parsed.email,password:parsed.password});
 }
 return {async fetch(request,env){
  try{
   if(!(request instanceof Request)||!env?.TARGET||typeof env.TARGET.fetch!=='function')return denied(502);
   const u=new URL(request.url),p=u.pathname,m=request.method,host=request.headers.get('host');
   const anonymousProbe=p==='/__pino_private_boundary_probe'&&!request.headers.has('cookie')&&!request.headers.has('authorization')&&!request.body;
   if(u.origin!==origin||u.username||u.password||u.hash||(host!==null&&host!=='bo.pinohouse.art'))return denied(404,anonymousProbe?'CALLER_ORIGIN':null);
   if(p==='/__pino_private_boundary_probe'){
    if(m!=='GET'||u.search||request.body||request.headers.has('cookie')||request.headers.has('authorization'))return denied(404,anonymousProbe?'CALLER_INPUT':null);
    return await boundaryProbe(env.TARGET);
   }
   const rawCookie=request.headers.get('cookie');
   if(rawCookie!==null&&!new RegExp('^'+cookieName+'=[A-Za-z0-9._~%+=/-]{1,4096}$').test(rawCookie))return denied();
   const isAsset=assets.has(p),login=p===auth+'login',logout=p===auth+'logout';
   let body,accept='application/json';
   if(isAsset){
    if(m!=='GET'||u.search||rawCookie!==null||request.body)return denied();
    accept='*/*';
   }else if(roles.has(p)){
    if(m!=='GET'||request.body)return denied();
    const good=p===base+'weekly'?exactQuery(u,['centerId','termWeekId']):
      p===base+'global-weeks'||p.startsWith('/bo/')?exactQuery(u,['centerId']):
      p==='/api/bo/context'?exactQuery(u,[])||exactQuery(u,['centerId']):exactQuery(u,[]);
    if(!good)return denied();
    if(p.startsWith('/bo/'))accept='text/html';
   }else if(login||logout){
    if(m!=='POST'||u.search)return denied();
    if(login){if(rawCookie!==null)return denied();body=await loginBody(request);if(body===null)return denied();}
    else if(rawCookie===null||request.body)return denied();
   }else return denied();
   const headers=new Headers({host:'bo.pinohouse.art','cache-control':'no-store',accept});
   if(isAsset)headers.set('accept-encoding','identity');
   if(rawCookie!==null)headers.set('cookie',rawCookie);
   if(login)headers.set('content-type','application/json');
   const response=await env.TARGET.fetch(new Request(u,{method:m,headers,redirect:'manual',...(login?{body}:{})}));
   return response instanceof Response?response:denied(502);
  }catch{return denied(502);}
 }};
}
export function preparePrivateReadTransport({run,prepared,candidate,packageProof,accountId}){
 assert.match(accountId,/^[0-9a-f]{32}$/);
 assert.deepEqual(prepared.names,privateRehearsalNames(run,candidate.source));
 assert.equal(prepared.config.name,prepared.names.name);
 assert.equal(prepared.config.workers_dev,false);assert.equal(prepared.config.preview_urls,false);
 assert.equal(candidate.status,'NONPROMOTING_CANDIDATE_PASS');assert.equal(candidate.releaseAuthorized,false);
 assert.match(candidate.packageManifestSha256,digest);
 assert.equal(packageProof.packageManifestSha256,candidate.packageManifestSha256);
 assert.equal(hash(JSON.stringify(packageProof.files)),candidate.packageManifestSha256);
 const files=packageProof.files.filter(f=>typeof f.path==='string'&&f.path.startsWith('assets/'));
 assert.equal(files.length,packageProof.assetsCount);assert.ok(files.length>0&&files.length<=10000);
 const assets=files.map(f=>{
  assert.match(f.sha256,digest);assert.ok(Number.isSafeInteger(f.bytes)&&f.bytes>=0&&f.bytes<=32*1024*1024);
  const segments=f.path.slice(7).split('/');
  assert.ok(segments.every(p=>p&&p!=='.'&&p!=='..'&&!/[\\:\x00-\x1f\x7f]/.test(p)));
  const path='/'+segments.map(encodeURIComponent).join('/');
  assert.ok(!path.startsWith('/api/')&&!rolePaths.includes(path)&&!['/staff-login','/staff-password/change'].includes(path),'asset/role collision');
  return path;
 });
 assert.equal(new Set(assets).size,assets.length);
 const policy={assets,rolePaths};
 const source='export default ('+factory.toString()+')('+JSON.stringify(policy)+');\n';
 const common={account_id:accountId,main:'caller.mjs',compatibility_date:prepared.config.compatibility_date,workers_dev:false,preview_urls:false,keep_vars:false};
 const callerConfig={...common,name:prepared.names.callerName,services:[{binding:'TARGET',service:prepared.names.name}]};
 const clientConfig={...common,name:prepared.names.callerName+'-client',services:[{binding:'CALLER',service:prepared.names.callerName,remote:true}]};
 return {policy,source,sourceSha256:hash(source),callerConfig,clientConfig};
}
/** Observe actual provider state at both ends; dependency injection is for
 * local regression testing only. No qualification receipt is asserted here.
 */
export async function withPrivateReadTransport({run,prepared,candidate,packageProof,accountId,clientConfigPath,observeProvider,observeCallerSource,execute,platformProxy}){
 assert.equal(typeof observeProvider,'function');assert.equal(typeof observeCallerSource,'function');assert.equal(typeof execute,'function');
 const spec=preparePrivateReadTransport({run,prepared,candidate,packageProof,accountId});
 assert.deepEqual(JSON.parse(await readFile(clientConfigPath,'utf8')),spec.clientConfig);
 const observe=async()=>{
  const owned=assertPrivateProviderObservation({prepared,candidateReceipt:candidate,observed:await observeProvider()});
  const code=await observeCallerSource(owned.callerVersion);
  assert.equal(code?.version,owned.callerVersion,'caller version drift');
  assert.ok(code.sourceBytes instanceof Uint8Array,'exact caller module bytes required');
  assert.equal(hash(code.sourceBytes),spec.sourceSha256,'caller source drift');
  return owned;
 };
 const before=await observe();
 let proxy;
 try{
  const open=platformProxy??(await import('wrangler')).getPlatformProxy;
  proxy=await open({configPath:clientConfigPath,persist:false,remoteBindings:true});
  assert.equal(typeof proxy?.env?.CALLER?.fetch,'function');assert.equal(typeof proxy.dispose,'function');
  const handler=factory(spec.policy);
  const transport=req=>new URL(req.url).pathname==='/__pino_private_boundary_probe'?Promise.resolve(new Response(null,{status:404})):handler.fetch(req,{TARGET:proxy.env.CALLER});
  const observeBoundary=async()=>{
   let r;
   try{r=await proxy.env.CALLER.fetch(new Request('https://bo.pinohouse.art/__pino_private_boundary_probe',{headers:{host:'bo.pinohouse.art','cache-control':'no-store'},redirect:'manual'}));}
   catch{throw new SafeBoundaryReadError(null,'PROBE_TRANSPORT');}
   if(!Number.isInteger(r?.status)||r.status<100||r.status>599)throw new SafeBoundaryReadError(null,'PROBE_RESPONSE');
   if(r.status!==200){
    let reason='PROBE_STATUS';
    // Closed diagnostic labels only; never retain provider headers or bodies.
    // Missing/unrecognized marker remains ambiguous, not qualification.
    if(r.status===404){try{const m=r.headers.get('x-pino-private-probe-denial');if(m==='CALLER_ORIGIN')reason='PROBE_CALLER_ORIGIN';else if(m==='CALLER_INPUT')reason='PROBE_CALLER_INPUT';}catch{}}
    try{await r.body?.cancel();}catch{}throw new SafeBoundaryReadError(null,reason,r.status);
   }
   let b;try{b=await r.json();}catch{throw new SafeBoundaryReadError(null,'PROBE_JSON',200);}
   const keys=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)?Object.keys(o).sort().join(','):'';
   if(b?.kind==='FIXED_TARGET_BOUNDARY_FAILURE'){
    const {index,reason,httpStatus}=b;
    if(keys(b)!=='httpStatus,index,kind,reason'||typeof reason!=='string'||!reason.startsWith('TARGET_')||!isSafeBoundaryFailure({index,reason,httpStatus}))throw new SafeBoundaryReadError(null,'PROBE_SHAPE',200);
    throw new SafeBoundaryReadError(index,reason,httpStatus);
   }
   const checks=['writeDenied','otherHostDenied','hoDenied','tosBoundaryPreserved','otherHostDenied','hoDenied','tosBoundaryPreserved'];
   if(b?.kind!=='FIXED_TARGET_BOUNDARY_OBSERVATION'||keys(b)!=='kind,rows'||!Array.isArray(b.rows)||b.rows.length!==checks.length)throw new SafeBoundaryReadError(null,'PROBE_SHAPE',200);
   for(const [index,check] of checks.entries()){
    const x=b.rows[index],status=Number.isInteger(x?.status)&&x.status>=100&&x.status<=599?x.status:null;
    if(keys(x)!=='check,pass,status'||x.check!==check||x.pass!==true||!(check==='writeDenied'?[400,405].includes(status):status===404))throw new SafeBoundaryReadError(index,'PROBE_CHECK',status);
   }
   return {kind:'ACTUAL_PRIVATE_BOUNDARY_NEGATIVE_OBSERVATION',productionBusinessWrites:false,synthetic:false,writeDenialNoEffectVerified:true,checks:Object.fromEntries(['writeDenied','otherHostDenied','hoDenied','tosBoundaryPreserved'].map(k=>[k,'PASS']))};
  };
  const result=await execute(transport,observeBoundary);
  assert.deepEqual(await observe(),before,'private provider drift');
  return result;
 }finally{if(proxy)await proxy.dispose();}
}
