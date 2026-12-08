// PAP-2606 local integration probe, no live credentials or remote bindings.
// Transport-only proof: real source handlers + real Core RPC, not a bundled
// Next.js candidate, not provider authority, not a production QA receipt.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve,relative,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import esbuild from 'esbuild';
import mf from 'miniflare';
import {CONFIG_SHA,prepareCandidateConfig} from './team-wave-candidate-preflight.mjs';
const root=process.cwd(),core=resolve(process.argv[2]),out=resolve(process.argv[3]);
const coreSha='63eaab0c0c613908047c197d00ff9e6414d5ce5b',coreTree='ad34efc0cb1f1edd79b4416fabfffb9bbd65814a';
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
for(const k of Object.keys(process.env))if(/^(CF_|CLOUDFLARE_|GH_TOKEN$|GITHUB_TOKEN$|PINO_.*(SECRET|TOKEN|KEY|PASSWORD|PEPPER)$|STAFF_PASSWORD_PEPPER$)/i.test(k))delete process.env[k];
assert.equal(git(core,'rev-parse','HEAD'),coreSha);assert.equal(git(core,'rev-parse','HEAD^{tree}'),coreTree);assert.equal(git(core,'status','--porcelain'),'');
assert.equal(git(root,'status','--porcelain'),'');
for(const dir of [root,core]){const rel=relative(dir,out);assert.ok(rel.startsWith('..')||isAbsolute(rel),'evidence outside source');}
mkdirSync(out,{recursive:false});
const source=git(root,'rev-parse','HEAD'),tree=git(root,'rev-parse','HEAD^{tree}');
prepareCandidateConfig(readFileSync(join(root,'wrangler.jsonc'),'utf8'));
const fixture=readFileSync(join(root,'scripts/team-wave-core-fixture.txt'),'utf8');
const team="import {handleBoContextRequest} from './lib/bo-context-handler';\nimport {handleBoWorkforcePlanningRequest} from './lib/bo-workforce-planning-handler';\nimport {decideHostBoundary} from './lib/host-boundary';\nimport {handleHoProductionWorkerRequest} from './lib/ho-production-worker-routing';\nexport default {fetch(request,env){\n const url=new URL(request.url),path=url.pathname;\n const application=()=>{if(decideHostBoundary(url.hostname,path,request.method).action!=='next')return new Response(null,{status:404});\n if(path==='/api/bo/context')return handleBoContextRequest(request,env);\n if(path.startsWith('/api/bo/workforce/planning/'))return handleBoWorkforcePlanningRequest(request,env,path.slice('/api/bo/'.length));\n return new Response(null,{status:404});};\n return handleHoProductionWorkerRequest(request,env,application,application);\n}};";
const build=async(contents,resolveDir,label)=>{
 const result=await esbuild.build({stdin:{contents,resolveDir,sourcefile:label+'.ts',loader:'ts'},bundle:true,write:false,format:'esm',platform:'node',target:'es2022',external:['cloudflare:*','workerd:*'],logLevel:'error'});
 return result.outputFiles[0].text;
};
const [coreCode,teamCode]=await Promise.all([build(fixture,core,'core-fixture'),build(team,root,'team-transport')]);
const poolDir=join(core,'node_modules/@cloudflare/vitest-pool-workers');
const poolEntry=JSON.parse(readFileSync(join(poolDir,'package.json'),'utf8')).exports['.'].import;
assert.equal(poolEntry,'./dist/pool/index.mjs','locked ESM export drift');
const {readD1Migrations}=await import(pathToFileURL(join(poolDir,poolEntry)).href);
const migrations=await readD1Migrations(join(core,'migrations'));
const {Miniflare,convertV4MiniflareOptions}=mf,nonce=randomUUID();
const opts={modules:true,compatibilityFlags:['nodejs_compat'],outboundService:'deny-network'};
const runtime=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,workers:[
 {...opts,name:'core-fixture',script:coreCode,compatibilityDate:'2026-08-13',d1Databases:{DB:'team-wave-disposable-local'},r2Buckets:['MEMBER_MEDIA','STAFF_DOCUMENTS','MEDIA'],bindings:{APP_ENV:'production',MEMBER_MEDIA_BUCKET_IDENTITY:'pino-member-media-cutover-pap1017',PINO_GREENFIELD_INGRESS_MODE:'OPEN',REHEARSAL_ONLY:'local-synthetic',RUN_NONCE:nonce,STAFF_PASSWORD_PEPPER:randomUUID()+randomUUID()}},
 {...opts,name:'team-fixture',script:teamCode,compatibilityDate:'2026-08-11',bindings:{APP_ENV:'production',BO_PRODUCTION_NATIVE_READS:'workforce-read-v1',HO_PRODUCTION_ADMISSION:'disabled',HO_PRODUCTION_FOUNDER_USER_IDS:''},serviceBindings:{PINO_BO_CORE:{name:'core-fixture',entrypoint:'BoAccessControlPlane'},PINO_WORKFORCE_CORE:{name:'core-fixture',entrypoint:'WorkforceControlPlane'}}},
 {...opts,name:'deny-network',outboundService:undefined,script:'export default {fetch(){return new Response(null,{status:502})}}'}
]}));
const checks={};
try{
 const db=await runtime.getD1Database('DB','core-fixture');
 for(const m of migrations){if(m.queries.length)await db.batch(m.queries.map(q=>db.prepare(q)));}
 console.log('LOCAL_D1_MIGRATIONS_PASS '+migrations.length);
 const cw=await runtime.getWorker('core-fixture'),tw=await runtime.getWorker('team-fixture');
 const seed=await cw.fetch('http://127.0.0.1/seed',{method:'POST',headers:{'x-rehearsal-nonce':nonce}});
 assert.equal(seed.status,200,'fixture provisioning');const f=await seed.json();
 assert.ok(f.founder&&f.manager&&f.staff&&f.center&&f.foreign&&f.week);
 const call=async(path,token,host='bo.pinohouse.art',init={})=>tw.fetch('https://'+host+path,{...init,redirect:'manual',headers:{...(token?{cookie:'pino_staff_password_session='+token}:{}),...(init.headers??{})}});
 const context='/api/bo/context',base='/api/bo/workforce/planning/',weekly=base+'weekly?centerId='+f.center+'&termWeekId='+f.week;
 async function status(label,resp,expected){assert.equal(resp.status,expected,label);checks[label]='PASS';console.log(label+' PASS');}
 await status('founderContext',await call(context,f.founder),200);
 await status('managerSelectedCenter',await call(context+'?centerId='+f.center,f.manager),200);
 await status('managerForeignCenterDenied',await call(context+'?centerId='+f.foreign,f.manager),403);
 await status('anonymousDenied',await call(weekly),401);
 await status('staffContextDenied',await call(context,f.staff),403);
 await status('staffWeeklyDenied',await call(weekly,f.staff),403);
 await status('founderWeekly',await call(weekly,f.founder),200);
 await status('managerWeekly',await call(weekly,f.manager),200);
 await status('managerForeignWeeklyDenied',await call(base+'weekly?centerId='+f.foreign+'&termWeekId='+f.week,f.manager),403);
 const b=await call(base+'bootstrap',f.manager);assert.equal(b.status,200);const body=await b.json();assert.deepEqual(body.data.centers.map(c=>c.id),[f.center]);checks.managerBootstrapScoped='PASS';
 await status('managerGlobalWeeks',await call(base+'global-weeks?centerId='+f.center,f.manager),200);
 await status('managerForeignGlobalWeeksDenied',await call(base+'global-weeks?centerId='+f.foreign,f.manager),403);
 await status('hoDenied',await call(context,f.founder,'ho.pinohouse.art'),404);
 await status('tosCrossHostDenied',await call(weekly,f.manager,'tos.pinohouse.art'),404);
 await status('managerWriteDenied',await call(base+'assignment',f.manager,'bo.pinohouse.art',{method:'POST',headers:{'content-type':'application/json','idempotency-key':randomUUID()},body:JSON.stringify({centerId:f.center,termWeekId:f.week,staffMemberId:f.staffId,shiftTemplateId:f.template,workDate:'2037-10-06'})}),403);
 assert.equal(await db.prepare('SELECT COUNT(*) n FROM workforce_shift_assignments').first('n'),0,'unauthorized write changed fixture');checks.noAssignmentWrite='PASS';
 assert.equal(git(core,'status','--porcelain'),'');assert.equal(git(root,'status','--porcelain'),'');
 const receipt={kind:'TEAM_WAVE_LOCAL_SOURCE_TRANSPORT_PROBE',status:'SOURCE_TRANSPORT_PASS',source,tree,coreSource:coreSha,coreTree,configSha256:CONFIG_SHA,checks,syntheticD1:true,actualCandidateBundle:false,providerMutation:false,releaseAuthorized:false};
 writeFileSync(join(out,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify(receipt));
}finally{await runtime.dispose();}
