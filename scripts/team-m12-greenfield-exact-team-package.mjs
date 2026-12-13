
/** PAP-2724 exact Team runtime re-opening, independent of current main.
 * Only the historical sealed package is eligible. No extraction to a
 * mutable checkout, build substitution, provider mutation or admission. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {assertDraft,verifyGreenfieldSourcePackage} from './team-m12-greenfield-source-review.mjs';
const h=b=>createHash('sha256').update(b).digest('hex');
const zipCode=String.raw`import base64, io, json, stat, sys, zipfile
wanted=json.loads(sys.argv[1])
assert len(wanted)==301 and len(set(wanted))==301
blob=sys.stdin.buffer.read(8*1024*1024+1)
assert len(blob)<=8*1024*1024
with zipfile.ZipFile(io.BytesIO(blob)) as z:
 entries=z.infolist()
 assert len(entries)==len(wanted)
 assert set(x.filename for x in entries)==set(wanted)
 assert len(set(x.filename.casefold() for x in entries))==len(entries)
 assert sum(x.file_size for x in entries)<=96*1024*1024
 out={}
 for e in entries:
  p=e.filename
  assert not p.startswith('/') and '\\' not in p and ':' not in p
  assert all(x and x not in ('.','..') for x in p.split('/'))
  assert all(ord(x)>=32 and ord(x)!=127 for x in p)
  assert not e.is_dir() and not e.flag_bits&1
  assert ((e.external_attr>>16)&0o170000) in (0,stat.S_IFREG)
  assert 0<=e.file_size<=32*1024*1024
  b=z.read(e)
  assert len(b)==e.file_size
  out[p]=base64.b64encode(b).decode('ascii')
 sys.stdout.write(json.dumps(out,separators=(',',':')))
`;
export function decodeExactM12TeamZip(archive,names,{spawn=spawnSync,python='python3'}={}){
 assert.ok(Buffer.isBuffer(archive)&&archive.length<=8*1024*1024);assert.equal(names.length,301);assert.equal(new Set(names).size,301);
 const env={};for(const k of ['PATH','Path','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','HOME','USERPROFILE','LANG','LC_ALL'])if(typeof process.env[k]==='string')env[k]=process.env[k];
 const r=spawn(python,['-I','-c',zipCode,JSON.stringify(names)],{env,input:archive,encoding:'utf8',maxBuffer:132*1024*1024,timeout:60000});
 assert.ok(!r.error&&r.status===0,'exact Team archive decode failed');
 const j=JSON.parse(r.stdout);assert.deepEqual(Object.keys(j).sort(),[...names].sort());
 return Object.fromEntries(Object.entries(j).map(([k,v])=>{assert.equal(typeof v,'string');return [k,Buffer.from(v,'base64')];}));
}
export function reopenM12ExactTeamPackage({inputBytes,run,artifact,commit,archive,decode=decodeExactM12TeamZip}){
 const input=assertDraft(inputBytes);const source=verifyGreenfieldSourcePackage({run,artifact,commit,archive,inputBytes});
 const c=input.candidate,inventory=input.packageInventory;assert.equal(inventory.length,299);assert.equal(h(JSON.stringify(inventory)),c.inventory);
 const names=['manifest.json','receipt.json',...inventory.map(f=>'package/'+f.path)];
 const entries=decode(archive,names);assert.deepEqual(Object.keys(entries).sort(),[...names].sort());assert.ok(Object.values(entries).every(Buffer.isBuffer));
 assert.equal(h(entries['manifest.json']),c.manifest);assert.equal(h(entries['receipt.json']),c.receipt);
 const m=JSON.parse(entries['manifest.json']),r=JSON.parse(entries['receipt.json']);
 for(const x of [m,r]){assert.equal(x.scope,input.scope);assert.equal(x.source,c.source);assert.equal(x.tree,c.tree);assert.equal(x.hostedCiRun,c.run);assert.equal(x.providerMutation,false);assert.equal(x.releaseAuthorized,false);assert.equal(x.productionAcceptance,false);assert.equal(x.packageManifestSha256,c.inventory);assert.equal(x.workerSha256,c.worker);assert.equal(x.configSha256,c.config);assert.equal(x.assetsCount,297);}
 assert.equal(m.kind,'M12_EXACT_SOURCE_PACKAGE');assert.equal(m.hostedAuthorized,false);assert.equal(m.sendable,false);assert.equal(m.buildManifestSha256,c.buildManifest);assert.deepEqual(m.files,inventory);
 assert.equal(r.kind,'M12_PACKAGE_BYTES_ONLY');assert.equal(r.status,'PASS');assert.equal(r.manifestSha256,c.manifest);assert.equal(r.authenticatedRehearsal,'NOT_RUN');
 for(const f of inventory){const b=entries['package/'+f.path];assert.equal(b.length,f.bytes);assert.equal(h(b),f.sha256,'sealed package file drift');}
 const assetInventory=inventory.filter(x=>x.path.startsWith('assets/'));assert.equal(assetInventory.length,297);
 const assetNames=new Set(assetInventory.map(f=>f.path));
 const readAsset=path=>{assert.ok(assetNames.has(path),'not an admitted asset');return Buffer.from(entries['package/'+path]);};
 return {teamWorker:Buffer.from(entries['package/worker.ho-production.js']),teamConfigBytes:Buffer.from(entries['package/wrangler.candidate.json']),assetInventory:structuredClone(assetInventory),readAsset,proof:{...source,exactEntries:301,exactAssetBytes:297,byteReadback:true,hostedAuthorized:false,releaseAuthorized:false}};
}
