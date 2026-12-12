import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {PINS,inventory,seal,verifyPackage} from './team-m12-exact-package.mjs';
const root=process.env.M12_PACKAGE_TEST_ROOT;
test('PAP-2724 reopen actual independently built exact source bytes and reject mutations',()=>{
 const r=JSON.parse(fs.readFileSync(path.join(root,'local-package-manifest.json'),'utf8'));
 const m={...r,kind:'M12_EXACT_SOURCE_PACKAGE',hostedCiRun:r.ciRun,origin:'OFFLINE_LOCAL_BUILD',buildManifestSha256:r.localBuildManifestSha256};
 assert.equal(verifyPackage(path.join(root,'sealed-package'),m),r.packageManifestSha256);
 for(const mutate of [x=>x.scope='workforce-read-v1',x=>x.source='0'.repeat(40),x=>x.tree='0'.repeat(40),x=>x.configSha256='0'.repeat(64),x=>x.releaseAuthorized=true,x=>x.productionAcceptance=true,x=>x.sendable=true,x=>x.assetsCount--,x=>x.files.pop(),x=>x.workerSha256='0'.repeat(64)]){
  const a=structuredClone(m);mutate(a);assert.throws(()=>verifyPackage(path.join(root,'sealed-package'),a));
 }
});
test('PAP-2724 actual seal rejects changed config, provenance and asset bytes',()=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'pap2724-package-test-'));
 try{
  const config=fs.readFileSync(path.join(root,'wrangler.candidate.json')),candidate=process.env.M12_CANDIDATE_ROOT;
  const options={bundle:path.join(root,'bundle'),assets:path.join(candidate,'.open-next/assets'),config,provenance:fs.readFileSync(path.join(candidate,'.next/pap659-build-provenance.json')),buildManifest:fs.readFileSync(path.join(candidate,'.next/build-manifest.json')),out:d,origin:'OFFLINE_LOCAL_BUILD'};
  assert.throws(()=>seal({...options,config:Buffer.from('{}')}));assert.throws(()=>seal({...options,buildManifest:Buffer.from('wrong')}));
  const m=seal(options);assert.equal(m.packageManifestSha256,JSON.parse(fs.readFileSync(path.join(root,'local-package-manifest.json'),'utf8')).packageManifestSha256);
  fs.appendFileSync(path.join(d,'package/assets/pap659-build-provenance.json'),'drift');assert.throws(()=>verifyPackage(path.join(d,'package'),m));
 }finally{fs.rmSync(d,{recursive:true,force:true})}
});
