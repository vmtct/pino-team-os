import test from 'node:test';
import assert from 'node:assert/strict';
import {runProtectedRoleReadMatrix,runProtectedFounderOnlyReads} from './team-wave-protected-role-reads.mjs';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function fixture(){
 const identities=Object.fromEntries(['founder','manager','staff'].map((role,i)=>[role,{email:role+'@example.invalid',userId:uid(i+10),staffMemberId:uid(i+20)}]));
 const plan={identities,centerId:uid(1),foreignCenterId:uid(2),termWeekId:uid(3),foreignTermWeekId:uid(4)};
 const sessions=new Set(),calls=[],flags={};
 const json=(d,status=200)=>Response.json({data:d},{status});
 const deny=(status)=>Response.json(flags.leak?{error:{},data:{}}:{error:{}},{status});
 const transport=async req=>{
  const u=new URL(req.url),p=u.pathname,token=req.headers.get('cookie')?.split('=')[1],role=token?.replace('fixture-','');
  calls.push({path:p,method:req.method,host:u.hostname,role:role??null});
  assert.equal(u.hostname,'bo.pinohouse.art');assert.equal(req.headers.get('host'),u.host);assert.equal(req.redirect,'manual');
  if(p==='/api/staff-auth/login'){
   const b=await req.json(),r=b.email.split('@')[0];assert.equal(b.password,'synthetic-password-'+r);assert.equal(req.headers.get('cookie'),null);
   sessions.add(r);
   return Response.json({data:{...identities[r],passwordChangeRequired:!!flags.passwordChange}},{headers:{'set-cookie':'pino_staff_password_session=fixture-'+r+'; Path=/; HttpOnly; Secure; SameSite=Strict'}});
  }
  if(p==='/api/staff-auth/logout'){if(!flags.noRevocation)sessions.delete(role);return json({revoked:true});}
  if(p==='/api/staff-auth/status')return json(sessions.has(role)?{authenticated:true,...identities[flags.wrongIdentity&&role==='manager'?'founder':role]}:{authenticated:false});
  const active=sessions.has(role);
  if(p.startsWith('/bo/'))return active?new Response(flags.streamedLogin?'NEXT_REDIRECT;staff-login'+'.'.repeat(1200):'.'.repeat(1200),{headers:{'content-type':'text/html'}}):new Response(null,{status:307,headers:{location:'https://bo.pinohouse.art/staff-login'}});
  if(!active)return deny(401);
  if(role==='staff')return flags.staffAllowed?json({}):deny(403);
  const center=u.searchParams.get('centerId');
  if(role==='manager'&&center===plan.foreignCenterId)return flags.foreignAllowed?json({}):deny(403);
  if(p.endsWith('/context'))return json({...identities[role],surface:'BO',entitled:true,permissionKeys:flags.noPermission?[]:['workforce.plan.view']});
  if(p.endsWith('/bootstrap'))return json({centers:[{id:plan.centerId,status:'active'},...((role==='founder'&&!flags.missingForeign)||flags.managerOverbroad?[{id:plan.foreignCenterId,status:'active'}]:[])]});
  if(p.endsWith('/global-weeks'))return json({termWeeks:[{id:center===plan.foreignCenterId?plan.foreignTermWeekId:plan.termWeekId}]});
  if(p.endsWith('/weekly'))return json({centerId:flags.wrongCenter?uid(99):center,termWeekId:u.searchParams.get('termWeekId'),availability:[],assignments:[]});
  throw Error('unexpected endpoint');
 };
 const secretFor=async r=>'synthetic-password-'+r;
 return {plan,transport,secretFor,sessions,calls,flags,run:()=>runProtectedRoleReadMatrix({plan,transport,secretFor})};
}
test('actual canonical read transport performs three isolated login/read/logout lifecycles and never claims promotion',async()=>{
 const f=fixture(),r=await f.run();
 assert.equal(r.status,'ROLE_READS_PASS');assert.equal(r.checks.foreignCenterDenied,'PASS');assert.equal(r.checks.writeDenied,'NOT_RUN');assert.equal(r.checks.browserAcceptance,'NOT_RUN');assert.equal(r.qualifiedProviderRehearsal,false);assert.equal(r.releaseAuthorized,false);assert.equal(f.sessions.size,0);
 assert.equal(f.calls.filter(c=>c.method==='POST').length,6);assert.ok(f.calls.filter(c=>c.method==='POST').every(c=>['/api/staff-auth/login','/api/staff-auth/logout'].includes(c.path)));
 assert.ok(!JSON.stringify(r).includes('example.invalid'));assert.ok(!JSON.stringify(r).includes('fixture-'));assert.ok(!JSON.stringify(r).includes('synthetic-password'));
});
for(const [name,flag] of [['unknown real foreign Center','missingForeign'],['overbroad Manager','managerOverbroad'],['foreign response 200','foreignAllowed'],['Staff BO grant','staffAllowed'],['wrong identity','wrongIdentity'],['missing permission','noPermission'],['cross-Center payload','wrongCenter'],['streamed login shell','streamedLogin'],['password change required','passwordChange'],['denial data leak','leak']])test('role reader refuses '+name+' and cleans issued sessions',async()=>{const f=fixture();f.flags[flag]=true;await assert.rejects(f.run(),/ROLE_READ_MATRIX_HOLD/);assert.equal(f.sessions.size,0);});
test('unproven session revocation fails closed',async()=>{const f=fixture();f.flags.noRevocation=true;await assert.rejects(f.run(),/cleanup not proven/);});
test('duplicate designated identity fails before any request',async()=>{const f=fixture();f.plan.identities.staff={...f.plan.identities.manager};await assert.rejects(f.run(),/identity collision/);assert.equal(f.calls.length,0);});

test('transport-supplied errors cannot smuggle sensitive text into a receipt or error',async()=>{const f=fixture();await assert.rejects(runProtectedRoleReadMatrix({plan:f.plan,secretFor:f.secretFor,transport:async()=>{throw Error('ROLE_READ_MATRIX_HOLD: synthetic-sensitive-value')}}),e=>e.message==='ROLE_READ_MATRIX_HOLD: protected transport or response failed');});

function founderOnlyFixture(){
 const f=fixture();f.flags.missingForeign=true;
 const plan={identity:f.plan.identities.founder,centerId:f.plan.centerId,core:{source:'a'.repeat(40),version:uid(50),deployment:uid(51)},databaseId:uid(52)};
 const state={kind:'GREENFIELD_FOUNDER_ONLY_INVENTORY',readOnly:true,core:plan.core,databaseId:plan.databaseId,activeUsers:1,activeGlobalFounders:1,activePasswordCredentials:1,founderUserId:plan.identity.userId,activeCenterIds:[plan.centerId],termWeekCount:0};
 let reads=0;const flags={},secretCalls=[];
 const transport=async req=>{const r=await f.transport(req);if(new URL(req.url).pathname.endsWith('/global-weeks')&&r.status===200&&!flags.nonempty){await r.body?.cancel();return Response.json({data:{termWeeks:[]}});}return r;};
 const observeInventory=async()=>{reads++;return flags.postDrift&&reads===2?{...state,activeUsers:2}:structuredClone(state);};
 const run=observeAuthenticatedBrowser=>runProtectedFounderOnlyReads({plan,transport,observeInventory,observeAuthenticatedBrowser,secretFor:async r=>{secretCalls.push(r);return f.secretFor(r);}});
 return {f,plan,state,flags,secretCalls,run,get reads(){return reads;}};
}
test('Founder-only empty Greenfield reads real Founder once and never asks for Manager/Staff or invented weeks',async()=>{const f=founderOnlyFixture();const r=await f.run();assert.equal(r.status,'FOUNDER_READS_PASS');assert.equal(r.checks.founderEmptyTermWeeks,'PASS');assert.equal(r.checks.weeklyRead,'NOT_APPLICABLE_NO_TERM_WEEK');assert.equal(r.checks.managerSelectedCenterRead,'DEFERRED_NO_ACTIVE_IDENTITY');assert.equal(r.checks.staffDenied,'DEFERRED_NO_ACTIVE_IDENTITY');assert.equal(r.checks.foreignCenterDenied,'DEFERRED_NO_ACTIVE_IDENTITY_OR_FOREIGN_CENTER');assert.deepEqual(f.secretCalls,['founder']);assert.equal(f.reads,2);assert.equal(f.f.sessions.size,0);assert.equal(f.f.calls.filter(c=>c.method==='POST').length,2);assert.ok(f.f.calls.every(c=>!c.path.endsWith('/weekly')));assert.equal(r.qualifiedProviderRehearsal,false);assert.equal(r.productionAcceptance,false);assert.ok(!JSON.stringify(r).includes('example.invalid'));});
for(const [name,mutate] of [['active non-Founder',f=>f.state.activeUsers=2],['wrong Founder',f=>f.state.founderUserId=uid(77)],['wrong Center',f=>f.state.activeCenterIds=[uid(77)]],['wrong Core',f=>f.state.core={...f.state.core,version:uid(77)}],['nonempty D1 weeks',f=>f.state.termWeekCount=1]])test('Founder-only refuses '+name+' before any login',async()=>{const f=founderOnlyFixture();mutate(f);await assert.rejects(f.run(),/ROLE_READ_MATRIX_HOLD/);assert.deepEqual(f.secretCalls,[]);assert.equal(f.f.calls.length,0);});
test('Founder-only refuses unexpected live weeks and cleans its session',async()=>{const f=founderOnlyFixture();f.flags.nonempty=true;await assert.rejects(f.run(),/ROLE_READ_MATRIX_HOLD/);assert.equal(f.f.sessions.size,0);});
test('Founder-only refuses post-journey inventory drift',async()=>{const f=founderOnlyFixture();f.flags.postDrift=true;await assert.rejects(f.run(),/ROLE_READ_MATRIX_HOLD/);assert.equal(f.f.sessions.size,0);});

test('Founder browser shares only the live admitted session and logout is proven afterward',async()=>{
 const f=founderOnlyFixture();let calls=0;
 const r=await f.run(async token=>{calls++;assert.equal(token,'fixture-founder');assert.equal(f.f.sessions.has('founder'),true);return {status:'BROWSER_READ_ACCEPTANCE_PASS',ownedPageClosed:true,founderEmptyStateBrowserAcceptance:true};});
 assert.equal(calls,1);assert.equal(r.browserObservation.founderEmptyStateBrowserAcceptance,true);assert.equal(f.f.sessions.size,0);assert.doesNotMatch(JSON.stringify(r),/fixture-founder/);
});
test('Founder browser failure never skips session revocation or creates a PASS',async()=>{
 const f=founderOnlyFixture();await assert.rejects(f.run(async()=>{throw Error('synthetic-cookie-secret');}),/authenticated journey failed/);assert.equal(f.f.sessions.size,0);
});
