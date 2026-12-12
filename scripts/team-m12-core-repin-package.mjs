/** PAP-2724. Exact source package producer; local build/dry-run only.
 * The resulting bytes are not a provider admission, rehearsal or release.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
/** Only the exact manual successor CI on an isolated branch may seal its own build.
 * The caller independently binds the completed CI run and uploaded artifact.
 */
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.GITHUB_REPOSITORY,'vmtct/pino-team-os');
assert.equal(process.env.GITHUB_REF,'refs/heads/rt-20261211-tw-01-m12-team-core-repin');
assert.equal(process.env.GITHUB_EVENT_NAME,'workflow_dispatch');
assert.equal(process.env.GITHUB_ACTOR,'vmtct');
assert.equal(process.env.GITHUB_TRIGGERING_ACTOR,'vmtct');
assert.equal(process.env.GITHUB_RUN_ATTEMPT,'1');
assert.match(process.env.GITHUB_SHA??'',/^[0-9a-f]{40}$/);
assert.match(process.env.GITHUB_RUN_ID??'',/^[1-9][0-9]*$/);
const sourceRoot=path.resolve(process.argv[2]??'.');
const tree=execFileSync('git',['-C',sourceRoot,'rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim();
assert.match(tree,/^[0-9a-f]{40}$/);
export const PINS=Object.freeze({source:process.env.GITHUB_SHA,tree,config:'b15cfa36baf8e8505323d31611f7c1ad8a5adb487388eba06454b35d6cfa7b7b',scope:'ho-bo-tos-mvp-v1',ciRun:Number(process.env.GITHUB_RUN_ID)});
const sha=b=>createHash('sha256').update(b).digest('hex');
const sort=(a,b)=>a.path<b.path?-1:a.path>b.path?1:0;
const file=(root,name)=>{const f=path.join(root,...name.split('/')),s=fs.lstatSync(f);assert.ok(s.isFile()&&!s.isSymbolicLink(),'nonregular package entry');const b=fs.readFileSync(f);assert.equal(s.size,b.length);return {path:name,bytes:b.length,sha256:sha(b)}};
export function inventory(root){const files=[];function walk(rel=''){const d=path.join(root,rel),s=fs.lstatSync(d);assert.ok(s.isDirectory()&&!s.isSymbolicLink());for(const x of fs.readdirSync(d,{withFileTypes:true})){assert.ok(x.name!=='.'&&x.name!=='..'&&!/[\\:\x00-\x1f\x7f]/.test(x.name));const name=rel?rel+'/'+x.name:x.name;if(x.isDirectory()&&!x.isSymbolicLink())walk(name);else{assert.ok(x.isFile()&&!x.isSymbolicLink());files.push(file(root,name))}}}walk();return files.sort(sort)}
export function verifyPackage(root,manifest){assert.equal(manifest.kind,'M12_EXACT_SOURCE_PACKAGE');assert.equal(manifest.scope,PINS.scope);assert.equal(manifest.source,PINS.source);assert.equal(manifest.tree,PINS.tree);assert.equal(manifest.configSha256,PINS.config);assert.equal(manifest.hostedCiRun,PINS.ciRun);for(const k of ['providerMutation','hostedAuthorized','releaseAuthorized','productionAcceptance','sendable'])assert.equal(manifest[k],false);const files=inventory(root);assert.deepEqual(files,manifest.files);assert.equal(sha(JSON.stringify(files)),manifest.packageManifestSha256);assert.equal(files.find(x=>x.path==='worker.ho-production.js')?.sha256,manifest.workerSha256);assert.equal(files.find(x=>x.path==='wrangler.candidate.json')?.sha256,PINS.config);assert.equal(files.filter(x=>x.path.startsWith('assets/')).length,manifest.assetsCount);return manifest.packageManifestSha256}
export function seal({bundle,assets,config,provenance,out,buildManifest,origin}){
 assert.equal(sha(config),PINS.config);const cfg=JSON.parse(config);
 assert.equal(cfg.workers_dev,false);assert.equal(cfg.preview_urls,false);assert.ok(!Object.hasOwn(cfg,'routes'));assert.equal(cfg.services.length,13);
 assert.equal(cfg.vars.HO_PRODUCTION_FOUNDER_USER_IDS,'');assert.ok(Object.entries(cfg.vars).filter(([k])=>/^(HO_PRODUCTION_|BO_PRODUCTION_|TEAM_M11_|TOS_PRODUCTION_)/.test(k)&&k!=='HO_PRODUCTION_FOUNDER_USER_IDS').every(([,v])=>v==='disabled'));
 const prov=JSON.parse(provenance);assert.equal(prov.kind,'NEXT_BUILD_MANIFEST_SHA256');assert.equal(prov.schemaVersion,1);assert.equal(prov.digest,sha(buildManifest));assert.deepEqual(fs.readFileSync(path.join(assets,'pap659-build-provenance.json')),provenance);
 assert.ok(['GITHUB_ACTIONS_LOCAL_BUILD','OFFLINE_LOCAL_BUILD'].includes(origin));const a=inventory(assets),w=file(bundle,'worker.ho-production.js');assert.ok(w.bytes>0&&a.length>0);
 const pkg=path.join(out,'package');fs.mkdirSync(pkg);fs.copyFileSync(path.join(bundle,w.path),path.join(pkg,w.path),fs.constants.COPYFILE_EXCL);fs.writeFileSync(path.join(pkg,'wrangler.candidate.json'),config,{flag:'wx'});fs.mkdirSync(path.join(pkg,'assets'));
 for(const f of a){const dest=path.join(pkg,'assets',...f.path.split('/'));fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(assets,...f.path.split('/')),dest,fs.constants.COPYFILE_EXCL)}
 const files=[w,{path:'wrangler.candidate.json',bytes:config.length,sha256:sha(config)},...a.map(f=>({...f,path:'assets/'+f.path}))].sort(sort);
 assert.deepEqual(inventory(assets),a);assert.deepEqual(file(bundle,w.path),w);
 const m={schemaVersion:1,kind:'M12_EXACT_SOURCE_PACKAGE',scope:PINS.scope,source:PINS.source,tree:PINS.tree,hostedCiRun:PINS.ciRun,origin,buildManifestSha256:prov.digest,configSha256:PINS.config,workerSha256:w.sha256,assetsCount:a.length,packageManifestSha256:sha(JSON.stringify(files)),files,providerMutation:false,hostedAuthorized:false,releaseAuthorized:false,productionAcceptance:false,sendable:false};
 verifyPackage(pkg,m);const mb=Buffer.from(JSON.stringify(m,null,2)+'\n');fs.writeFileSync(path.join(out,'manifest.json'),mb,{flag:'wx'});fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify({schemaVersion:1,kind:'M12_PACKAGE_BYTES_ONLY',scope:PINS.scope,source:PINS.source,tree:PINS.tree,origin,status:'PASS',manifestSha256:sha(mb),packageManifestSha256:m.packageManifestSha256,workerSha256:m.workerSha256,configSha256:m.configSha256,assetsCount:m.assetsCount,hostedCiRun:PINS.ciRun,authenticatedRehearsal:'NOT_RUN',providerMutation:false,releaseAuthorized:false,productionAcceptance:false},null,2)+'\n',{flag:'wx'});return m;
}
export async function produce(root,out){root=path.resolve(root);out=path.resolve(out);const rel=path.relative(root,out);assert.ok(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel),'outside candidate required');
 const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();const check=()=>{assert.equal(git('rev-parse','HEAD'),PINS.source);assert.equal(git('rev-parse','HEAD^{tree}'),PINS.tree);assert.equal(git('status','--porcelain'),'')};check();
 const {prepareM11ProductionConfig}=await import(pathToFileURL(path.join(root,'scripts/team-m11-production-config.mjs')).href);
 const c=prepareM11ProductionConfig(JSON.parse(fs.readFileSync(path.join(root,'wrangler.jsonc'),'utf8').replace(/^\s*\/\/.*$/gm,'')));
 assert.equal(c.scope,PINS.scope);assert.equal(c.sendable,false);
 const config=Buffer.from(JSON.stringify(c.config,null,2)+'\n');assert.equal(sha(config),PINS.config);
 const configPath=path.join(root,'.wrangler.pap2724.package.json');fs.mkdirSync(out);let created=false;
 try{fs.writeFileSync(configPath,config,{flag:'wx'});created=true;const env={...process.env,CI:'true',WRANGLER_SEND_METRICS:'false'};for(const k of Object.keys(env))if(/^(CF_|CLOUDFLARE_)/i.test(k))delete env[k];const r=spawnSync(process.execPath,[path.join(root,'node_modules/wrangler/bin/wrangler.js'),'deploy','--dry-run','--no-autoconfig','--config',configPath,'--outdir',path.join(out,'bundle')],{cwd:root,env,stdio:'inherit'});assert.equal(r.status,0,'offline dry-run failed');}
 finally{if(created)fs.unlinkSync(configPath)}
 check();const m=seal({bundle:path.join(out,'bundle'),assets:path.join(root,'.open-next/assets'),config,provenance:fs.readFileSync(path.join(root,'.next/pap659-build-provenance.json')),buildManifest:fs.readFileSync(path.join(root,'.next/build-manifest.json')),out,origin:process.env.GITHUB_ACTIONS==='true'?'GITHUB_ACTIONS_LOCAL_BUILD':'OFFLINE_LOCAL_BUILD'});check();console.log('M12_PACKAGE_BYTES_PASS '+m.packageManifestSha256+' assets='+m.assetsCount);return m;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{await produce(process.argv[2],process.argv[3])}catch(e){console.error('M12_PACKAGE_HOLD '+e.message);process.exitCode=1}}
