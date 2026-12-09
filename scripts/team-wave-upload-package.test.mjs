import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {prepareCandidateConfig} from './team-wave-candidate-preflight.mjs';
import {captureUploadPackage,verifyUploadPackage} from './team-wave-upload-package.mjs';
function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'team-wave-package-'));
 try{
  const bundleDir=join(dir,'bundle'),assetsDir=join(dir,'assets'),packageDir=join(dir,'package');
  mkdirSync(bundleDir);mkdirSync(assetsDir);mkdirSync(join(assetsDir,'_next'));
  writeFileSync(join(bundleDir,'worker.ho-production.js'),'export default {}');
  writeFileSync(join(assetsDir,'pap659-build-provenance.json'),'{}');
  writeFileSync(join(assetsDir,'_next','app.js'),'static JS');
  const configBody=prepareCandidateConfig(readFileSync('wrangler.jsonc','utf8')).body;
  fn({bundleDir,assetsDir,packageDir,configBody});
 }finally{rmSync(dir,{recursive:true,force:true});}
}
test('captures Worker, exact config and every static asset and verifies actual bytes',()=>fixture(f=>{
 const p=captureUploadPackage(f);
 assert.equal(p.assetsCount,2);
 assert.equal(p.files.length,4);
 assert.equal(verifyUploadPackage(f.packageDir,p),p.packageManifestSha256);
 assert.equal(readFileSync(join(f.packageDir,'assets','_next','app.js'),'utf8'),'static JS');
}));
for(const [name,fn] of [
 ['worker tamper',f=>writeFileSync(join(f.packageDir,'worker.ho-production.js'),'altered')],
 ['asset tamper',f=>writeFileSync(join(f.packageDir,'assets','_next','app.js'),'altered')],
 ['asset deletion',f=>rmSync(join(f.packageDir,'assets','_next','app.js'))],
 ['unexpected asset',f=>writeFileSync(join(f.packageDir,'assets','extra'),'extra')],
 ['config tamper',f=>writeFileSync(join(f.packageDir,'wrangler.candidate.json'),'{}')]
])test('denies '+name,()=>fixture(f=>{const p=captureUploadPackage(f);fn(f);assert.throws(()=>verifyUploadPackage(f.packageDir,p));}));
test('denies invalid config',()=>fixture(f=>assert.throws(()=>captureUploadPackage({...f,configBody:'{}'}),/UPLOAD_PACKAGE_CONFIG_DRIFT/)));
test('denies absent packaged provenance',()=>fixture(f=>{rmSync(join(f.assetsDir,'pap659-build-provenance.json'));assert.throws(()=>captureUploadPackage(f),/MISSING_ASSET_PROVENANCE/);}));
test('denies package directory overlapping input',()=>fixture(f=>assert.throws(()=>captureUploadPackage({...f,packageDir:join(f.assetsDir,'out')}),/OVERLAPPING_PACKAGE_DIRECTORY/)));
test('denies existing output directory',()=>fixture(f=>{mkdirSync(f.packageDir);assert.throws(()=>captureUploadPackage(f));}));
