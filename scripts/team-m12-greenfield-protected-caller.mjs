
/** PAP-2724 M12: bounded native remote service-binding client.
 * Reuses the pilot's Wrangler private transport, not its acceptance.
 * No public ingress, live identity, arbitrary URL or deployment command.
 * Native disposal and independent durable-resource absence are distinct.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync,readFileSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {exactResources} from './team-m12-greenfield-lifecycle-simulation.mjs';
import {credentialPolicyDraft} from './team-m12-greenfield-credential-admission.mjs';
import {prepareM12NativeSmoke,runM12NativeSmoke,observeM12NativeAssets} from './team-m12-greenfield-native-smoke.mjs';
import {CORE_OPEN_PACKAGE_PINS as corePins} from './team-m12-greenfield-core-open-package.mjs';
const h=x=>createHash('sha256').update(x).digest('hex'),hash=x=>h(JSON.stringify(x));
const sha=/^[a-f0-9]{64}$/,uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const syntheticId=/^[a-f0-9]{8}-[a-f0-9]{4}-7[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const gate='https://bo.pinohouse.art/__pino_m12_greenfield_native_smoke/',draft=credentialPolicyDraft();
const roles=['founder','manager','staff'];
function assertEnv(env,plan){
 assert.equal(env.GITHUB_REPOSITORY,'vmtct/pino-team-os');assert.equal(env.GITHUB_REF,'refs/heads/main');assert.equal(env.GITHUB_EVENT_NAME,'issues');
 assert.equal(env.GITHUB_RUN_ATTEMPT,'1');assert.equal(env.GITHUB_RUN_ID,plan.runId);assert.equal(env.GITHUB_ACTOR,'vmtct');assert.equal(env.GITHUB_TRIGGERING_ACTOR,'vmtct');
 assert.equal(env.PINO_M12_PROTECTED_ENVIRONMENT,'g5-team-private-rehearsal');assert.match(env.GITHUB_SHA,/^[a-f0-9]{40}$/);
}
function assertSeed({plan,seed,database,inputBytes}){
 exactResources(plan);assert.equal(seed.kind,'M12_EXACT_SYNTHETIC_SEED_READBACK');assert.equal(seed.databaseId,database.providerKey);assert.equal(seed.syntheticOnly,true);assert.equal(seed.migrations,219);assert.equal(seed.identities,3);assert.equal(seed.centers,2);assert.equal(seed.exactReadback,true);assert.equal(seed.liveData,false);assert.match(seed.seedSha256,sha);
 assert.equal(database.name,plan.resourceNames.d1);assert.equal(database.kind,'OWNED');assert.equal(database.type,'d1');assert.match(database.providerKey,uuid);assert.match(database.creationFingerprint,sha);
 const c=seed.cohort;assert.ok(c);assert.deepEqual(Object.keys(c.assignments).sort(),['manager','staff']);assert.match(c.assignments.manager,syntheticId);assert.match(c.assignments.staff,syntheticId);assert.notEqual(c.assignments.manager,c.assignments.staff);
 const smoke=prepareM12NativeSmoke({inputBytes,identities:c.identities,centerId:c.centerId,foreignCenterId:c.foreignCenterId});
 const ids=Object.values(c.identities).flatMap(x=>[x.userId,...(x.staffMemberId?[x.staffMemberId]:[])]).concat([c.centerId,c.foreignCenterId,...Object.values(c.assignments)]);assert.equal(new Set(ids).size,ids.length);
 return smoke;
}
export function prepareM12PrivateCallerClient({plan,seed,database,inputBytes}){
 const smoke=assertSeed({plan,seed,database,inputBytes});
 const config={account_id:draft.accountId,name:plan.resourceNames.caller+'-client',main:'client.mjs',compatibility_date:'2026-08-13',workers_dev:false,preview_urls:false,keep_vars:false,services:[{binding:'CALLER',service:plan.resourceNames.caller,remote:true}]};
 assert.equal(config.services.length,1);assert.equal(config.services[0].service,'pino-qa-m12-'+plan.runId+'-caller');
 return {config,configSha256:hash(config),smoke,clientSource:'export default {fetch(){return new Response(null,{status:404})}};\n',sendable:false,hostedAuthorized:false,releaseAuthorized:false};
}
/** QA stimulus only: bounded assignment-state removal on the owned disposable
 * D1. It does not qualify the production role-mutation API or its audit path.
 * Two exact synthetic assignments only; no retry after an armed write.
 */
export function createM12FixtureRevoker({plan,seed,database,inputBytes,storage,env,assertFence,record,fetchImpl=fetch,now=()=>new Date().toISOString()}){
 assertSeed({plan,seed,database,inputBytes});assertEnv(env,plan);
 for(const f of [storage?.observe,storage?.readAuthority,assertFence,record,fetchImpl,now])assert.equal(typeof f,'function');
 const tokens={read:env[draft.lanes.read.secret],create:env[draft.lanes.create.secret],cleanup:env[draft.lanes.cleanup.secret]};
 assert.ok(Object.values(tokens).every(t=>typeof t==='string'&&t.length>=24&&t.length<=512&&!/\s/.test(t)));assert.equal(new Set(Object.values(tokens)).size,3);
 const planHash=hash(plan),c=seed.cohort,armed=new Set();
 const fence=async purpose=>{
  await storage.readAuthority(purpose);await assertFence({purpose:'FIXTURE_REVOCATION_'+purpose,runId:plan.runId,planHash,key:'d1'});
  const current=await storage.observe('d1');assert.equal(current.kind,'OWNED');assert.equal(current.name,database.name);assert.equal(current.providerKey,database.providerKey);assert.equal(current.creationFingerprint,database.creationFingerprint);
 };
 const readSql="SELECT a.id,a.user_id,a.scope_type,a.scope_id,a.status,a.removed_at,a.removed_by_user_id,r.role_key FROM access_role_assignments a JOIN access_roles r ON r.id=a.role_id WHERE a.id=?";
 const writeSql="UPDATE access_role_assignments SET status='removed', removed_at=?, removed_by_user_id=? WHERE id=? AND user_id=? AND scope_type='CENTER' AND scope_id=? AND status='active' AND removed_at IS NULL AND removed_by_user_id IS NULL AND role_id=(SELECT id FROM access_roles WHERE role_key=?)";
 const query=async(lane,sql,params)=>{
  assert.ok(lane==='read'?sql===readSql:lane==='create'&&sql===writeSql);
  let r;try{r=await fetchImpl('https://api.cloudflare.com/client/v4/accounts/'+draft.accountId+'/d1/database/'+database.providerKey+'/query',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+tokens[lane],'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({sql,params}),signal:AbortSignal.timeout(30000)});}catch{throw Error('M12_FIXTURE_REVOCATION_TRANSPORT_FAILED')}
  if(!r?.ok)throw Error('M12_FIXTURE_REVOCATION_HTTP_'+(Number.isInteger(r?.status)?r.status:'UNKNOWN'));
  const b=await r.json();assert.ok(b?.success===true&&Array.isArray(b.errors)&&b.errors.length===0&&Array.isArray(b.result)&&b.result.length===1&&b.result[0].success===true);return b.result[0];
 };
 return async role=>{
  assert.ok(['manager','staff'].includes(role));assert.ok(!armed.has(role),'fixture revocation already attempted');
  const identity={id:c.assignments[role],user_id:c.identities[role].userId,scope_type:'CENTER',scope_id:c.centerId,role_key:'qa-pap2724-'+role};
  assert.notEqual(identity.user_id,c.identities.founder.userId);
  const read=async()=>{await fence('READ');const q=await query('read',readSql,[identity.id]);assert.ok(q.meta?.changed_db!==true&&q.results?.length===1);return q.results[0]};
  assert.deepEqual(await read(),{...identity,status:'active',removed_at:null,removed_by_user_id:null});
  const at=now();assert.ok(typeof at==='string'&&Number.isFinite(Date.parse(at)));
  await fence('CREATE');await fence('CLEANUP');
  const event={kind:'M12_FIXTURE_ASSIGNMENT_STIMULUS',runId:plan.runId,planHash,role,assignmentId:identity.id,fixtureOnly:true,nativeRoleCommandAcceptance:false,releaseAuthorized:false};
  await record({...event,stage:'ARMED'});armed.add(role);
  const w=await query('create',writeSql,[at,c.identities.founder.userId,identity.id,identity.user_id,identity.scope_id,identity.role_key]);
  assert.equal(w.meta?.changes,1);
  assert.deepEqual(await read(),{...identity,status:'removed',removed_at:at,removed_by_user_id:c.identities.founder.userId});
  const receipt={...event,stage:'OBSERVED',exactReadback:true};await record(receipt);return receipt;
 };
}
export async function runProtectedGreenfieldCaller({plan,seed,database,inputBytes,worker,storage,env,workRoot,assertFence,record,secretFor,revokeFixtureRole,platformProxy}){
 assertEnv(env,plan);
 for(const f of [worker?.revalidateQualified,worker?.observePrivateClientPerimeter,storage?.observe,storage?.readAuthority,assertFence,record,secretFor,revokeFixtureRole])assert.equal(typeof f,'function');
 const spec=prepareM12PrivateCallerClient({plan,seed,database,inputBytes}),smoke=spec.smoke,c=seed.cohort,planHash=hash(plan),input=JSON.parse(inputBytes);
 const root=resolve(workRoot),st=lstatSync(root);assert.ok(st.isDirectory()&&!st.isSymbolicLink());
 const dir=join(root,'private-client');mkdirSync(dir);const configPath=join(dir,'wrangler.jsonc');
 writeFileSync(configPath,JSON.stringify(spec.config,null,2)+'\n',{flag:'wx',mode:0o600});writeFileSync(join(dir,'client.mjs'),spec.clientSource,{flag:'wx',mode:0o600});
 assert.deepEqual(JSON.parse(readFileSync(configPath,'utf8')),spec.config);
 const check=async purpose=>{
  await storage.readAuthority(purpose==='CALLER_PROXY_OPEN'?'CREATE':'READ');
  await assertFence({purpose,runId:plan.runId,planHash});
  const current=await storage.observe('d1');assert.equal(current.kind,'OWNED');assert.equal(current.providerKey,database.providerKey);assert.equal(current.creationFingerprint,database.creationFingerprint);
  const w=await worker.revalidateQualified();assert.equal(w.kind,'M12_QUALIFIED_PRIVATE_WORKERS_READBACK');assert.equal(w.runId,plan.runId);assert.equal(w.planHash,planHash);assert.equal(w.releaseAuthorized,false);assert.match(w.perimeterSha256,sha);
  assert.deepEqual(Object.keys(w.workers).sort(),['caller','core','team']);
  for(const k of ['core','team','caller']){assert.equal(w.workers[k].name,plan.resourceNames[k]);assert.match(w.workers[k].version,uuid);assert.match(w.workers[k].bindingDigest,sha);}
  assert.equal(w.workers.core.moduleSha256,corePins.bundleSha256);assert.equal(w.workers.team.moduleSha256,input.candidate.worker);assert.equal(w.workers.caller.moduleSha256,smoke.sourceSha256);return w;
 };
 const before=await check('CALLER_PROXY_OPEN');await storage.readAuthority('CLEANUP');
 const journal=(stage,extra={})=>record({kind:'M12_PRIVATE_CALLER_SESSION',runId:plan.runId,planHash,configSha256:spec.configSha256,stage,...extra,releaseAuthorized:false});
 // Native Wrangler proxy uses the pre-admitted writer in this dedicated
 // runner only. No ambient credential fallback, no alternate transport.
 let open=platformProxy;
 if(open===undefined){assert.equal(process.env.CLOUDFLARE_API_TOKEN,env[draft.lanes.create.secret]);assert.equal(process.env.CLOUDFLARE_ACCOUNT_ID,draft.accountId);open=(await import('wrangler')).getPlatformProxy;}
 assert.equal(typeof open,'function');
 let proxy,smokeResult,assetsResult,error=null,disposed=false,closed=false;
 const used=new Map();let calls=0;
 const privateFetch=async req=>{
  assert.ok(req instanceof Request&&req.url.startsWith(gate)&&!req.headers.has('authorization'));
  const key=req.url.slice(gate.length);assert.ok(Object.hasOwn(smoke.policy,key));
  const q=smoke.policy[key];assert.equal(req.method,q.method);
  const limit=key.startsWith('status-')||['context-manager','context-staff'].includes(key)?2:1;
  const n=(used.get(key)??0)+1;assert.ok(n<=limit&&calls<335,'private request budget exhausted');used.set(key,n);calls++;
  return proxy.env.CALLER.fetch(req);
 };
 try{
  await journal('OPEN_ARMED');proxy=await open({configPath,persist:false,remoteBindings:true,envFiles:[]});
  assert.equal(typeof proxy?.env?.CALLER?.fetch,'function');assert.equal(typeof proxy.dispose,'function');await journal('OPEN_OBSERVED');
  const revoked=new Set();
  smokeResult=await runM12NativeSmoke({inputBytes,identities:c.identities,centerId:c.centerId,foreignCenterId:c.foreignCenterId,privateFetch,secretFor:async role=>{assert.ok(roles.includes(role));const value=await secretFor(role);assert.match(value,/^QA-[a-f0-9]{48}!$/);return value},revokeFixtureRole:async role=>{assert.ok(!revoked.has(role));revoked.add(role);const r=await revokeFixtureRole(role);assert.equal(r.kind,'M12_FIXTURE_ASSIGNMENT_STIMULUS');assert.equal(r.role,role);assert.equal(r.runId,plan.runId);assert.equal(r.planHash,planHash);assert.equal(r.assignmentId,c.assignments[role]);assert.equal(r.exactReadback,true);assert.equal(r.fixtureOnly,true);assert.equal(r.nativeRoleCommandAcceptance,false);}});
  assert.equal(smokeResult.checks.length,35);assert.equal(revoked.size,2);
  assetsResult=await observeM12NativeAssets({inputBytes,identities:c.identities,centerId:c.centerId,foreignCenterId:c.foreignCenterId,privateFetch});
  assert.equal(assetsResult.checkedAssets,297);assert.equal(assetsResult.exactAssetBytes,true);assert.equal(calls,335);
 }catch{error='M12_PRIVATE_NATIVE_CHECK_FAILED';}
 finally{
  if(proxy){try{await proxy.dispose();disposed=true;await journal('DISPOSED');}catch{error='M12_PRIVATE_PROXY_DISPOSE_FAILED';}}
  // Pinned Wrangler dispose tears down its remote proxy and Miniflare.
  // The durable namespace readback is independently native. No claim that
  // an undocumented provider API enumerates all transient dev sessions.
  try{const proof=await worker.observePrivateClientPerimeter();assert.equal(proof.kind,'M12_PRIVATE_CLIENT_PERIMETER_READBACK');assert.equal(proof.runId,plan.runId);assert.equal(proof.planHash,planHash);assert.equal(proof.clientName,spec.config.name);assert.equal(proof.unexpectedDurableWorkers,0);assert.equal(proof.unexpectedPublicIngress,false);assert.equal(proof.transientProviderSessionEnumeration,'NOT_PROVEN');closed=true;}catch{error='M12_PRIVATE_PROXY_DURABLE_PERIMETER_UNPROVEN';}
 }
 if(!error){try{assert.deepEqual(await check('CALLER_PROXY_TERMINAL'),before);}catch{error='M12_PRIVATE_WORKER_OR_PERIMETER_DRIFT';}}
 await journal('TERMINAL',{outcome:error?'HOLD':'NATIVE_OBSERVATIONS_COMPLETE',disposed,closed,calls});
 if(error||!disposed||!closed)throw Error(error??'M12_PRIVATE_PROXY_UNRESOLVED');
 return {kind:'M12_PRIVATE_NATIVE_AND_ASSET_CHECKS',nativeRoles:3,nativeChecks:35,assets:297,calls,syntheticOnly:true,productionMutation:false,eligibleActionSafety:'NOT_RUN',domainParity:'DEFERRED_NOT_PASS',smoke:smokeResult,assetObservation:assetsResult,proxyDisposed:disposed,clientDurablePerimeterVerified:closed,transientProviderSessionEnumeration:'NOT_PROVEN',providerQualification:false,productionAcceptance:false,releaseAuthorized:false};
}
