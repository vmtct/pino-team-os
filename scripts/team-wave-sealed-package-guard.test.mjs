import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {prepareCandidateConfig} from './team-wave-candidate-preflight.mjs';
import {captureUploadPackage} from './team-wave-upload-package.mjs';
import {assertPrivateArtifactProvenance,prepareVerifiedUploadLayout,assertUploadLayout,assertNoBundleOutput} from './team-wave-sealed-package-guard.mjs';
const sha='a'.repeat(40),hash='b'.repeat(64),branch='dev/pap2606-exact-package-rehearsal-20261208',repo='vmtct/pino-core';
function fixture(){
 const expected={proofHead:sha,run:'11',packageArtifact:{id:'12',sha256:hash},receiptArtifact:{id:'13',sha256:hash}};
 const repository={id:21,full_name:repo,private:true,visibility:'private'};
 const run={id:11,repository:{full_name:repo},head_repository:{full_name:repo},head_sha:sha,head_branch:branch,path:'.github/workflows/pap2606-exact-package-rehearsal.yml',event:'push',run_attempt:1,status:'completed',conclusion:'success',actor:{login:'vmtct'},triggering_actor:{login:'vmtct'}};
 const artifacts=['pap2606-private-rehearsed-upload-package','pap2606-private-exact-bundle-receipts'].map((name,i)=>({id:12+i,name,expired:false,digest:'sha256:'+hash,size_in_bytes:8,workflow_run:{id:11,head_sha:sha,head_branch:branch,repository_id:21,head_repository_id:21}}));
 return {expected,repository,run,artifacts};
}
test('exact private one-shot proof and artifact provenance',()=>assert.equal(assertPrivateArtifactProvenance(fixture()).status,'PRIVATE_ARTIFACT_PROVENANCE_PASS'));
for(const [name,mutate] of [
 ['public repository',x=>x.repository.private=false],['wrong fork',x=>x.run.head_repository.full_name='other/core'],['wrong commit',x=>x.run.head_sha='0'.repeat(40)],['wrong workflow',x=>x.run.path='other.yml'],['wrong actor',x=>x.run.actor.login='other'],['rerun',x=>x.run.run_attempt=2],['failed run',x=>x.run.conclusion='failure'],['expired artifact',x=>x.artifacts[0].expired=true],['wrong digest',x=>x.artifacts[0].digest='sha256:'+'0'.repeat(64)],['wrong artifact run',x=>x.artifacts[1].workflow_run.id=22],['extra artifact',x=>x.artifacts.push(x.artifacts[0])],['wrong artifact name',x=>x.artifacts[1].name='other']
])test('reject '+name,()=>{const x=fixture();mutate(x);assert.throws(()=>assertPrivateArtifactProvenance(x));});
test('isolated module layout, byte preservation and fail closed on extra module',()=>{
 const root=mkdtempSync(join(tmpdir(),'pino-sealed-'));
 try{
  const bundle=join(root,'bundle'),assets=join(root,'assets'),pkg=join(root,'pkg'),layout=join(root,'layout'),out=join(root,'out');
  for(const p of [bundle,assets,out])mkdirSync(p);
  writeFileSync(join(bundle,'worker.ho-production.js'),'export default {};');
  writeFileSync(join(assets,'pap659-build-provenance.json'),'{}');
  writeFileSync(join(assets,'fixture.html'),'<html/>');
  const configBody=prepareCandidateConfig(readFileSync('wrangler.jsonc','utf8')).body;
  const proof=captureUploadPackage({bundleDir:bundle,assetsDir:assets,configBody,packageDir:pkg});
  assert.equal(prepareVerifiedUploadLayout(pkg,layout,proof).status,'EXACT_ISOLATED_LAYOUT_PASS');
  assert.throws(()=>prepareVerifiedUploadLayout(pkg,layout,proof));
  assert.equal(readFileSync(join(layout,'wrangler.jsonc'),'utf8'),configBody);
  assert.equal(readFileSync(join(layout,'.open-next/assets/fixture.html'),'utf8'),'<html/>');
  copyFileSync(join(layout,'script/worker.ho-production.mjs'),join(out,'worker.ho-production.mjs'));writeFileSync(join(out,'README.md'),'generated');
  assert.equal(assertNoBundleOutput(out,proof.workerSha256).status,'NO_BUNDLE_SINGLE_MODULE_PASS');
  assert.throws(()=>assertNoBundleOutput(out,'0'.repeat(64)));
  writeFileSync(join(out,'fixture.html'),'unexpected');assert.throws(()=>assertNoBundleOutput(out,proof.workerSha256),/unexpected module/);
  writeFileSync(join(layout,'.open-next/assets/fixture.html'),'changed');assert.throws(()=>assertUploadLayout(layout,proof),/layout bytes drift/);
 }finally{rmSync(root,{recursive:true,force:true});}
});