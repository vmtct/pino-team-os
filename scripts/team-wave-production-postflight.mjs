/** PAP-2644 — actual protected serving postflight. No public proxy, arbitrary
 * target, test-account creation, credential output or business writes. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ROUTES} from './team-wave-contract.mjs';
import {GREENFIELD_POLICY,assertGreenfieldLiveChecks} from './team-wave-greenfield-evidence.mjs';
import {runProtectedFounderOnlyReads} from './team-wave-protected-role-reads.mjs';
import {observeExactAssetManifest} from './team-wave-protected-asset-observation.mjs';
import {runGuardedBoBrowserAcceptance} from './team-wave-protected-browser-acceptance.mjs';
import {classifyWaveRecovery} from './team-wave-production-recovery.mjs';
const origin='https://bo.pinohouse.art',account='952c3c8a236f8e4cbcf6ee10b86ad70c';
const readPaths=new Set(['/api/staff-auth/status','/api/bo/context','/api/bo/workforce/planning/bootstrap','/api/bo/workforce/planning/global-weeks',...ROUTES]);
const authPaths=new Set(['/api/staff-auth/login','/api/staff-auth/logout']);
const cookie='pino_staff_password_session';
export function createPublicServingReadTransport({packageProof,fetchImpl=fetch}){
 const assets=new Set(packageProof.files.filter(f=>f.path.startsWith('assets/')).map(f=>'/'+f.path.slice(7).split('/').map(encodeURIComponent).join('/')));
 assert.equal(assets.size,packageProof.assetsCount);
 return async req=>{
  assert.ok(req instanceof Request);const u=new URL(req.url);
  assert.equal(u.origin,origin);assert.ok(!u.username&&!u.password&&!u.hash&&req.redirect==='manual');assert.ok(!req.headers.has('host')||req.headers.get('host')===u.host);
  if(req.method==='GET'){
   assert.ok(readPaths.has(u.pathname)||(assets.has(u.pathname)&&!u.search&&!req.headers.has('cookie')&&!req.headers.has('authorization')));
   assert.equal(req.body,null);
  }else{assert.equal(req.method,'POST');assert.ok(authPaths.has(u.pathname)&&!u.search);if(u.pathname.endsWith('/login')){assert.ok(!req.headers.has('cookie')&&req.body&&req.headers.get('content-type')==='application/json');}else{assert.ok(req.headers.get('cookie')?.startsWith(cookie+'=')&&req.body===null);}}
  assert.ok(!req.headers.has('authorization'));
  return fetchImpl(new Request(req,{redirect:'manual',signal:AbortSignal.timeout(20000)}));
 };
}
export function liveTeamBoundaryConfig(){
 return {account_id:account,name:'pino-team-wave-serving-read-control',compatibility_date:'2026-09-01',workers_dev:false,preview_urls:false,services:[{binding:'TEAM',service:'pino-team-os',remote:true}]};
}
export async function withLiveTeamBoundary({configPath,execute,platformProxy}){
 assert.equal(typeof execute,'function');assert.deepEqual(JSON.parse(readFileSync(configPath,'utf8')),liveTeamBoundaryConfig());
 const open=platformProxy??(await import('wrangler')).getPlatformProxy;
 const p=await open({configPath,persist:false,remoteBindings:true});
 try{assert.equal(typeof p?.env?.TEAM?.fetch,'function');assert.equal(typeof p.dispose,'function');return await execute(req=>p.env.TEAM.fetch(req));}
 finally{await p.dispose();}
}
export async function assertLiveTeamTransportReady(transport){
 const r=await transport(new Request(origin+'/api/staff-auth/status',{redirect:'manual',headers:{'cache-control':'no-store',accept:'application/json'}}));
 assert.equal(r.status,200);const j=await r.json();assert.equal(j?.data?.authenticated,false);
}
export async function observeLiveTeamBoundary(transport){
 const request=(url,method,host)=>new Request(url,{method,redirect:'manual',headers:{host,'cache-control':'no-store',accept:'application/json'}});
 const r=await transport(request(origin+'/api/bo/workforce/planning/assignment','POST','bo.pinohouse.art'));
 if(r.status===400){const j=await r.json();assert.equal(j?.error?.code,'PLATFORM_INVALID_INPUT');assert.equal(j.error.message,'Idempotency-Key is required');assert.ok(!Object.hasOwn(j,'data'));}
 else{assert.equal(r.status,405);await r.body?.cancel();}
 for(const path of ROUTES){
  for(const [host,url] of [['invalid.example',origin+path],['ho.pinohouse.art','https://ho.pinohouse.art'+path],['tos.pinohouse.art','https://tos.pinohouse.art'+path]]){
   const got=await transport(request(url,'GET',host));assert.equal(got.status,404);await got.body?.cancel();
  }
 }
 return {writeDenied:'PASS',otherHostDenied:'PASS',hoDenied:'PASS',tosBoundaryPreserved:'PASS'};
}
/** Only the independently observed authenticated cookie enters this ephemeral
 * browser context. Context always closes before the role reader revokes it. */
export async function observeFounderBrowser({browser,identity,centerId,token}){
 assert.ok(/^[A-Za-z0-9._~%+=/-]{1,4096}$/.test(token));
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1440,height:900},acceptDownloads:false});
 try{
  await context.addCookies([{name:cookie,value:token,domain:'bo.pinohouse.art',path:'/',secure:true,httpOnly:true,sameSite:'Lax'}]);
  const receipt=await runGuardedBoBrowserAcceptance({context,identity,centerId,termWeekId:null,role:'founder',identityPolicy:GREENFIELD_POLICY});
  assert.equal(receipt.status,'BROWSER_READ_ACCEPTANCE_PASS');assert.equal(receipt.ownedPageClosed,true);assert.equal(receipt.founderEmptyStateBrowserAcceptance,true);
  return receipt;
 }finally{await context.close();}
}
export async function executeFounderServingPostflight({authorization:a,runId,ownedDeployment,evidence,provider,observeServing,observeInventory,plan,secretFor,publicTransport,boundaryTransport,browser,refreshAuthority}){
 assert.deepEqual(evidence.authorization,a);
 const recovery={oldDeployment:a.baseline.deployment,oldVersion:a.baseline.version,candidateVersion:a.candidateVersion,marker:'PINO_TEAM_WAVE_PRODUCTION:'+a.source+':'+runId+':1:'+a.candidateVersion};
 const snapshot=async()=>{
  await refreshAuthority();
  const h=await provider.read();const state=classifyWaveRecovery(recovery,h);
  assert.equal(state.action,'RESTORE');assert.equal(state.ownedDeployment,ownedDeployment);
  const observed=await observeServing(ownedDeployment);
  assert.equal(observed.perimeterSha256,evidence.observed.perimeterSha256);
  assert.deepEqual(observed.core,a.core);assert.deepEqual(observed.evaluator,a.evaluator);
  assert.deepEqual(observed.team,{version:a.candidateVersion,deployment:ownedDeployment});
  assert.equal(observed.privateResourcesAbsent,true);assert.equal(observed.providerPerimeterVerified,true);
  return {current:h[0],previous:h[1],observed};
 };
 const before=await snapshot();
 const boundary=await observeLiveTeamBoundary(boundaryTransport);
 const assets=await observeExactAssetManifest({packageProof:evidence.packageProof,expectedPackageManifestSha256:evidence.candidate.packageManifestSha256,transport:publicTransport});
 assert.equal(assets.exactAssetBytes,true);
 const roles=await runProtectedFounderOnlyReads({plan,transport:publicTransport,secretFor,observeInventory,observeAuthenticatedBrowser:token=>observeFounderBrowser({browser,identity:plan.identity,centerId:plan.centerId,token})});
 assertGreenfieldLiveChecks(roles.checks);assert.equal(roles.productionInventoryVerifiedBeforeAfter,true);assert.equal(roles.browserObservation?.founderEmptyStateBrowserAcceptance,true);
 const after=await snapshot();assert.deepEqual(after,before,'serving postflight drift');
 return {current:after.current,previous:after.previous,core:a.core,evaluator:a.evaluator,actualVersion:a.candidateVersion,recoveryArmed:true,liveAuthorityVerified:true,providerPerimeterVerified:true,productionBusinessWrites:false,publicPreviewEnabled:false,privateResourcesAbsent:true,identityPolicy:GREENFIELD_POLICY,productionInventoryVerifiedBeforeAfter:true,founderEmptyStateBrowserAcceptance:true,checks:{...roles.checks,...boundary,assetsVerified:'PASS',browserAcceptance:'PASS'}};
}
