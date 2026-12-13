
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createM12ProviderReadFence,createM12AccountPolicyReader} from './team-m12-greenfield-provider-read-fence.mjs';
import {credentialPolicyDraft} from './team-m12-greenfield-credential-admission.mjs';
const draft=credentialPolicyDraft(),plan=JSON.parse(readFileSync(new URL('./fixtures/pap2724-greenfield-topology-draft.json',import.meta.url))),inputBytes=readFileSync(new URL('./fixtures/pap2724-greenfield-input-draft.json',import.meta.url)),input=JSON.parse(inputBytes);
const hash=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex'),base='/client/v4/accounts/'+draft.accountId,wb=base+'/workers/scripts';
const pins={'pino-core':input.core,'pino-team-os':input.teamPredecessor,'pino-access-evaluator':input.evaluator};
const env={GITHUB_REPOSITORY:'vmtct/pino-team-os',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'issues',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:plan.runId,GITHUB_ACTOR:'vmtct',GITHUB_TRIGGERING_ACTOR:'vmtct',PINO_M12_PROTECTED_ENVIRONMENT:'g5-team-private-rehearsal',[draft.lanes.read.secret]:'synthetic-local-only-reader'};
const ok=result=>Response.json({success:true,errors:[],result});
function fixture(){
 const scriptList=Object.keys(pins).map((id,i)=>({id,tag:String(i+1).repeat(32),deployment_id:pins[id].deployment}));
 const domains=['bo.pinohouse.art','tos.pinohouse.art'].map(hostname=>({hostname,service:'pino-team-os',environment:'production'}));
 const bindings={'pino-core':[{name:'PINO_GREENFIELD_INGRESS_MODE',type:'plain_text',text:'OPEN'}],'pino-team-os':[],'pino-access-evaluator':[]};const trace=[];
 const f=createM12ProviderReadFence({plan,inputBytes,env,fetchImpl:async(url,o)=>{
  assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,'Bearer '+env[draft.lanes.read.secret]);const p=new URL(url).pathname;trace.push(p);
  if(p===wb)return ok(scriptList);if(p===base+'/workers/domains')return ok(domains);if(p.endsWith('/workers/routes'))return ok([]);
  const [name,...parts]=p.slice(wb.length+1).split('/'),x=parts.join('/');const pin=pins[name];
  if(!pin)throw Error('unrecognized');
  if(x==='settings')return ok({bindings:bindings[name]});
  if(x==='deployments')return ok({deployments:[{id:pin.deployment,versions:[{version_id:pin.version,percentage:100}]}]});
  if(x==='subdomain')return ok({enabled:name==='pino-access-evaluator',previews_enabled:false});
  if(x==='versions/'+pin.version)return ok({id:pin.version,resources:{bindings:bindings[name],script_runtime:{compatibility_date:'2026-08-13'}}});
  throw Error('unexpected path');
 }});
 return {f,scriptList,domains,bindings,trace};
}
test('read-only baseline binds exact live serving pins and rejects public disposable ingress',async()=>{const x=fixture(),a=await x.f.readServingBaseline();assert.equal(a.coreVersion,input.core.version);assert.equal(a.productionMutation,false);assert.equal((await x.f.readServingBaseline()).perimeterSha256,a.perimeterSha256);x.domains.push({hostname:'unexpected.example',service:plan.resourceNames.caller,environment:'production'});await assert.rejects(()=>x.f.readServingBaseline());});
test('current and latest binding scan blocks referenced disposable D1',async()=>{const x=fixture(),providerKey='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',args={key:'d1',name:plan.resourceNames.d1,type:'d1',providerKey,runId:plan.runId,planHash:hash(plan)};assert.equal((await x.f.assertNoReferences(args)).observedWorkers,3);x.bindings['pino-team-os'].push({type:'d1',name:'DB',database_id:providerKey});await assert.rejects(()=>x.f.assertNoReferences(args));});
test('previous private run blocks initial all-private absence',async()=>{const x=fixture();x.scriptList.push({id:'pino-qa-m12-999-core',tag:'f'.repeat(32)});await assert.rejects(()=>x.f.assertWorkersAbsent({allPrivate:true}));});
test('separate policy reader proves only Account API Tokens Read, rejects broader access',async()=>{const reader='a'.repeat(32),target='b'.repeat(32),expires='2026-12-14T10:00:00Z';let broad=false;const policy=createM12AccountPolicyReader({token:'synthetic-only-account-policy-reader',now:()=> '2026-12-13T10:00:00Z',fetchImpl:async(url,o)=>{assert.equal(o.method,'GET');const k=url.split('/').at(-1);if(k==='verify')return ok({id:reader,status:'active',expires_on:expires});if(k===reader)return ok({id:reader,status:'active',expires_on:expires,policies:[{effect:'allow',resources:{['com.cloudflare.api.account.'+draft.accountId]:'*'},permission_groups:[{id:broad?'f'.repeat(32):'eb56a6953c034b9d97dd838155666f06'}]}]});assert.equal(k,target);return ok({id:target,name:draft.lanes.read.name,status:'active',policies:[]});}});assert.equal((await policy(target)).id,target);broad=true;await assert.rejects(()=>policy(target));});
