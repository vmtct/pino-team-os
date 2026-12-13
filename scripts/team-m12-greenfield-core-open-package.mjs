
/** PAP-2724 exact Core OPEN package reopener.
 * Verifies immutable historical provenance only. No provider transport or authority.
 * Production config is NOT returned: disposable config must be constructed separately. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readExactReceiptZip} from './team-wave-release-candidate-evidence.mjs';
const h=b=>createHash('sha256').update(b).digest('hex');
const source='63eaab0c0c613908047c197d00ff9e6414d5ce5b',tree='ad34efc0cb1f1edd79b4416fabfffb9bbd65814a';
const bundle='8e6ffd4d6290985d93fc64311603d7e532a4cd00110c087b86963bc138a245f5',map='d576d0fb0db0d5985ea0c32366bc3fb14788a0761eb671909c90677d59c54355';
const schema='4d5be49e4dda077d4843f9528dd8e95ae30409d53a62aeeae78e131b95ac3cc3',lock='b501934c10423c424222459f93cd5823188f0a921f424fc43d6f1a25a5d58a11';
const manifest='c8732e7352b13641bc6090d5f0d2c4571aab31499dfbf6464d09a6b90d680186',openConfig='857034cdda5c04a1eaaecb4fcb5edfd88d31c3ac5dd4bcc1707ce11ff9918478';
const version='f38cb133-8201-47a3-8de1-3812314a762f',deployment='0112c73b-d44b-46d1-99d2-12f7b6b36392';
export const CORE_OPEN_PACKAGE_PINS=Object.freeze({source,tree,bundleSha256:bundle,sourceMapSha256:map,schemaSha256:schema,lockSha256:lock,manifestSha256:manifest,version,deployment,producerRun:47883772945,producerArtifact:16089321190,producerArchive:'41039dd8b62835192cfcfbc62e0e5d8bc3048ddae5bdf296d8bade344b96ccc0',reviewRun:47885781207,reviewArtifact:16090060528,reviewArchive:'5073f0430c788b795b830dc4d13f7316167c7b6a9b1a7236f217995945ec49a0',openRun:48017446480,openArtifact:16150209355,openArchive:'7d8ffcdd6c6f2074ceedcacaa4aa7fb3dbb07df840e9efacad82ee86cf1765e8'});
const files={
 producer:['greenfield-source-evidence.json','greenfield-build/binding-config.json','greenfield-build/bundle/README.md','greenfield-build/bundle-evidence.json','greenfield-build/bundle/index.js','greenfield-build/bundle/index.js.map'],
 review:['greenfield-artifact-review.json'],
 open:['greenfield-protected-reopen.json','greenfield-reopen-48017446480-postflight.json','greenfield-reopen-48017446480-preflight.json','greenfield-reopen-48017446480-promotion.json','greenfield-reopen-48017446480-recovery.json','greenfield-reopen-48017446480-upload.json']
};
const archivePins={producer:CORE_OPEN_PACKAGE_PINS.producerArchive,review:CORE_OPEN_PACKAGE_PINS.reviewArchive,open:CORE_OPEN_PACKAGE_PINS.openArchive};
export function verifyCoreOpenPackage({archives,migrations,lockBytes,decode=readExactReceiptZip}){
 assert.deepEqual(Object.keys(archives).sort(),Object.keys(files).sort());
 // Authenticate every archive before decompression or interpreting any JSON.
 for(const k of Object.keys(files)){assert.ok(Buffer.isBuffer(archives[k]));assert.equal(h(archives[k]),archivePins[k],k+' archive drift');}
 assert.equal(typeof decode,'function');assert.ok(Buffer.isBuffer(lockBytes));assert.equal(h(lockBytes),lock);
 assert.equal(migrations.length,219);const migrationManifest=migrations.map(m=>{
  assert.match(m.name,/^[a-zA-Z0-9_.-]+\.sql$/);assert.ok(Buffer.isBuffer(m.bytes));return {name:m.name,sha256:h(m.bytes)};
 });
 const names=migrationManifest.map(x=>x.name);assert.equal(new Set(names).size,names.length);assert.deepEqual(names,[...names].sort());
 assert.equal(h(JSON.stringify(migrationManifest)),schema,'migration bytes/order drift');
 const z=Object.fromEntries(Object.keys(files).map(k=>{const e=decode(archives[k],files[k]);assert.deepEqual(Object.keys(e).sort(),[...files[k]].sort());assert.ok(Object.values(e).every(Buffer.isBuffer));return [k,e];}));
 const p=z.producer,r=z.review,o=z.open,read=(obj,key)=>JSON.parse(obj[key].toString('utf8'));
 const src=read(p,'greenfield-source-evidence.json'),b=read(p,'greenfield-build/bundle-evidence.json'),review=read(r,'greenfield-artifact-review.json');
 const heldCfg=p['greenfield-build/binding-config.json'];
 assert.equal(h(p['greenfield-source-evidence.json']),'6efa1ad1347c1f227d3841047cf0799884a67761bc0b5b1062004ec04ad39a5b');
 assert.equal(h(p['greenfield-build/bundle-evidence.json']),'00fbea55f2625ac26bcc0d699c8cfb39e768ebe3cc04eacffa6c064d1f35b693');
 assert.equal(h(r['greenfield-artifact-review.json']),'08e12089ca53c890f020311f89689f4bc32d8bf6680d38edd63257c7ddfc6b10');
 for(const x of [src,b,review]){assert.equal(x.sourceSha,source);assert.equal(x.releaseAuthorized,false);assert.equal(x.deployable,false);}
 assert.equal(src.migrationCount,219);assert.equal(src.schemaDigest,schema);assert.equal(b.migrationCount,219);assert.equal(b.schemaDigest,schema);assert.equal(b.lockDigest,lock);
 assert.equal(b.sourceEvidenceHash,src.evidenceHash);
 assert.equal(h(heldCfg),b.bindingConfigDigest);
 assert.equal(b.bindingConfigDigest,'7acb5ee43704d8e44d785274f3ca5dff5fa19a3086b8b9b31064644d79ff750f');
 const worker=p['greenfield-build/bundle/index.js'],sourceMap=p['greenfield-build/bundle/index.js.map'];
 assert.equal(h(worker),bundle);assert.equal(h(sourceMap),map);
 assert.deepEqual(b.outputs,[{name:'README.md',bytes:110,sha256:'794e73ded069ed0566b2f8b12481bc25f899ac27fe70430ad5ce29a831dfddb7'},{name:'index.js',bytes:worker.length,sha256:bundle},{name:'index.js.map',bytes:sourceMap.length,sha256:map}]);
 assert.deepEqual(review.evidence,{runId:47883772945,attempt:1,artifactId:16089321190,archiveDigest:'sha256:'+archivePins.producer,sourceEvidenceHash:src.evidenceHash,bundleEvidenceHash:b.evidenceHash,schemaDigest:schema,migrationCount:219,configDigest:b.bindingConfigDigest,bundleDigest:bundle});
 assert.equal(review.archiveExtractionVerified,true);
 const opened=read(o,'greenfield-protected-reopen.json'),up=read(o,'greenfield-reopen-48017446480-upload.json'),post=read(o,'greenfield-reopen-48017446480-postflight.json'),rec=read(o,'greenfield-reopen-48017446480-recovery.json');
 assert.equal(opened.knownVersion,version);assert.equal(opened.knownDeployment,deployment);
 assert.equal(up.attempt.coreSha,source);assert.equal(up.attempt.bundleSha256,bundle);assert.equal(up.attempt.sourceMapSha256,map);assert.equal(up.attempt.configSha256,openConfig);assert.equal(up.attempt.manifestSha256,manifest);assert.equal(up.attempt.runId,47989876668);assert.equal(up.readback.versionId,version);assert.equal(up.readback.coreSha,source);
 assert.equal(rec.versionId,version);assert.equal(rec.manifestSha256,manifest);assert.equal(rec.originalRunId,47989876668);
 assert.equal(post.status,'OPEN_PROVIDER_INTEGRITY_VERIFIED');assert.equal(post.migrationCount,219);
 // Do not copy the production binding configuration or credentials into a private clone.
 const config=JSON.parse(heldCfg.toString('utf8'));
 assert.equal(config.compatibility_date,'2026-08-13');assert.deepEqual(config.compatibility_flags,['nodejs_compat']);
 return {worker,sourceMap,migrations,migrationManifest,proof:{kind:'PAP2724_CORE_OPEN_HISTORICAL_PACKAGE_VERIFIED',...CORE_OPEN_PACKAGE_PINS,compatibilityDate:config.compatibility_date,compatibilityFlags:config.compatibility_flags,migrations:219,exactHistoricalUploadBytes:true,providerServingFreshness:'NOT_RUN',hostedAuthorized:false,productionAcceptance:false,releaseAuthorized:false}};
}
