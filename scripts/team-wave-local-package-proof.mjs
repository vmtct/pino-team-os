// PAP-2606: extend runner-local proof to the actual Worker/static asset bytes.
// No provider access. The package is evidence only, not upload authorization.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {preflight,prepareCandidateConfig} from './team-wave-candidate-preflight.mjs';
import {captureUploadPackage,verifyUploadPackage} from './team-wave-upload-package.mjs';
import {assertLocalProof} from './team-wave-receipt-guard.mjs';
try {
 const out=resolve(process.argv[2]);
 const source=process.env.SOURCE_SHA ?? '';
 const receipt=await preflight(out,source);
 const manifest=JSON.parse(readFileSync(join(out,'bundle-manifest.json'),'utf8'));
 assertLocalProof(receipt,manifest,source,receipt.tree);
 const config=prepareCandidateConfig(readFileSync('wrangler.jsonc','utf8'));
 const proof=captureUploadPackage({bundleDir:join(out,'bundle'),assetsDir:resolve('.open-next/assets'),configBody:config.body,packageDir:join(out,'upload-package')});
 assert.equal(proof.workerSha256,manifest.find(f=>f.path==='worker.ho-production.js')?.sha256,'WORKER_MANIFEST_MISMATCH');
 const expected=readFileSync('.next/pap659-build-provenance.json');
 assert.deepEqual(readFileSync(join(out,'upload-package/assets/pap659-build-provenance.json')),expected,'PACKAGE_PROVENANCE_MISMATCH');
 assert.equal(verifyUploadPackage(join(out,'upload-package'),proof),proof.packageManifestSha256);
 writeFileSync(join(out,'upload-package-proof.json'),JSON.stringify({schemaVersion:1,kind:'TEAM_WAVE_LOCAL_PACKAGE_PROOF',status:'LOCAL_PACKAGE_BYTES_PASS',source,tree:receipt.tree,scope:receipt.scope,configSha256:receipt.configSha256,localDryRunManifestSha256:receipt.bundleManifestSha256,providerMutation:false,releaseAuthorized:false,authenticatedRehearsal:'NOT_RUN',package:proof},null,2)+'\n',{flag:'wx'});
 console.log('TEAM_WAVE_LOCAL_PACKAGE_BYTES_PASS '+source+' assets='+proof.assetsCount+' manifest='+proof.packageManifestSha256);
} catch(error) {
 console.error('TEAM_WAVE_LOCAL_PACKAGE_HOLD '+error.message);
 process.exitCode=1;
}
