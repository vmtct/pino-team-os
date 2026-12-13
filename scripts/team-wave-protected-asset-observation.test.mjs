import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {observeExactAssetManifest} from './team-wave-protected-asset-observation.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
function fixture(){
 const files=[{path:'assets/a.js',bytes:3,sha256:hash('abc')},{path:'assets/folder/b.css',bytes:2,sha256:hash('xy')},{path:'worker.ho-production.js',bytes:1,sha256:hash('w')}];
 const packageProof={files,assetsCount:2,packageManifestSha256:hash(JSON.stringify(files))};
 const calls=[],flags={};
 const transport=async req=>{
  calls.push(req);const u=new URL(req.url);assert.equal(u.origin,'https://bo.pinohouse.art');assert.equal(req.method,'GET');assert.equal(req.redirect,'manual');assert.equal(req.headers.get('cookie'),null);
  if(flags.redirect)return new Response(null,{status:307,headers:{location:'https://other.invalid/'}});
  if(flags.badStatus)return new Response('not found',{status:404});
  if(flags.big)return new Response('too long');
  if(flags.wrongBytes)return new Response('zzz');
  return new Response(u.pathname==='/a.js'?'abc':'xy');
 };
 return {files,packageProof,calls,flags,run:()=>observeExactAssetManifest({packageProof,expectedPackageManifestSha256:packageProof.packageManifestSha256,transport})};
}
test('all sealed asset bytes checked with canonical origin and no auth, return aggregate digest only',async()=>{
 const f=fixture(),r=await f.run();assert.equal(r.checkedAssets,2);assert.equal(r.exactAssetBytes,true);assert.equal(r.observedAssetManifestSha256,hash(JSON.stringify(f.files.slice(0,2))));assert.equal(r.releaseAuthorized,false);assert.equal(f.calls.length,2);assert.ok(!JSON.stringify(r).includes('folder/b.css'));
});
for(const flag of ['redirect','badStatus','big','wrongBytes'])test('asset observation refuses '+flag+' before reading another asset',async()=>{const f=fixture();f.flags[flag]=true;await assert.rejects(f.run(),/EXACT_ASSET_OBSERVATION_HOLD/);assert.equal(f.calls.length,1);});
test('tampered private manifest fails before network',async()=>{const f=fixture();f.files[0].bytes=4;await assert.rejects(f.run(),/EXACT_ASSET_OBSERVATION_HOLD/);assert.equal(f.calls.length,0);});
test('unsafe path fails even if manifest is resealed',async()=>{const f=fixture();f.files[0].path='assets/../escape';f.packageProof.packageManifestSha256=hash(JSON.stringify(f.files));await assert.rejects(f.run(),/EXACT_ASSET_OBSERVATION_HOLD/);assert.equal(f.calls.length,0);});
