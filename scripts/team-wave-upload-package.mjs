// PAP-2606: capture actual immutable runner-local upload bytes, including static
// assets. This is not provider authority and never calls a network or upload API.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,readdirSync,readFileSync,mkdirSync,writeFileSync,copyFileSync} from 'node:fs';
import {join,resolve,relative,isAbsolute,dirname,sep} from 'node:path';
import {CONFIG_SHA} from './team-wave-candidate-preflight.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const worker='worker.ho-production.js';
const order=(a,b)=>a.path<b.path?-1:a.path>b.path?1:0;
function safeSegment(name){
 assert.ok(name.length>0&&name!=='.'&&name!=='..'&&!/[\\:\x00-\x1f\x7f]/.test(name),'UNSAFE_PACKAGE_PATH');
}
function entry(root,path){
 const abs=join(root,...path.split('/'));
 const s=lstatSync(abs);
 assert.ok(s.isFile()&&!s.isSymbolicLink(),'NOT_REGULAR_PACKAGE_FILE: '+path);
 const bytes=readFileSync(abs);
 assert.equal(bytes.length,s.size,'PACKAGE_FILE_SIZE_DRIFT: '+path);
 return {path,bytes:bytes.length,sha256:hash(bytes)};
}
function inventory(root){
 assert.ok(lstatSync(root).isDirectory()&&!lstatSync(root).isSymbolicLink(),'INVALID_PACKAGE_DIRECTORY');
 const files=[];
 function walk(p,prefix){
  for(const e of readdirSync(p,{withFileTypes:true})){
   safeSegment(e.name);
   const name=prefix+e.name;
   if(e.isDirectory()&&!e.isSymbolicLink())walk(join(p,e.name),name+'/');
   else {assert.ok(e.isFile()&&!e.isSymbolicLink(),'UNSAFE_PACKAGE_ENTRY: '+name); files.push(entry(root,name));}
  }
 }
 walk(root,'');
 return files.sort(order);
}
function configAssert(text){
 assert.equal(hash(text),CONFIG_SHA,'UPLOAD_PACKAGE_CONFIG_DRIFT');
}
function outside(a,b){
 const p=relative(resolve(a),resolve(b));
 return p!==''&&(isAbsolute(p)||p==='..'||p.startsWith('..'+sep));
}
export function captureUploadPackage({bundleDir,assetsDir,configBody,packageDir}){
 configAssert(configBody);
 for(const root of [bundleDir,assetsDir])assert.ok(outside(root,packageDir)&&outside(packageDir,root),'OVERLAPPING_PACKAGE_DIRECTORY');
 const w=entry(bundleDir,worker); assert.ok(w.bytes>0,'MISSING_WORKER_BYTES');
 const assets=inventory(assetsDir);
 assert.ok(assets.length>0,'MISSING_STATIC_ASSETS');
 assert.ok(assets.some(f=>f.path==='pap659-build-provenance.json'&&f.bytes>0),'MISSING_ASSET_PROVENANCE');
 mkdirSync(packageDir);
 copyFileSync(join(bundleDir,worker),join(packageDir,worker));
 writeFileSync(join(packageDir,'wrangler.candidate.json'),configBody,{flag:'wx'});
 mkdirSync(join(packageDir,'assets'));
 for(const f of assets){
  const dst=join(packageDir,'assets',...f.path.split('/'));
  mkdirSync(dirname(dst),{recursive:true});
  copyFileSync(join(assetsDir,...f.path.split('/')),dst);
 }
 const files=[w,{path:'wrangler.candidate.json',bytes:Buffer.byteLength(configBody),sha256:CONFIG_SHA},...assets.map(f=>({...f,path:'assets/'+f.path}))].sort(order);
 assert.deepEqual(inventory(packageDir),files,'PACKAGE_COPY_DRIFT');
 assert.deepEqual(inventory(assetsDir),assets,'SOURCE_ASSET_DRIFT');
 assert.deepEqual(entry(bundleDir,worker),w,'SOURCE_WORKER_DRIFT');
 return {schemaVersion:1,kind:'TEAM_WAVE_RUNNER_LOCAL_UPLOAD_PACKAGE',workerSha256:w.sha256,configSha256:CONFIG_SHA,assetsCount:assets.length,packageManifestSha256:hash(JSON.stringify(files)),files};
}
export function verifyUploadPackage(packageDir,proof){
 assert.equal(proof?.schemaVersion,1);
 assert.equal(proof.kind,'TEAM_WAVE_RUNNER_LOCAL_UPLOAD_PACKAGE');
 assert.equal(proof.configSha256,CONFIG_SHA);
 const files=inventory(packageDir);
 assert.deepEqual(files,proof.files,'UPLOAD_PACKAGE_FILE_DRIFT');
 assert.equal(hash(JSON.stringify(files)),proof.packageManifestSha256,'UPLOAD_PACKAGE_MANIFEST_DRIFT');
 const w=files.find(f=>f.path===worker);
 assert.ok(w&&w.bytes>0&&w.sha256===proof.workerSha256,'UPLOAD_WORKER_DRIFT');
 const cfg=files.find(f=>f.path==='wrangler.candidate.json');
 assert.equal(cfg?.sha256,CONFIG_SHA,'UPLOAD_CONFIG_DRIFT');
 const assets=files.filter(f=>f.path.startsWith('assets/'));
 assert.equal(assets.length,proof.assetsCount);
 assert.ok(assets.some(f=>f.path==='assets/pap659-build-provenance.json'&&f.bytes>0),'MISSING_ASSET_PROVENANCE');
 return proof.packageManifestSha256;
}
