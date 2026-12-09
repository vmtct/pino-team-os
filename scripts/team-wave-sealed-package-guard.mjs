/** PAP-2606. Offline byte/receipt verification only. The protected caller must
 * independently verify GitHub run, repository privacy, immutable artifact IDs
 * and downloaded ZIP digests, live issue authority and provider perimeter.
 * Neither local proof nor this guard authorizes a provider operation. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, lstatSync, readdirSync, mkdirSync, copyFileSync } from 'node:fs';
import { join, dirname, resolve, relative, isAbsolute, sep } from 'node:path';
import { CONFIG_SHA, SCOPE } from './team-wave-candidate-preflight.mjs';
import { assertLocalProof } from './team-wave-receipt-guard.mjs';
import { verifyUploadPackage } from './team-wave-upload-package.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const id=/^[1-9][0-9]*$/;
const sha40=/^[a-f0-9]{40}$/;
const sha64=/^[a-f0-9]{64}$/;
export const REQUIRED_LOCAL_CHECKS=Object.freeze(['edgeHostBridge','founderContext','managerSelectedCenter','managerForeignCenterDenied','anonymousDenied','staffContextDenied','staffWeeklyDenied','founderWeekly','managerWeekly','managerForeignWeeklyDenied','managerBootstrapScoped','managerGlobalWeeks','managerForeignGlobalWeeksDenied','hoDenied','tosCrossHostDenied','asset405Preserved','managerWriteDenied','noAssignmentWrite','founderAvailabilitySSR','managerAvailabilitySSR','anonymousAvailabilityRedirect','hoAvailabilityDenied','founderAssignmentsSSR','managerAssignmentsSSR','anonymousAssignmentsRedirect','hoAssignmentsDenied','packageAsset']);
function raw(path){
 const st=lstatSync(path);
 assert.ok(st.isFile()&&!st.isSymbolicLink(),'nonregular evidence file');
 const b=readFileSync(path);assert.equal(b.length,st.size);
 return b;
}
function digest(path,expected){assert.match(expected,sha64);const b=raw(path);assert.equal(hash(b),expected,'evidence bytes mismatch');return b;}
export function assertSealedPackage({expected,sealPath,archivePath,receiptRoot,packageDir}){
 for(const k of ['source','tree','coreSource','coreTree'])assert.match(expected[k],sha40,k);
 for(const k of ['sealSha256','archiveSha256','packageManifestSha256','workerSha256'])assert.match(expected[k],sha64,k);
 assert.match(expected.run,id);
 const seal=JSON.parse(digest(sealPath,expected.sealSha256));
 assert.equal(seal.schemaVersion,1);
 assert.equal(seal.kind,'TEAM_WAVE_PRIVATE_REHEARSED_PACKAGE_SEAL');
 assert.equal(seal.status,'PRIVATE_REHEARSED_PACKAGE_SEALED');
 assert.equal(seal.privateRepository,'vmtct/pino-core');
 assert.equal(seal.attempt,1);
 for(const k of ['source','tree','coreSource','coreTree','archiveSha256','packageManifestSha256','workerSha256','run'])assert.equal(seal[k],expected[k],k);
 assert.equal(seal.scope,SCOPE);
 assert.equal(seal.configSha256,CONFIG_SHA);
 assert.equal(seal.packageReopened,true);
 assert.equal(seal.providerMutation,false);
 assert.equal(seal.releaseAuthorized,false);
 digest(archivePath,seal.archiveSha256);
 const proof=JSON.parse(digest(join(receiptRoot,'team-wave-evidence/upload-package-proof.json'),seal.packageProofSha256));
 const local=JSON.parse(digest(join(receiptRoot,'team-wave-evidence/receipt.json'),seal.localProofSha256));
 const manifest=JSON.parse(raw(join(receiptRoot,'team-wave-evidence/bundle-manifest.json')));
 const rehearsal=JSON.parse(digest(join(receiptRoot,'team-wave-rehearsal/receipt.json'),seal.rehearsalReceiptSha256));
 assert.equal(proof.status,'LOCAL_PACKAGE_BYTES_PASS');
 assert.equal(proof.scope,SCOPE);
 assert.equal(rehearsal.kind,'TEAM_WAVE_LOCAL_EXACT_BUNDLE_REHEARSAL');
 assert.equal(rehearsal.status,'LOCAL_EXACT_BUNDLE_PASS');
 for(const k of ['source','tree','configSha256','localDryRunManifestSha256']){assert.equal(proof[k],seal[k],k);assert.equal(rehearsal[k],seal[k],k);}
 for(const k of ['coreSource','coreTree','packageManifestSha256','workerSha256'])assert.equal(rehearsal[k],seal[k],k);
 assert.equal(proof.package.packageManifestSha256,seal.packageManifestSha256);
 assert.equal(proof.package.workerSha256,seal.workerSha256);
 assert.equal(assertLocalProof(local,manifest,seal.source,seal.tree),seal.localDryRunManifestSha256);
 assert.deepEqual(Object.keys(rehearsal.checks).sort(),[...REQUIRED_LOCAL_CHECKS].sort());
 assert.ok(Object.values(rehearsal.checks).every(v=>v==='PASS'),'local checks incomplete');
 assert.equal(rehearsal.syntheticD1,true);
 assert.equal(rehearsal.actualCandidateBundle,true);
 for(const k of ['providerMutation','releaseAuthorized','providerBindingProof','browserVisualAcceptance','assetProviderSemanticsVerified'])assert.equal(rehearsal[k],false,k);
 assert.equal(verifyUploadPackage(packageDir,proof.package),seal.packageManifestSha256);
 return {seal,proof,local,manifest,rehearsal};
}
export function assertNoBundleOutput(outputDir,workerSha256){
 assert.match(workerSha256,sha64);
 const root=lstatSync(outputDir);assert.ok(root.isDirectory()&&!root.isSymbolicLink());
 const names=readdirSync(outputDir).sort();
 assert.deepEqual(names,['README.md','worker.ho-production.mjs'],'unexpected module output');
 assert.equal(hash(raw(join(outputDir,'worker.ho-production.mjs'))),workerSha256,'no-bundle Worker drift');
 raw(join(outputDir,'README.md'));
 return {status:'NO_BUNDLE_SINGLE_MODULE_PASS',workerSha256};
}
const proofRepository='vmtct/pino-core';
const proofBranch='dev/pap2606-exact-package-rehearsal-20261208';
export function assertPrivateArtifactProvenance({expected,repository,run,artifacts}){
 assert.equal(repository.full_name,proofRepository);
 assert.equal(repository.private,true);
 assert.equal(repository.visibility,'private');
 assert.match(expected.proofHead,sha40);
 assert.match(expected.run,id);
 assert.equal(String(run.id),expected.run);
 assert.equal(run.repository.full_name,proofRepository);
 assert.equal(run.head_repository.full_name,proofRepository);
 assert.equal(run.head_sha,expected.proofHead);
 assert.equal(run.head_branch,proofBranch);
 assert.equal(run.path,'.github/workflows/pap2606-exact-package-rehearsal.yml');
 assert.equal(run.event,'push');
 assert.equal(run.run_attempt,1);
 assert.equal(run.status,'completed');
 assert.equal(run.conclusion,'success');
 assert.equal(run.actor.login,'vmtct');
 assert.equal(run.triggering_actor.login,'vmtct');
 assert.equal(artifacts.length,2,'unexpected artifact set');
 for(const [name,pin] of [['pap2606-private-rehearsed-upload-package',expected.packageArtifact],['pap2606-private-exact-bundle-receipts',expected.receiptArtifact]]){
  assert.match(pin.id,id);assert.match(pin.sha256,sha64);
  const a=artifacts.find(x=>String(x.id)===pin.id);
  assert.ok(a,'artifact ID missing');
  assert.equal(a.name,name);
  assert.equal(a.expired,false);
  assert.equal(a.digest,'sha256:'+pin.sha256);
  assert.ok(Number.isSafeInteger(a.size_in_bytes)&&a.size_in_bytes>0);
  assert.equal(String(a.workflow_run.id),expected.run);
  assert.equal(a.workflow_run.head_sha,expected.proofHead);
  assert.equal(a.workflow_run.head_branch,proofBranch);
  assert.equal(a.workflow_run.repository_id,repository.id);
  assert.equal(a.workflow_run.head_repository_id,repository.id);
 }
 assert.notEqual(expected.packageArtifact.id,expected.receiptArtifact.id);
 return {status:'PRIVATE_ARTIFACT_PROVENANCE_PASS',run:expected.run};
}
const outside=(a,b)=>{const p=relative(resolve(a),resolve(b));return p!==''&&(isAbsolute(p)||p==='..'||p.startsWith('..'+sep));};
function layoutPath(path){
 if(path==='wrangler.candidate.json')return 'wrangler.jsonc';
 if(path==='worker.ho-production.js')return 'script/worker.ho-production.mjs';
 assert.ok(path.startsWith('assets/'),'unknown package path');
 return '.open-next/'+path;
}
export function assertUploadLayout(layout,proof){
 const found=[];
 function walk(root,prefix=''){
  const d=lstatSync(root);assert.ok(d.isDirectory()&&!d.isSymbolicLink());
  for(const e of readdirSync(root,{withFileTypes:true})){
   const name=prefix+e.name;
   assert.ok(!e.isSymbolicLink(),'symlink in upload layout');
   if(e.isDirectory())walk(join(root,e.name),name+'/');
   else{assert.ok(e.isFile());found.push(name);}
  }
 }
 walk(layout);
 assert.deepEqual(found.sort(),proof.files.map(x=>layoutPath(x.path)).sort(),'layout inventory drift');
 for(const f of proof.files){const b=raw(join(layout,...layoutPath(f.path).split('/')));assert.equal(b.length,f.bytes);assert.equal(hash(b),f.sha256,'layout bytes drift');}
 return {status:'EXACT_ISOLATED_LAYOUT_PASS',workerSha256:proof.workerSha256};
}
export function prepareVerifiedUploadLayout(packageDir,layout,proof){
 assert.ok(outside(packageDir,layout)&&outside(layout,packageDir),'overlapping layout');
 verifyUploadPackage(packageDir,proof);
 mkdirSync(layout);
 for(const f of proof.files){
  const dst=join(layout,...layoutPath(f.path).split('/'));
  mkdirSync(dirname(dst),{recursive:true});
  copyFileSync(join(packageDir,...f.path.split('/')),dst);
 }
 verifyUploadPackage(packageDir,proof);
 return assertUploadLayout(layout,proof);
}