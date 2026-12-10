import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareCandidateConfig} from './team-wave-candidate-preflight.mjs';
import {CONFIG_SHA} from './team-wave-contract.mjs';
import {preparePrivateRehearsalConfig,assertPrivateProviderObservation,assertPrivateCleanup,assertPrivateResourcesAbsent,OMITTED_PRIVATE_BINDINGS} from './team-wave-private-provider-contract.mjs';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),source='a'.repeat(40);
function fixture(){
 const configBytes=Buffer.from(prepareCandidateConfig(readFileSync('wrangler.jsonc','utf8')).body),c=JSON.parse(configBytes);
 const bindings=[{name:'ASSETS',type:'assets'},...c.services.map(s=>({name:s.binding,type:'service',service:s.service,entrypoint:s.entrypoint})),...Object.entries(c.vars).map(([name,text])=>({name,type:'plain_text',text})),{name:'CF_ACCESS_AUDIENCE',type:'plain_text',text:'synthetic-audience'},...OMITTED_PRIVATE_BINDINGS.map(([name,type])=>({name,type}))];
 const receipt={source,configSha256:CONFIG_SHA,version:uid(1),baseline:{version:uid(2),deployment:uid(3)},tag:'synthetic-tag',message:'synthetic-message',bindingInventory:bindings.map(b=>[b.name,b.type])};
 const version={id:receipt.version,annotations:{'workers/tag':receipt.tag,'workers/message':receipt.message},resources:{bindings}};
 const args={run:'42',source,configBytes,candidateVersion:version,candidateReceipt:receipt};
 const f={args,receipt,version};
 f.prepare=()=>preparePrivateRehearsalConfig(args);
 f.observe=()=>{
  const p=f.prepare(),n=p.names;
  const target={id:uid(4),annotations:{'workers/message':n.marker},resources:{bindings:structuredClone(p.expectedBindings)}};
  const caller={id:uid(5),annotations:{'workers/message':n.callerMarker},resources:{bindings:[{name:'TARGET',type:'service',service:n.name}]}};
  const o={target,caller,targetDeployment:{id:uid(6),versions:[{version_id:target.id,percentage:100}]},callerDeployment:{id:uid(7),versions:[{version_id:caller.id,percentage:100}]},targetPreview:{enabled:false,previews_enabled:false},callerPreview:{enabled:false,previews_enabled:false},scripts:[{id:n.name},{id:n.callerName},{id:'pino-team-os'}],domains:[{hostname:'bo.pinohouse.art',service:'pino-team-os'}],routes:[]};
  return {prepared:p,candidateReceipt:receipt,observed:o};
 };
 return f;
}
test('private config is derived from sealed candidate; only reviewed read authority, no secret or email binding, no preview',()=>{
 const f=fixture(),p=f.prepare();
 assert.equal(p.config.name,'pino-team-os-rehearsal-42');assert.equal(p.config.main,'script/worker.ho-production.mjs');
 assert.equal(p.config.services.length,9);assert.equal(p.config.vars.CF_ACCESS_AUDIENCE,'synthetic-audience');
 assert.equal(p.config.vars.APP_ENV,'production');assert.equal(p.config.workers_dev,false);assert.equal(p.config.preview_urls,false);assert.equal(p.config.keep_vars,false);
 assert.equal(p.config.send_email,undefined);assert.ok(!p.expectedBindings.some(x=>['secret_text','send_email'].includes(x.type)));assert.equal(p.configDeltaSha256.length,64);
});
for(const [label,change] of [['sealed config change',f=>f.args.configBytes=Buffer.from('{}')],['unknown inherited secret',f=>{f.version.resources.bindings.push({name:'EXTRA_SECRET',type:'secret_text'});f.receipt.bindingInventory.push(['EXTRA_SECRET','secret_text']);}],['missing omitted binding',f=>{f.version.resources.bindings=f.version.resources.bindings.filter(b=>b.name!=='NOTION_TOKEN');f.receipt.bindingInventory=f.receipt.bindingInventory.filter(b=>b[0]!=='NOTION_TOKEN');}],['service retarget',f=>f.version.resources.bindings.find(b=>b.type==='service').service='pino-core-staging'],['variable drift',f=>f.version.resources.bindings.find(b=>b.name==='HO_PRODUCTION_ADMISSION').text='enabled']])test('private config rejects '+label,()=>{const f=fixture();change(f);assert.throws(f.prepare);});
test('observed exact provider target/caller versions, bindings and private perimeter; cleanup verifies absence',()=>{
 const f=fixture(),o=f.observe(),r=assertPrivateProviderObservation(o);assert.equal(r.providerBindingsVerified,true);assert.equal(r.privateIngressAbsent,true);assert.equal(r.version,uid(4));
 const absent={scripts:[{id:'pino-team-os'}],domains:o.observed.domains,routes:[]};
 assert.equal(assertPrivateCleanup({prepared:o.prepared,owned:r,observed:absent}),true);
 assert.throws(()=>assertPrivateResourcesAbsent(o.prepared.names,o.observed));
 assert.throws(()=>assertPrivateCleanup({prepared:o.prepared,owned:{...r,name:'other'},observed:absent}));
});
for(const [label,change] of [['extra target secret',o=>o.observed.target.resources.bindings.push({name:'EXTRA',type:'secret_text'})],['target variable drift',o=>o.observed.target.resources.bindings.find(b=>b.type==='plain_text').text='other'],['target service drift',o=>o.observed.target.resources.bindings.find(b=>b.type==='service').entrypoint='Wrong'],['caller retarget',o=>o.observed.caller.resources.bindings[0].service='pino-team-os'],['caller extra authority',o=>o.observed.caller.resources.bindings.push({name:'EXTRA',type:'secret_text'})],['target preview',o=>o.observed.targetPreview.previews_enabled=true],['caller preview',o=>o.observed.callerPreview.enabled=true],['private custom domain',o=>o.observed.domains.push({hostname:'other.invalid',service:o.prepared.names.callerName})],['private zone route',o=>o.observed.routes.push({script:o.prepared.names.name,pattern:'other.invalid/*'})],['target marker drift',o=>o.observed.target.annotations['workers/message']='foreign'],['caller marker drift',o=>o.observed.caller.annotations['workers/message']='foreign'],['partial traffic',o=>o.observed.callerDeployment.versions[0].percentage=1],['candidate reused as private',o=>{o.observed.target.id=o.candidateReceipt.version;o.observed.targetDeployment.versions[0].version_id=o.candidateReceipt.version;} ]])test('provider observation rejects '+label,()=>{const o=fixture().observe();change(o);assert.throws(()=>assertPrivateProviderObservation(o));});

test('provider binding inventory order cannot change the exact private config',()=>{const f=fixture(),first=f.prepare();f.version.resources.bindings.reverse();assert.deepEqual(f.prepare(),first);});
