/** PAP-2724: successor-only, bounded native smoke for disposable hosted cohort.
 * This module performs no provider provisioning and grants no authority. The
 * protected operator must independently qualify the private Core/Team/Caller,
 * fixture ownership, exact bytes, assets, cleanup and release admission.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {observeExactAssetManifest} from './team-wave-protected-asset-observation.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const inputHash='b2c573ed14a2405b228381bd02ca5e17b4c02f19949ca83e25f2b6887e7237fa';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const cookie=/^[A-Za-z0-9._~%+=/-]{1,4096}$/;
const roles=['founder','manager','staff'];
const surfaces={founder:'ho',manager:'bo',staff:'tos'};
const origin=s=>'https://'+s+'.pinohouse.art';
const gateway='https://bo.pinohouse.art/__pino_m12_greenfield_native_smoke/';
const marker=(i,c)=>[i.userId,i.staffMemberId,c].join(':');
const exactKeys=(o,keys)=>assert.deepEqual(Object.keys(o).sort(),[...keys].sort());
function factory(policy){
 const denied=(status=404)=>new Response(null,{status,headers:{'cache-control':'no-store'}});
 const tok=/^pino_staff_password_session=[A-Za-z0-9._~%+=/-]{1,4096}$/;
 const gateway='https://bo.pinohouse.art/__pino_m12_greenfield_native_smoke/';
 async function readLogin(r,email){
  if(r.headers.get('content-type')!=='application/json'||!r.body)return null;
  const rd=r.body.getReader(),chunks=[];let size=0;
  try{for(;;){const x=await rd.read();if(x.done)break;size+=x.value.byteLength;if(size>8192){await rd.cancel();return null}chunks.push(x.value)}}finally{rd.releaseLock()}
  const b=new Uint8Array(size);let at=0;for(const c of chunks){b.set(c,at);at+=c.length}
  const j=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
  if(!j||Object.keys(j).sort().join(',')!=='email,password'||j.email!==email||typeof j.password!=='string'||!j.password.length||j.password.length>4096)return null;
  return JSON.stringify({email:j.email,password:j.password});
 }
 return {async fetch(r,env){
  try{
   if(!(r instanceof Request)||typeof env?.TARGET?.fetch!=='function')return denied(502);
   const u=new URL(r.url);if(u.origin!=='https://bo.pinohouse.art'||u.search||u.hash||u.username||u.password||!r.url.startsWith(gateway)||r.headers.has('authorization'))return denied();
   const k=r.url.slice(gateway.length);
   if(!Object.hasOwn(policy,k))return denied();
   const q=policy[k],c=r.headers.get('cookie');
   if(r.method!==q.method||(q.token?(c===null||!tok.test(c)):c!==null))return denied();
   let body;
   if(q.email){body=await readLogin(r,q.email);if(body===null)return denied();}
   else if(r.body||r.headers.has('content-type'))return denied();
   const dest=new URL(q.url),h=new Headers({host:q.host??dest.host,'cache-control':'no-store',accept:q.page?'text/html':'application/json'});
   if(q.asset){h.set('accept','*/*');h.set('accept-encoding','identity');}
   if(c)h.set('cookie',c);if(q.marker)h.set('x-pino-m11-tos-shift',q.marker);
   if(q.method==='POST')h.set('origin',dest.origin);if(q.email)h.set('content-type','application/json');
   const res=await env.TARGET.fetch(new Request(dest,{method:q.method,headers:h,redirect:'manual',...(body===undefined?{}:{body})}));
   return res instanceof Response?res:denied(502);
  }catch{return denied(502)}
 }};
}
export function prepareM12NativeSmoke({inputBytes,identities,centerId,foreignCenterId}){
 assert.equal(hash(inputBytes),inputHash);const input=JSON.parse(inputBytes);
 assert.equal(input.kind,'PAP2724_M12_GREENFIELD_INPUT_DRAFT');assert.equal(input.scope,'ho-bo-tos-mvp-v1');assert.equal(input.candidate.source,'ce922500bf1a3643056724ec532de23beb2a26e7');assert.equal(input.candidate.artifact,16608921188);assert.equal(input.core.tree,'ad34efc0cb1f1edd79b4416fabfffb9bbd65814a');assert.equal(input.sendable,false);assert.equal(input.hostedAuthorized,false);assert.equal(input.releaseAuthorized,false);assert.equal(input.core.source,"63eaab0c0c613908047c197d00ff9e6414d5ce5b");assert.equal(input.core.version,"f38cb133-8201-47a3-8de1-3812314a762f");assert.equal(input.desiredFlags.PAP2715_HO_PRODUCTION_COMPATIBILITY,"disabled");
 assert.ok(uuid.test(centerId)&&uuid.test(foreignCenterId)&&centerId!==foreignCenterId);exactKeys(identities,roles);
 const ids=[],i={};for(const role of roles){const x=identities[role];exactKeys(x,['email','userId','staffMemberId']);assert.equal(x.email,'qa-pap2724-'+role+'@example.invalid');assert.ok(uuid.test(x.userId));assert.ok(role==='founder'?x.staffMemberId===null:uuid.test(x.staffMemberId));ids.push(x.userId,...(x.staffMemberId?[x.staffMemberId]:[]));i[role]={...x}}
 assert.equal(ids.length,new Set(ids).size);
 const policy={};
 const add=(key,s,p,{method='GET',token=false,page=false,email,mark,host}={})=>{assert.ok(!Object.hasOwn(policy,key));policy[key]={method,token,page,url:origin(s)+p,...(email?{email}:{}),...(mark?{marker:mark}:{}),...(host?{host}:{})};};
 const context={founder:'/api/bo/context',manager:'/api/bo/context?centerId='+centerId,staff:'/api/workforce/context'};
 const page={founder:'/ho/centers',manager:'/bo?centerId='+centerId,staff:'/tos?centerId='+centerId};
 for(const role of roles){
  const s=surfaces[role],mark=role==='staff'?marker(i.staff,centerId):undefined;
  assert.ok(input.pages.some(p=>p.path===page[role].split('?')[0]&&p.surface===s&&p.sourceDisposition!=='LOCKED_SOURCE'));
  add('login-'+role,s,'/api/staff-auth/login',{method:'POST',email:i[role].email});
  add('anon-status-'+role,s,'/api/staff-auth/status');
  add('status-'+role,s,'/api/staff-auth/status',{token:true});
  add('logout-'+role,s,'/api/staff-auth/logout',{method:'POST',token:true});
  add('anon-context-'+role,s,context[role],{mark});
  add('context-'+role,s,context[role],{token:true,mark});
  add('page-'+role,s,page[role],{token:true,page:true});
  add('wrong-host-'+role,s,page[role],{host:'invalid.example'});
  add('post-page-'+role,s,page[role],{method:'POST'});
 }
 add('manager-ho','ho',context.founder,{token:true});add('staff-ho','ho',context.founder,{token:true});
 add('staff-bo','bo',context.manager,{token:true});
 add('manager-foreign','bo','/api/bo/context?centerId='+foreignCenterId,{token:true});
 add('staff-foreign','tos',context.staff,{token:true,mark:marker(i.staff,foreignCenterId)});
 add('staff-mismatch','tos',context.staff,{token:true,mark:marker(i.manager,centerId)});
 const assetFiles=input.packageInventory.filter(f=>f.path.startsWith('assets/'));assert.equal(assetFiles.length,297);
 assert.equal(hash(JSON.stringify(input.packageInventory)),input.candidate.inventory);
 const assets={};for(const [index,f] of assetFiles.entries()){
  const parts=f.path.slice(7).split('/');assert.ok(parts.every(x=>x&&x!=='.'&&x!=='..'&&!/[\\:\x00-\x1f\x7f]/.test(x)));
  const path='/'+parts.map(encodeURIComponent).join('/');assert.ok(!path.startsWith('/api/')&&!path.startsWith('/__pino_m12_greenfield_native_smoke/')&&!Object.hasOwn(assets,path));
  const key='asset-'+index;policy[key]={method:'GET',token:false,page:false,asset:true,url:origin('bo')+path};assets[path]=key;
 }
 const source='export default ('+factory.toString()+')('+JSON.stringify(policy)+');\n';
 return {kind:'M12_GREENFIELD_NATIVE_SMOKE_PLAN',scope:input.scope,source,sourceSha256:hash(source),policy,assets,identities:i,centerId,foreignCenterId,sourceOnly:true,hostedAuthorized:false,releaseAuthorized:false};
}
async function boundedBody(r){
 assert.ok(r instanceof Response);const rd=r.body?.getReader();if(!rd)return '';
 let size=0;const chunks=[];try{for(;;){const x=await rd.read();if(x.done)break;size+=x.value.byteLength;if(size>8*1024*1024){await rd.cancel();throw Error('BODY_LIMIT')}chunks.push(Buffer.from(x.value))}}finally{rd.releaseLock()}
 return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
}
const identityMatches=(d,i)=>d?.userId===i.userId&&d?.staffMemberId===i.staffMemberId&&d?.email===i.email;
async function data(r){assert.equal(r.status,200);const v=JSON.parse(await boundedBody(r));assert.ok(v?.data&&typeof v.data==='object'&&!Array.isArray(v.data));return v.data;}
async function deny(r,allowed=[401,403,404]){assert.ok(allowed.includes(r.status),'native denial not observed');await r.body?.cancel();return r.status;}
export async function observeRevokedStaffContext(r,identity){
 if(r.status!==200)return deny(r);
 // Workforce context remains a valid authenticated endpoint with zero
 // entitled centers after assignment removal. No resource may be returned.
 const d=await data(r);assert.ok(identityMatches(d,identity));
 assert.equal(d.founderMode,false);assert.deepEqual(d.centers,[]);assert.deepEqual(d.termWeeks,[]);
 if(Object.hasOwn(d,'permissionKeys'))assert.deepEqual(d.permissionKeys,[]);
 if(Object.hasOwn(d,'entitled'))assert.equal(d.entitled,false);
 return 200;
}
/** This calls the real passed transport; no implicit mock or success fallback.
 * Role removal is a separate bounded native fixture callback. No live user,
 * credential or arbitrary Core command is admitted by this module.
 */
export async function runM12NativeSmoke({inputBytes,identities,centerId,foreignCenterId,privateFetch,secretFor,revokeFixtureRole}){
 const plan=prepareM12NativeSmoke({inputBytes,identities,centerId,foreignCenterId});assert.equal(typeof privateFetch,'function');assert.equal(typeof secretFor,'function');assert.equal(typeof revokeFixtureRole,'function');
 const tokens={},rows=[];let stage='begin',failure=null,clean=true;
 const send=(key,token,password)=>{const q=plan.policy[key];assert.ok(q);assert.ok(q.token?cookie.test(token??''):token===undefined);assert.ok(q.email?typeof password==='string'&&password.length>0&&password.length<=4096:password===undefined);const headers=new Headers({'cache-control':'no-store'});if(token)headers.set('cookie','pino_staff_password_session='+token);if(q.email)headers.set('content-type','application/json');return privateFetch(new Request(gateway+key,{method:q.method,headers,redirect:'manual',...(q.email?{body:JSON.stringify({email:q.email,password})}:{})}));};
 const check=async(name,fn)=>{stage=name;const status=await fn();rows.push({check:name,status:status??200});};
 try{
  for(const role of roles){
   await check('anonymous-status-'+role,async()=>{assert.equal((await data(await send('anon-status-'+role))).authenticated,false)});
   await check('anonymous-context-'+role,async()=>deny(await send('anon-context-'+role)));
   await check('login-'+role,async()=>{
    const r=await send('login-'+role,undefined,await secretFor(role));
    const raw=r.headers.getSetCookie().filter(x=>x.startsWith('pino_staff_password_session='));
    if(raw.length===1){const v=raw[0].split(';',1)[0].slice('pino_staff_password_session='.length);if(cookie.test(v))tokens[role]=v}
    assert.ok(tokens[role]);const d=await data(r);assert.ok(identityMatches(d,plan.identities[role])&&d.passwordChangeRequired===false);
   });
   await check('status-'+role,async()=>{const d=await data(await send('status-'+role,tokens[role]));assert.ok(d.authenticated===true&&identityMatches(d,plan.identities[role])&&d.passwordChangeRequired===false)});
   await check('context-'+role,async()=>{const d=await data(await send('context-'+role,tokens[role]));assert.ok(identityMatches(d,plan.identities[role]));if(role==='staff'){assert.equal(d.founderMode,false);assert.deepEqual(d.centers.map(x=>x.id),[centerId])}else{assert.equal(d.surface,'BO');assert.equal(d.entitled,true);assert.ok(Array.isArray(d.permissionKeys));if(role==='manager')assert.ok(d.permissionKeys.includes('workforce.plan.view'))}});
   await check('page-'+role,async()=>{const r=await send('page-'+role,tokens[role]);assert.equal(r.status,200);assert.match(r.headers.get('content-type')??'',/^text\/html\b/i);const h=await boundedBody(r);assert.ok(h.length>1000&&!/NEXT_HTTP_ERROR_FALLBACK;40[134]|NEXT_REDIRECT;[^"]*staff-login/.test(h))});
   await check('wrong-host-'+role,async()=>deny(await send('wrong-host-'+role),[404]));
   await check('post-page-'+role,async()=>deny(await send('post-page-'+role),[404,405]));
  }
  for(const [key,role] of [['manager-ho','manager'],['staff-ho','staff'],['staff-bo','staff'],['manager-foreign','manager'],['staff-foreign','staff'],['staff-mismatch','staff']])
   await check(key,async()=>deny(await send(key,tokens[role])));
  // Independently remove only fixture role assignments; the same live token
  // must no longer admit the previously authorized Center/context.
  for(const role of ['manager','staff'])await check('revoked-role-'+role,async()=>{await revokeFixtureRole(role);const r=await send('context-'+role,tokens[role]);return role==='staff'?observeRevokedStaffContext(r,plan.identities.staff):deny(r)});
 }catch{failure=stage}
 finally{
  for(const role of roles){
   if(!tokens[role])continue;
   try{const d=await data(await send('logout-'+role,tokens[role]));assert.equal(d.revoked,true);const old=await data(await send('status-'+role,tokens[role]));assert.equal(old.authenticated,false);rows.push({check:'old-token-denied-'+role,status:200});}
   catch{clean=false}
   delete tokens[role];
  }
 }
 if(failure||!clean)throw Error('M12_NATIVE_SMOKE_HOLD:'+(!clean?'SESSION_CLEANUP':failure));
 assert.equal(rows.length,35);
 return {schemaVersion:1,kind:'M12_GREENFIELD_NATIVE_SMOKE_OBSERVATIONS',scope:plan.scope,teamSource:'ce922500bf1a3643056724ec532de23beb2a26e7',coreTree:'ad34efc0cb1f1edd79b4416fabfffb9bbd65814a',callerSourceSha256:plan.sourceSha256,checks:rows,domainParity:'DEFERRED_NOT_PASS',providerQualification:false,productionAcceptance:false,releaseAuthorized:false};
}

/** Reuse the legacy byte observer, not its pilot acceptance. Each asset
 * request maps to one fixed, anonymous, candidate-owned caller operation.
 */
export async function observeM12NativeAssets({inputBytes,identities,centerId,foreignCenterId,privateFetch}){
 const plan=prepareM12NativeSmoke({inputBytes,identities,centerId,foreignCenterId});
 const input=JSON.parse(inputBytes);assert.equal(typeof privateFetch,'function');
 return observeExactAssetManifest({packageProof:{packageManifestSha256:input.candidate.inventory,files:input.packageInventory,assetsCount:297},expectedPackageManifestSha256:input.candidate.inventory,transport:async r=>{
  const u=new URL(r.url);assert.ok(u.origin===origin('bo')&&r.method==='GET'&&!u.search&&!u.hash&&!r.body&&!r.headers.has('cookie')&&Object.hasOwn(plan.assets,u.pathname));
  return privateFetch(new Request(gateway+plan.assets[u.pathname],{method:'GET',redirect:'manual',headers:{'cache-control':'no-store'}}));
 }});
}
