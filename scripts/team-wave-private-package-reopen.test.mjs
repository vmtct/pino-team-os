import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {CONFIG_SHA,SCOPE,ROUTES} from './team-wave-contract.mjs';
import {prepareCandidateConfig} from './team-wave-candidate-preflight.mjs';
import {MODE} from './team-wave-protected-candidate-authority.mjs';
import {captureUploadPackage} from './team-wave-upload-package.mjs';
import {REQUIRED_LOCAL_CHECKS} from './team-wave-sealed-package-guard.mjs';
import {withVerifiedPrivatePackage} from './team-wave-private-package-reopen.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex'),sha='a'.repeat(40),tree='b'.repeat(40),coreTree='c'.repeat(40),h='d'.repeat(64);
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),pin=n=>({source:sha,version:uid(n),deployment:uid(n+1)});
const PY="import io,sys,tarfile,pathlib,zipfile\nr=pathlib.Path(sys.argv[1]);mode=sys.argv[2]\nif mode=='archive':\n    with tarfile.open(r/'upload-package.tar.gz','w:gz') as t:\n        t.add(r/'upload-package',arcname='upload-package')\n        if sys.argv[3]!='ok':\n            e=tarfile.TarInfo('upload-package/../escape' if sys.argv[3]=='traversal' else 'upload-package/assets/alias')\n            if sys.argv[3]=='link':\n                e.type=tarfile.SYMTYPE;e.linkname='../../escape'\n                t.addfile(e)\n            else:\n                e.size=1;t.addfile(e,io.BytesIO(b'x'))\nelse:\n    with zipfile.ZipFile(r/'package.zip','w',zipfile.ZIP_DEFLATED) as z:\n        for p in ['seal.json','upload-package.tar.gz']:z.write(r/p,p)\n        if sys.argv[3]=='extra':z.writestr('extra.json','{}')\n        if sys.argv[3]=='duplicate':z.writestr('seal.json','{}')\n    with zipfile.ZipFile(r/'receipts.zip','w',zipfile.ZIP_DEFLATED) as z:\n        for p in (r/'receipts').rglob('*.json'):z.write(p,p.relative_to(r/'receipts').as_posix())\n";
const python=process.platform==='win32'?'py':'python3',args=process.platform==='win32'?['-3']:[];
const available=spawnSync(python,[...args,'--version'],{encoding:'utf8'}).status===0;
if(process.platform!=='win32')assert.ok(available,'hosted Python required');
function fixture(t,{tar='ok',zip='ok'}={}){
 const root=mkdtempSync(join(tmpdir(),'team-wave-reopen-test-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 for(const p of ['bundle','assets','receipts/team-wave-evidence','receipts/team-wave-rehearsal','work'])mkdirSync(join(root,p),{recursive:true});
 const put=(p,v)=>{const b=Buffer.from(JSON.stringify(v,null,2)+'\n');writeFileSync(join(root,p),b);return hash(b);};
 const bytes=p=>readFileSync(join(root,p));
 writeFileSync(join(root,'bundle/worker.ho-production.js'),'export default {};');writeFileSync(join(root,'assets/pap659-build-provenance.json'),'{}');
 const configBody=prepareCandidateConfig(readFileSync('wrangler.jsonc','utf8')).body;
 const pkg=captureUploadPackage({bundleDir:join(root,'bundle'),assetsDir:join(root,'assets'),configBody,packageDir:join(root,'upload-package')});
 const manifest=[{path:'worker.js',bytes:1,sha256:h}],bundle=hash(JSON.stringify(manifest));
 const local={schemaVersion:1,kind:'TEAM_WAVE_LOCAL_DRY_RUN',status:'LOCAL_DRY_RUN_PASS',source:sha,tree,scope:SCOPE,routes:ROUTES,configSha256:CONFIG_SHA,baselineConfigSha256:h,buildProvenance:{schemaVersion:1,kind:'NEXT_BUILD_MANIFEST_SHA256',digest:h},bindings:9,ho:'disabled',d1:0,bundleManifestSha256:bundle,providerMutation:false,authenticatedRehearsal:'NOT_RUN',releaseAuthorized:false};
 const common={source:sha,tree,configSha256:CONFIG_SHA,scope:SCOPE,localDryRunManifestSha256:bundle};
 const rehearsal={...common,kind:'TEAM_WAVE_LOCAL_EXACT_BUNDLE_REHEARSAL',status:'LOCAL_EXACT_BUNDLE_PASS',coreSource:sha,coreTree,packageManifestSha256:pkg.packageManifestSha256,workerSha256:pkg.workerSha256,checks:Object.fromEntries(REQUIRED_LOCAL_CHECKS.map(k=>[k,'PASS'])),syntheticD1:true,actualCandidateBundle:true,providerMutation:false,releaseAuthorized:false,providerBindingProof:false,browserVisualAcceptance:false,assetProviderSemanticsVerified:false};
 const localProofSha256=put('receipts/team-wave-evidence/receipt.json',local),packageProofSha256=put('receipts/team-wave-evidence/upload-package-proof.json',{...common,status:'LOCAL_PACKAGE_BYTES_PASS',package:pkg}),rehearsalReceiptSha256=put('receipts/team-wave-rehearsal/receipt.json',rehearsal);
 put('receipts/team-wave-evidence/bundle-manifest.json',manifest);
 const make=(phase,mode)=>{const p=spawnSync(python,[...args,'-I','-c',PY,root,phase,mode],{encoding:'utf8',timeout:30000});assert.equal(p.status,0,p.stderr);};
 make('archive',tar);
 const archiveSha256=hash(bytes('upload-package.tar.gz'));
 const seal={...common,schemaVersion:1,kind:'TEAM_WAVE_PRIVATE_REHEARSED_PACKAGE_SEAL',status:'PRIVATE_REHEARSED_PACKAGE_SEALED',coreSource:sha,coreTree,packageManifestSha256:pkg.packageManifestSha256,workerSha256:pkg.workerSha256,packageProofSha256,localProofSha256,rehearsalReceiptSha256,archiveSha256,run:'31',attempt:1,privateRepository:'vmtct/pino-core',packageReopened:true,providerMutation:false,releaseAuthorized:false};
 const sealSha256=put('seal.json',seal);make('zip',zip);
 const packageZip=bytes('package.zip'),receiptZip=bytes('receipts.zip');
 const candidateAuthority={schemaVersion:1,mode:MODE,scope:SCOPE,source:sha,tree,configSha256:CONFIG_SHA,proof:{proofHead:sha,run:'31',packageArtifact:{id:'41',sha256:hash(packageZip)},receiptArtifact:{id:'42',sha256:hash(receiptZip)},sealSha256,archiveSha256,packageManifestSha256:pkg.packageManifestSha256,workerSha256:pkg.workerSha256,coreTree},core:pin(3),evaluator:pin(5),baseline:{version:uid(1),deployment:uid(2)},coreReleaseIssue:'51',coreReleaseRun:'52',evaluatorIssue:'53',evaluatorRun:'54'};
 const workRoot=join(root,'work');
 return {root,pkg,workRoot,candidateAuthority,packageZip,receiptZip,run:options=>withVerifiedPrivatePackage({candidateAuthority,packageZip,receiptZip,workRoot,execute:async()=>true,...options})};
}
const skip=!available?'Python unavailable on local Windows':false;
test('exact ZIP and TAR package reopens, callback observes verified bytes, temporary layout removed',{skip},async t=>{
 const f=fixture(t);let temp;
 const result=await f.run({execute:async p=>{temp=p.temp;assert.deepEqual(p.packageProof,f.pkg);assert.equal(readFileSync(join(p.layout,'script/worker.ho-production.mjs'),'utf8'),'export default {};');return 'readback';}});
 assert.equal(result,'readback');assert.equal(existsSync(temp),false);assert.deepEqual(readdirSync(f.workRoot),[]);
});
for(const [name,options] of [['traversal TAR',{tar:'traversal'}],['symlink TAR',{tar:'link'}],['extra ZIP file',{zip:'extra'}],['duplicate ZIP file',{zip:'duplicate'}]])test('reject '+name+' even when archive digest is pinned',{skip},async t=>{
 const f=fixture(t,options);let called=false;
 await assert.rejects(f.run({execute:async()=>{called=true;}}),/archive extraction rejected/);
 assert.equal(called,false);assert.deepEqual(readdirSync(f.workRoot),[]);
});
test('reject changed ZIP and mismatched seal before callback',{skip},async t=>{
 const f=fixture(t);await assert.rejects(f.run({packageZip:Buffer.concat([f.packageZip,Buffer.from('tamper')])}),/ZIP digest drift/);
 f.candidateAuthority.proof.sealSha256='0'.repeat(64);await assert.rejects(f.run({}),/evidence bytes mismatch/);
 assert.deepEqual(readdirSync(f.workRoot),[]);
});
test('reject layout changes and clean up on callback failure',{skip},async t=>{
 const f=fixture(t);await assert.rejects(f.run({execute:async p=>{writeFileSync(join(p.layout,'script/worker.ho-production.mjs'),'xxxxxxxxxxxxxxxxxx');}}),/layout bytes drift/);
 await assert.rejects(f.run({execute:async()=>{throw Error('callback failure');}}),/callback failure/);
 assert.deepEqual(readdirSync(f.workRoot),[]);
});
