/** PAP-2606: source-only private service-binding transport, not release authority.
 * No public ingress, arbitrary URL forwarding, secret lookup or provider mutation.
 * Only invoke inside the independently admitted private rehearsal operator.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {ROUTES} from './team-wave-contract.mjs';
import {privateRehearsalNames,assertPrivateProviderObservation} from './team-wave-private-provider-contract.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const digest=/^[0-9a-f]{64}$/;
const rolePaths=['/api/bo/context','/api/bo/workforce/planning/bootstrap','/api/bo/workforce/planning/global-weeks','/api/bo/workforce/planning/weekly','/api/staff-auth/status',...ROUTES];
function factory(policy){
 const origin='https://bo.pinohouse.art',auth='/api/staff-auth/',base='/api/bo/workforce/planning/';
 const assets=new Set(policy.assets),roles=new Set(policy.rolePaths),cookieName='pino_staff_password_session';
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 const denied=(status=404)=>new Response(null,{status,headers:{'cache-control':'no-store'}});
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
   if(u.origin!==origin||u.username||u.password||u.hash||(host!==null&&host!=='bo.pinohouse.art'))return denied();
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
  const transport=req=>handler.fetch(req,{TARGET:proxy.env.CALLER});
  const result=await execute(transport);
  assert.deepEqual(await observe(),before,'private provider drift');
  return result;
 }finally{if(proxy)await proxy.dispose();}
}
