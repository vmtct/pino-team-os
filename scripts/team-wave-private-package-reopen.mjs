/** PAP-2606: independently reopen the exact private sealed candidate archive.
 * No provider mutation, credential material, or release authority. Only an
 * admitted protected caller may consume the temporary verified layout.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {parseCandidateAuthority} from './team-wave-protected-candidate-authority.mjs';
import {assertPrivateArtifactProvenance,assertSealedPackage,prepareVerifiedUploadLayout,assertUploadLayout} from './team-wave-sealed-package-guard.mjs';
import {readTrustedCandidateEvidence} from './team-wave-release-candidate-evidence.mjs';
import {makeIsolatedRoleProof} from './team-wave-greenfield-evidence.mjs';
const CORE='vmtct/pino-core',limit=128*1024*1024,hash=b=>createHash('sha256').update(b).digest('hex');
const RECEIPTS=['team-wave-evidence/receipt.json','team-wave-evidence/bundle-manifest.json','team-wave-evidence/upload-package-proof.json','team-wave-rehearsal/receipt.json'];
const ZIP_TAR="import json, pathlib, stat, sys, tarfile, zipfile\nroot=pathlib.Path(sys.argv[1]); limit=128*1024*1024\ndef safe(name):\n    assert isinstance(name,str) and name and not name.startswith('/') and '\\\\' not in name and ':' not in name\n    parts=name.split('/')\n    assert all(p and p not in ('.','..') and not any(ord(c)<32 or ord(c)==127 for c in p) and not p.endswith((' ','.')) for p in parts)\n    return parts\ndef write(src,dest,n):\n    dest.parent.mkdir(parents=True,exist_ok=True)\n    with dest.open('xb') as out:\n        remaining=n\n        while remaining:\n            b=src.read(min(65536,remaining))\n            assert b\n            out.write(b);remaining-=len(b)\n        assert src.read(1)==b''\ndef zip_exact(src,dst,wanted):\n    dst.mkdir()\n    with zipfile.ZipFile(src) as z:\n        entries=z.infolist();assert len(entries)<=32\n        names=[e.filename for e in entries]; assert len({n.casefold() for n in names})==len(names)\n        assert {e.filename for e in entries if not e.is_dir()}==set(wanted)\n        assert sum(e.file_size for e in entries)<=limit\n        for e in entries:\n            mode=(e.external_attr>>16)&0o170000\n            if e.is_dir():\n                safe(e.filename.rstrip('/'));assert mode in (0,stat.S_IFDIR) and any(n.startswith(e.filename) for n in wanted)\n                continue\n            assert mode in (0,stat.S_IFREG) and not e.flag_bits&1 and 0<e.file_size<=limit\n            with z.open(e) as f:write(f,dst.joinpath(*safe(e.filename)),e.file_size)\nzip_exact(root/'package.zip',root/'sealed',['seal.json','upload-package.tar.gz'])\nzip_exact(root/'receipts.zip',root/'receipts',json.loads(sys.argv[2]))\nproof=json.loads((root/'receipts/team-wave-evidence/upload-package-proof.json').read_text(encoding='utf-8'))['package']\nfiles=proof['files'];assert 0<len(files)<10000\nexpected={}\nfor f in files:\n    p='upload-package/'+f['path'];safe(p)\n    assert p not in expected and type(f['bytes']) is int and 0<=f['bytes']<=limit\n    expected[p]=f['bytes']\nassert len({n.casefold() for n in expected})==len(expected) and sum(expected.values())<=limit\ndirs={ '/'.join(p.split('/')[:i]) for p in expected for i in range(1,len(p.split('/'))) }\ndst=root/'reopened';dst.mkdir()\nseen=set();seenfiles=set();total=0\nwith tarfile.open(root/'sealed/upload-package.tar.gz','r:gz') as t:\n    for e in t:\n        assert len(seen)<12000\n        p=e.name; parts=safe(p);assert p.casefold() not in seen\n        seen.add(p.casefold())\n        if e.isdir():\n            assert p in dirs and e.size==0;dst.joinpath(*parts).mkdir(parents=True,exist_ok=True)\n            continue\n        assert e.isfile() and not e.issparse() and p in expected and e.size==expected[p]\n        total+=e.size;assert total<=limit\n        with t.extractfile(e) as f:write(f,dst.joinpath(*parts),e.size)\n        seenfiles.add(p)\nassert seenfiles==set(expected)\n";
function sanitizeEnv(env){
 const out={};
 for(const k of ['PATH','Path','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','LANG','LC_ALL','LOCALAPPDATA','USERPROFILE'])if(typeof env[k]==='string')out[k]=env[k];
 return out;
}
export async function withVerifiedPrivatePackage({candidateAuthority,packageZip,receiptZip,workRoot,execute,python=process.platform==='win32'?'py':'python3',pythonArgs=process.platform==='win32'?['-3']:[],spawn=spawnSync}){
 const {authorization:ca}=parseCandidateAuthority(JSON.stringify(candidateAuthority,null,2));
 const expected={...ca.proof,source:ca.source,tree:ca.tree,coreSource:ca.core.source};
 for(const [blob,pin] of [[packageZip,expected.packageArtifact],[receiptZip,expected.receiptArtifact]]){
  assert.ok(Buffer.isBuffer(blob)&&blob.length>0&&blob.length<=limit);
  assert.equal(hash(blob),pin.sha256,'private ZIP digest drift');
 }
 assert.equal(typeof execute,'function');assert.ok(lstatSync(workRoot).isDirectory()&&!lstatSync(workRoot).isSymbolicLink());
 const temp=mkdtempSync(join(resolve(workRoot),'team-wave-exact-reopen-'));
 try{
  writeFileSync(join(temp,'package.zip'),packageZip,{flag:'wx',mode:0o600});
  writeFileSync(join(temp,'receipts.zip'),receiptZip,{flag:'wx',mode:0o600});
  const decoded=spawn(python,[...pythonArgs,'-I','-c',ZIP_TAR,temp,JSON.stringify(RECEIPTS)],{env:sanitizeEnv(process.env),encoding:null,timeout:120000,maxBuffer:1024*1024});
  assert.equal(decoded.status,0,'private archive extraction rejected');
  const packageDir=join(temp,'reopened','upload-package'),layout=join(temp,'layout');
  const proof=assertSealedPackage({expected,sealPath:join(temp,'sealed','seal.json'),archivePath:join(temp,'sealed','upload-package.tar.gz'),receiptRoot:join(temp,'receipts'),packageDir});
  prepareVerifiedUploadLayout(packageDir,layout,proof.proof.package);
  const configBytes=readFileSync(join(packageDir,'wrangler.candidate.json'));
  assert.equal(hash(configBytes),ca.configSha256);
  const isolatedRoleProof=makeIsolatedRoleProof({candidateAuthority:ca,receiptBytes:readFileSync(join(temp,'receipts','team-wave-rehearsal','receipt.json'))});
  assert.equal(isolatedRoleProof.receiptSha256,proof.seal.rehearsalReceiptSha256);
  const result=await execute({layout,packageDir,configBytes,packageProof:structuredClone(proof.proof.package),seal:structuredClone(proof.seal),isolatedRoleProof,temp});
  assertUploadLayout(layout,proof.proof.package);
  return result;
 }finally{rmSync(temp,{recursive:true,force:true});}
}
export async function withTrustedRehearsalPackage({authorization,io,workRoot,execute,python,pythonArgs,spawn}){
 assert.equal(typeof execute,'function');
 const evidence=await readTrustedCandidateEvidence({authorization,io});
 const ca=evidence.candidateAuthority,expected=ca.proof;
 const read=async()=>{
  const [repo,run,artifacts]=await Promise.all([io.requestJson(CORE,''),io.requestJson(CORE,'/actions/runs/'+expected.run),io.requestJson(CORE,'/actions/runs/'+expected.run+'/artifacts?per_page=100')]);
  assert.equal(artifacts.total_count,2);assertPrivateArtifactProvenance({expected,repository:repo,run,artifacts:artifacts.artifacts});
  return artifacts.artifacts.map(a=>({id:String(a.id),digest:a.digest,size:a.size_in_bytes})).sort((a,b)=>a.id.localeCompare(b.id));
 };
 const before=await read();
 const load=async pin=>{
  const b=await io.readArchive(CORE,pin.id),a=before.find(x=>x.id===pin.id);
  assert.ok(a&&Buffer.isBuffer(b));assert.equal(b.length,a.size);assert.equal(hash(b),pin.sha256);
  return b;
 };
 const [packageZip,receiptZip]=await Promise.all([load(expected.packageArtifact),load(expected.receiptArtifact)]);
 assert.deepEqual(await read(),before,'private artifact provenance drift');
 const refreshed=await readTrustedCandidateEvidence({authorization,io});assert.deepEqual(refreshed,evidence,'candidate authority or evidence drift');
 return withVerifiedPrivatePackage({candidateAuthority:ca,packageZip,receiptZip,workRoot,python,pythonArgs,spawn,execute:async p=>{
  assert.deepEqual(p.packageProof,evidence.packageProof,'reopened package differs from candidate receipt');
  assert.equal(p.seal.workerSha256,evidence.candidate.workerSha256);
  assert.deepEqual(p.isolatedRoleProof,evidence.isolatedRoleProof,'isolated ACL proof differs from sealed receipt');
  return execute({...p,evidence});
 }});
}
