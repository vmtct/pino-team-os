/** PAP-2724. Move only two explicitly observed CI-generated, untracked
 * entries outside the candidate checkout. Never relax package source integrity. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
export function isolateCiGenerated(root,destination){
 root=fs.realpathSync(root); destination=path.resolve(destination);
 const parent=fs.realpathSync(path.dirname(destination));
 const rel=path.relative(root,parent);assert.ok(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel),'destination must be outside source');
 assert.equal(fs.existsSync(destination),false,'destination already exists');
 const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'});
 const top=fs.realpathSync(git('rev-parse','--show-toplevel').trim());assert.equal(top,root);
 const status=()=>git('status','--porcelain=v1','-z','--untracked-files=normal').split('\0').filter(Boolean);
 const entries=status(),allowed=new Map([['?? bun.lock',['bun.lock','file']],['?? test-results/',['test-results','directory']]]);
 assert.equal(new Set(entries).size,entries.length);
 for(const e of entries)assert.ok(allowed.has(e),'unexpected source changes remain');
 assert.equal(git('ls-files','--','bun.lock','test-results').trim(),'','generated path tracked');
 const selected=entries.map(e=>allowed.get(e));for(const [name,kind] of selected){
  const s=fs.lstatSync(path.join(root,name));assert.ok(!s.isSymbolicLink()&&(kind==='file'?s.isFile():s.isDirectory()),'generated path type mismatch');
 }
 fs.mkdirSync(destination);
 const moved=[];
 for(const [name,kind] of selected){
  const source=path.join(root,name),target=path.join(destination,name);
  const digest=kind==='file'?createHash('sha256').update(fs.readFileSync(source)).digest('hex'):null;
  fs.renameSync(source,target);moved.push({name,kind,sha256:digest});
 }
 assert.deepEqual(status(),[],'source not clean after exact CI hygiene');
 return {status:'M12_CI_GENERATED_ISOLATED',moved};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.GITHUB_REPOSITORY,'vmtct/pino-team-os');assert.equal(process.env.GITHUB_REF,'refs/heads/rt-20261211-tw-01-m12-team-core-repin');assert.equal(process.env.GITHUB_EVENT_NAME,'workflow_dispatch');assert.equal(process.env.GITHUB_ACTOR,'vmtct');assert.equal(process.env.GITHUB_TRIGGERING_ACTOR,'vmtct');assert.equal(process.env.GITHUB_RUN_ATTEMPT,'1');
 console.log(JSON.stringify(isolateCiGenerated(process.argv[2],process.argv[3])));
}
