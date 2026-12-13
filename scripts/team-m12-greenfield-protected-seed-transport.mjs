
/** PAP-2724 private D1 seed transport. No entrypoint or live DB selection.
 * The admitted protected runner supplies fresh synthetic seed bytes and the
 * already-owned disposable database receipt. Native provider execution and
 * policy evidence are separate from this local source contract. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync,readFileSync,readdirSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {credentialPolicyDraft} from './team-m12-greenfield-credential-admission.mjs';
import {exactResources} from './team-m12-greenfield-lifecycle-simulation.mjs';
import {verifyGreenfieldSeedPackage,createGreenfieldSeedImporter} from './team-m12-greenfield-seed-import.mjs';
const h=b=>createHash('sha256').update(b).digest('hex'),hash=x=>h(JSON.stringify(x));
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const sha=/^[a-f0-9]{64}$/;
const ident=x=>{assert.match(x,/^[a-z_][a-z0-9_]*$/);return '"'+x+'"';};
const draft=credentialPolicyDraft(),cliVersion='4.151.3';
const freshSql="SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name";
const migrationSql='SELECT name FROM d1_migrations ORDER BY id';
const integritySql=['PRAGMA quick_check','PRAGMA foreign_key_check'];
export function createProtectedGreenfieldSeedTransport({plan,storage,seedBytes,seedReceipt,migrations,env,workRoot,assertFence,record,fetchImpl=fetch,spawn=spawnSync,cli=resolve('node_modules/wrangler/bin/wrangler.js'),wranglerPackage=resolve('node_modules/wrangler/package.json')}){
 exactResources(plan);const planHash=hash(plan),seed=verifyGreenfieldSeedPackage({seedBytes,seedReceipt,migrations});
 assert.equal(env.GITHUB_REPOSITORY,'vmtct/pino-team-os');assert.equal(env.GITHUB_REF,'refs/heads/main');assert.equal(env.GITHUB_EVENT_NAME,'issues');assert.equal(env.GITHUB_RUN_ATTEMPT,'1');assert.equal(env.GITHUB_RUN_ID,plan.runId);
 assert.equal(env.GITHUB_ACTOR,'vmtct');assert.equal(env.GITHUB_TRIGGERING_ACTOR,'vmtct');assert.equal(env.PINO_M12_PROTECTED_ENVIRONMENT,'g5-team-private-rehearsal');assert.match(env.GITHUB_SHA,/^[a-f0-9]{40}$/);
 for(const f of [storage?.readAuthority,storage?.observe,assertFence,record,fetchImpl,spawn])assert.equal(typeof f,'function');
 const readToken=env[draft.lanes.read.secret],writeToken=env[draft.lanes.create.secret],cleanupToken=env[draft.lanes.cleanup.secret];
 assert.ok([readToken,writeToken,cleanupToken].every(t=>typeof t==='string'&&t.length>=24&&t.length<=512&&!/\s/.test(t)));
 assert.equal(new Set([readToken,writeToken,cleanupToken]).size,3);
 assert.equal(JSON.parse(readFileSync(wranglerPackage,'utf8')).version,cliVersion);
 const root=resolve(workRoot),st=lstatSync(root);assert.ok(st.isDirectory()&&!st.isSymbolicLink());
 const allowedReads=new Set([freshSql,migrationSql,...integritySql,...seed.tables.flatMap(t=>['PRAGMA table_info('+ident(t.table)+')','SELECT '+t.columns.map(ident).join(',')+' FROM '+ident(t.table)+' ORDER BY '+t.keys.map(ident).join(',')])]);
 let armed=false,target=null,migrationArmed=false,nextBatch=0;
 const fence=async purpose=>{
  assert.ok(target);
  await storage.readAuthority(purpose);
  await assertFence({purpose:'SEED_TRANSPORT_'+purpose,runId:plan.runId,planHash,key:'d1'});
  const live=await storage.observe('d1');assert.equal(live.kind,'OWNED');assert.equal(live.name,target.name);assert.equal(live.type,'d1');assert.equal(live.providerKey,target.providerKey);assert.equal(live.creationFingerprint,target.creationFingerprint);
 };
 const request=async(lane,body)=>{
  assert.ok(target&&uuid.test(target.providerKey));
  const token=lane==='read'?readToken:writeToken;
  let r;try{r=await fetchImpl('https://api.cloudflare.com/client/v4/accounts/'+draft.accountId+'/d1/database/'+target.providerKey+'/query',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(60000)});}catch{throw Error('M12_D1_TRANSPORT_FAILED');}
  if(!r?.ok)throw Error('M12_D1_HTTP_'+(Number.isInteger(r?.status)?r.status:'UNKNOWN'));
  const reader=r.body?.getReader();assert.ok(reader);const chunks=[];let n=0;
  try{for(;;){const x=await reader.read();if(x.done)break;n+=x.value.length;if(n>4*1024*1024){await reader.cancel();throw Error('M12_D1_RESPONSE_LIMIT');}chunks.push(Buffer.from(x.value));}}finally{reader.releaseLock();}
  let j;try{j=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Error('M12_D1_RESPONSE_INVALID');}
  assert.ok(j?.success===true&&Array.isArray(j.errors)&&j.errors.length===0&&Array.isArray(j.result)&&j.result.every(x=>x.success===true),'D1 result not proven');
  return j.result;
 };
 const queryRead=async({databaseId,sql,params})=>{
  assert.equal(databaseId,target.providerKey);assert.ok(allowedReads.has(sql),'read outside seed contract');assert.deepEqual(params,[]);
  await fence('READ');const r=await request('read',{sql});assert.equal(r.length,1);assert.ok(Array.isArray(r[0].results));assert.ok(r[0].meta?.changed_db!==true,'unexpected read effect');return r[0].results;
 };
 const queryWrite=async({databaseId,batch})=>{
  assert.equal(databaseId,target.providerKey);assert.ok(migrationArmed);assert.ok(nextBatch<seed.batches.length);
  const expected=seed.batches[nextBatch].map(x=>({sql:x.sql,params:x.params}));assert.deepEqual(batch,expected,'batch differs from verified seed');
  await fence('CREATE');await fence('CLEANUP');nextBatch++; // never replay an attempted batch
  return request('create',{batch});
 };
 const applyExactMigrations=async({databaseId,databaseName,migrations:files,manifest})=>{
  assert.equal(migrationArmed,false);assert.equal(databaseId,target.providerKey);assert.equal(databaseName,target.name);
  assert.deepEqual(manifest,seed.manifest);assert.equal(files.length,219);
  const dir=join(root,'migrations-exact'),migrationDir=join(dir,'migrations');mkdirSync(dir);mkdirSync(migrationDir);
  for(const [i,f] of files.entries()){
   assert.equal(f.name,manifest[i].name);assert.equal(h(f.bytes),manifest[i].sha256);
   writeFileSync(join(migrationDir,f.name),f.bytes,{flag:'wx',mode:0o600});
  }
  assert.deepEqual(readdirSync(migrationDir).sort(),manifest.map(x=>x.name));
  for(const m of manifest)assert.equal(h(readFileSync(join(migrationDir,m.name))),m.sha256);
  const cfg={name:'pino-qa-m12-'+plan.runId+'-migration-tool',compatibility_date:'2026-08-13',workers_dev:false,preview_urls:false,d1_databases:[{binding:'DB',database_name:target.name,database_id:target.providerKey,migrations_dir:'migrations'}]};
  const file=join(dir,'wrangler.jsonc');writeFileSync(file,JSON.stringify(cfg,null,2)+'\n',{flag:'wx',mode:0o600});
  await fence('CREATE');await fence('CLEANUP');
  // Explicit remote target is the freshly observed database in the sole
  // config. No preview/live selection or inherited account credential.
  const child={CI:'true',WRANGLER_SEND_METRICS:'false',CLOUDFLARE_API_TOKEN:writeToken,CLOUDFLARE_ACCOUNT_ID:draft.accountId};
  for(const k of ['PATH','Path','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','HOME','USERPROFILE','LOCALAPPDATA','LANG','LC_ALL'])if(typeof env[k]==='string')child[k]=env[k];
  assert.deepEqual(JSON.parse(readFileSync(file,'utf8')),cfg);
  migrationArmed=true;
  const r=spawn(process.execPath,[cli,'d1','migrations','apply','DB','--remote','--config',file],{cwd:dir,env:child,encoding:null,maxBuffer:8*1024*1024,timeout:900000});
  assert.ok(!r.error&&r.status===0,'M12_EXACT_MIGRATION_EXECUTION_UNRESOLVED');
  const rows=await queryRead({databaseId,sql:migrationSql,params:[]});
  assert.deepEqual(rows.map(x=>x.name),manifest.map(x=>x.name));
  const quick=await queryRead({databaseId,sql:integritySql[0],params:[]});
  assert.ok(quick.length===1&&Object.values(quick[0]).length===1&&Object.values(quick[0])[0]==='ok','D1 integrity not proven');
  assert.deepEqual(await queryRead({databaseId,sql:integritySql[1],params:[]}),[],'D1 foreign key violations');
  return {databaseId,appliedNames:rows.map(x=>x.name),schemaSha256:seed.migrationDigest,exactReadback:true};
 };
 return async({database,runId,planHash:expectedPlanHash})=>{
  assert.equal(armed,false,'one protected seed attempt only');
  assert.equal(runId,plan.runId);assert.equal(expectedPlanHash,planHash);
  assert.equal(database.kind,'OWNED');assert.equal(database.type,'d1');assert.equal(database.name,plan.resourceNames.d1);assert.match(database.providerKey,uuid);assert.match(database.creationFingerprint,sha);
  target=structuredClone(database);armed=true;
  const importer=createGreenfieldSeedImporter({plan,storage,seedBytes,seedReceipt,migrations,applyExactMigrations,queryRead,queryWrite,assertFence,record});
  return importer({database,runId,planHash:expectedPlanHash});
 };
}
