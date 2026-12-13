/** PAP-2606. Observe actual asset bytes through an independently admitted
 * read-only transport. Return only a digest/count of the exact private
 * manifest; no asset names or content in logs/public artifacts. No deploy. */
import {createHash} from 'node:crypto';
const origin='https://bo.pinohouse.art',digest=/^[0-9a-f]{64}$/;
const hash=x=>createHash('sha256').update(x).digest('hex');
const fail=()=>{throw Error('EXACT_ASSET_OBSERVATION_HOLD');};
function require(ok){if(!ok)fail();}
async function observedFile(file,transport){
 const segments=file.path.slice('assets/'.length).split('/');
 require(segments.every(p=>p&&p!=='.'&&p!=='..'&&!/[\\:\x00-\x1f\x7f]/.test(p)));
 const url=new URL('/'+segments.map(encodeURIComponent).join('/'),origin);
 require(url.origin===origin);
 const r=await transport(new Request(url,{method:'GET',redirect:'manual',headers:{host:url.host,'cache-control':'no-store','accept-encoding':'identity'}}));
 require(r instanceof Response&&r.status===200&&!r.redirected&&r.body);
 const reader=r.body.getReader(),h=createHash('sha256');let length=0;
 try{for(;;){const v=await reader.read();if(v.done)break;length+=v.value.byteLength;if(length>file.bytes){await reader.cancel();fail();}h.update(v.value);}}
 finally{reader.releaseLock();}
 const got={path:file.path,bytes:length,sha256:h.digest('hex')};
 require(got.bytes===file.bytes&&got.sha256===file.sha256);
 return got;
}
export async function observeExactAssetManifest({packageProof,expectedPackageManifestSha256,transport}){
 try{
  require(typeof transport==='function'&&digest.test(expectedPackageManifestSha256));
  require(packageProof?.packageManifestSha256===expectedPackageManifestSha256&&Array.isArray(packageProof.files));
  require(hash(JSON.stringify(packageProof.files))===expectedPackageManifestSha256);
  const assets=packageProof.files.filter(x=>typeof x.path==='string'&&x.path.startsWith('assets/'));
  require(assets.length===packageProof.assetsCount&&assets.length>0&&assets.length<=10000);
  require(new Set(assets.map(x=>x.path)).size===assets.length);
  require(assets.every(x=>Object.keys(x).sort().join(',')==='bytes,path,sha256'&&Number.isSafeInteger(x.bytes)&&x.bytes>=0&&x.bytes<=32*1024*1024&&digest.test(x.sha256)));
  const result=[];
  // Sequential by design: avoid bursts against an admitted temporary Worker
  // and do not leave other requests running after one observation fails.
  for(const file of assets)result.push(await observedFile(file,transport));
  require(hash(JSON.stringify(result))===hash(JSON.stringify(assets)));
  return {kind:'TEAM_WAVE_EXACT_ASSET_BYTE_OBSERVATION',checkedAssets:result.length,expectedAssets:assets.length,observedAssetManifestSha256:hash(JSON.stringify(result)),exactAssetBytes:true,productionAcceptance:false,releaseAuthorized:false};
 }catch{fail();}
}
