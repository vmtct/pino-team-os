
/** PAP-2724 portable native synthetic fixture generator.
 * Execute only on a disposable exact Core checkout with pinned dependencies.
 * No network provider credentials are passed to Vitest/workerd. Seed rows
 * and ephemeral auth material remain in process memory, never in Git or logs.
 */
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {readFileSync,writeFileSync,readdirSync,lstatSync,existsSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {CORE_OPEN_PACKAGE_PINS as pins} from './team-m12-greenfield-core-open-package.mjs';
import {verifyGreenfieldSeedPackage} from './team-m12-greenfield-seed-import.mjs';
const h=b=>createHash('sha256').update(b).digest('hex'),hash=x=>h(JSON.stringify(x));
const fixture=new URL('./fixtures/pap2724-m12-native-seed.test.ts.txt',import.meta.url);
const config=new URL('./fixtures/pap2724-m12-native-seed.config.ts.txt',import.meta.url);
const fixtureHash='64def083552ed22bdf64ba79e669cf920756de14ffed660e9dd0d19908b9f70e';
const allow=['PATH','Path','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','HOME','USERPROFILE','LOCALAPPDATA','LANG','LC_ALL'];
function getText(r,stage){
 assert.ok(!r.error&&r.status===0,'M12_NATIVE_SEED_'+stage+'_FAILED');return Buffer.isBuffer(r.stdout)?r.stdout.toString('utf8'):r.stdout;
}
function exactMarker(text,prefix){
 const lines=text.split(/\r?\n/).filter(l=>l.includes(prefix));assert.equal(lines.length,1,'native seed marker count');
 const x=lines[0].slice(lines[0].indexOf(prefix)+prefix.length);assert.ok(x.startsWith('{')&&x.endsWith('}'),'native seed marker shape');return x;
}
export function generateM12NativeSyntheticSeed({coreCheckout,env=process.env,spawn=spawnSync}){
 assert.equal(typeof spawn,'function');const root=resolve(coreCheckout),st=lstatSync(root);assert.ok(st.isDirectory()&&!st.isSymbolicLink());
 const child=Object.fromEntries(allow.filter(k=>typeof env[k]==='string').map(k=>[k,env[k]]));
 Object.assign(child,{CI:'true',WRANGLER_SEND_METRICS:'false',GIT_TERMINAL_PROMPT:'0',NO_COLOR:'1',FORCE_COLOR:'0'});
 const git=args=>getText(spawn('git',['-C',root,...args],{env:child,encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024}),'SOURCE').trim();
 assert.equal(git(['rev-parse','HEAD']),pins.source);assert.equal(git(['rev-parse','HEAD^{tree}']),pins.tree);assert.equal(git(['status','--porcelain','--untracked-files=normal']),'','Core generator checkout is not clean');
 const lock=readFileSync(join(root,'package-lock.json'));assert.equal(h(lock),pins.lockSha256);
 const migrationDir=join(root,'migrations'),migrations=readdirSync(migrationDir).filter(n=>n.endsWith('.sql')).sort().map(name=>{const f=join(migrationDir,name);assert.ok(lstatSync(f).isFile()&&!lstatSync(f).isSymbolicLink());return {name,bytes:readFileSync(f)}});
 assert.equal(migrations.length,219);assert.equal(hash(migrations.map(x=>({name:x.name,sha256:h(x.bytes)}))),pins.schemaSha256);
 const testBytes=readFileSync(fixture),configBytes=readFileSync(config);assert.equal(h(testBytes),fixtureHash);assert.equal(h(configBytes),'9ae30df5660d80d4e8b7475aca43a25a142a972162397b832635ec3bac12fc1c');
 const cfgText=configBytes.toString('utf8');
 assert.ok(cfgText.includes('remoteBindings:false')&&cfgText.includes('outboundService:"pap2724-seed-deny"')&&cfgText.includes('cacheDir:path.join(import.meta.dirname,".pap2724-native-seed-cache")'),'generator isolation drift');
 for(const n of readdirSync(root))if(n!=='.dev.vars.example')assert.ok(!/^(\.env|\.dev\.vars)(\.|$)/.test(n),'unexpected local environment file');
 const vitest=join(root,'node_modules','vitest','vitest.mjs');assert.ok(existsSync(vitest),'exact Core dependencies not installed');
 const testPath=join(root,'test','pap2724-greenfield-native-seed-export.test.ts'),configPath=join(root,'vitest.pap2724-greenfield-native-seed-export.config.ts'),cachePath=join(root,'.pap2724-native-seed-cache');
 for(const f of [testPath,configPath,cachePath])assert.equal(existsSync(f),false,'private generator path not absent');
 const password='QA-'+randomBytes(24).toString('hex')+'!',pepper=randomBytes(32).toString('hex'),piiKey=randomBytes(32).toString('hex');
 let wroteTest=false,wroteConfig=false,runArmed=false;
 try{
  writeFileSync(testPath,testBytes,{flag:'wx',mode:0o600});wroteTest=true;writeFileSync(configPath,configBytes,{flag:'wx',mode:0o600});wroteConfig=true;
  const e={...child,PAP2724_FIXTURE_PASSWORD:password,PAP2724_FIXTURE_PEPPER:pepper};
  runArmed=true;
  const r=spawn(process.execPath,[vitest,'run','--config',configPath,'--reporter=verbose'],{cwd:root,env:e,encoding:'utf8',maxBuffer:12*1024*1024,timeout:300000});
  delete e.PAP2724_FIXTURE_PASSWORD;delete e.PAP2724_FIXTURE_PEPPER;
  // Do not print subprocess stdout/stderr, even on assertion failure.
  const out=getText(r,'VITEST');const seedBytes=Buffer.from(exactMarker(out,'PAP2724_SEED_BYTES ')),seedReceipt=JSON.parse(exactMarker(out,'PAP2724_GREENFIELD_NATIVE_SEED_RESULT '));
  assert.ok(!seedBytes.includes(Buffer.from(password))&&!seedBytes.includes(Buffer.from(pepper)),'raw ephemeral credential in seed');
  const seed=verifyGreenfieldSeedPackage({seedBytes,seedReceipt,migrations});
  return {seedBytes,seedReceipt,migrations,coreSecrets:{STAFF_PASSWORD_PEPPER:pepper,PINO_BOOTSTRAP_FOUNDER_PASSWORD:password,STAFF_REGISTRATION_PII_KEY:piiKey},secretFor:async role=>{assert.ok(['founder','manager','staff'].includes(role));return password},proof:{kind:'M12_PRIVATE_NATIVE_SYNTHETIC_SEED_GENERATED',source:pins.source,tree:pins.tree,migrations:219,seedSha256:seed.seedSha256,identities:3,centers:2,rows:seed.tables.reduce((n,t)=>n+t.rows.length,0),providerMutation:false,hostedAuthorized:false,releaseAuthorized:false}};
 }finally{
  if(wroteTest)rmSync(testPath,{force:true});if(wroteConfig)rmSync(configPath,{force:true});if(runArmed)rmSync(cachePath,{recursive:true,force:true});
  assert.equal(git(['status','--porcelain','--untracked-files=normal']),'','generator checkout residue');
 }
}
