
/** PAP-2724: pure, testable M12 disposable-cohort lifecycle controller.
 * No network or credentials. Provider adapters and protected admission remain separate.
 * An injected simulated observation is NEVER a hosted receipt or release authority. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sha=/^[a-f0-9]{64}$/;
const prefix='pino-qa-m12-';
const types={d1:'d1',media:'r2',staffDocs:'r2',memberMedia:'r2',core:'worker',team:'worker',caller:'worker'};
const order=Object.keys(types);
const deps={d1:[],media:[],staffDocs:[],memberMedia:[],core:['d1','media','staffDocs','memberMedia'],team:['core'],caller:['team']};
const terminal=new Set(['ABSENT','NOT_APPLIED','REMOVED','UNARMED']);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function exactResources(plan){
 assert.equal(plan.kind,'PAP2724_GREENFIELD_HOSTED_TOPOLOGY_DRAFT');
 assert.equal(plan.scope,'ho-bo-tos-mvp-v1');
 assert.match(plan.runId,/^[1-9][0-9]{0,14}$/);
 assert.equal(plan.syntheticOnly,true);assert.equal(plan.liveData,false);assert.equal(plan.publicIngress,false);
 assert.equal(plan.hostedAuthorized,false);assert.equal(plan.releaseAuthorized,false);assert.equal(plan.sendable,false);
 const suffix={d1:'d1',media:'media',staffDocs:'staff-docs',memberMedia:'member-media',core:'core',team:'team',caller:'caller'};
 const names=Object.fromEntries(order.map(k=>[k,prefix+plan.runId+'-'+suffix[k]]));
 assert.deepEqual(plan.resourceNames,names);assert.deepEqual(plan.createBudget,{workers:3,d1:1,r2:3});
 assert.deepEqual(plan.cleanupOrder,[...order].reverse().map(k=>names[k]));
 for(const k of ['core','team','caller']){
  const c=plan.configs[k];assert.equal(c.name,names[k]);assert.equal(c.workers_dev,false);assert.equal(c.preview_urls,false);assert.equal(c.keep_vars,false);
  for(const f of ['routes','route','triggers','send_email','env'])assert.ok(!Object.hasOwn(c,f));
  for(const b of c.services??[])assert.ok(b.service===names.core||b.service===names.team);
 }
 assert.equal(plan.configs.team.services.length,12);assert.ok(plan.configs.team.services.every(b=>b.service===names.core));
 assert.deepEqual(plan.configs.caller.services,[{binding:'TARGET',service:names.team}]);
 assert.deepEqual(plan.configs.core.d1_databases,[{binding:'DB',database_name:names.d1,database_id:null}]);
 assert.deepEqual(plan.configs.core.r2_buckets.map(b=>b.bucket_name),[names.media,names.staffDocs,names.memberMedia]);
 assert.equal(plan.configs.team.vars.PAP2715_HO_PRODUCTION_COMPATIBILITY,'disabled');
 assert.ok(!Object.hasOwn(plan.configs.team.vars,'PAP2715_CORE_COMPATIBILITY_TREE')&&!Object.hasOwn(plan.configs.team.vars,'PAP2715_HO_PRODUCTION_FOUNDER_ID'));
 return order.map(key=>({key,type:types[key],name:names[key],dependsOn:deps[key]}));
}
function owned(spec,o){
 assert.ok(o&&o.kind==='OWNED');assert.equal(o.name,spec.name);assert.equal(o.type,spec.type);
 assert.equal(typeof o.providerKey,'string');assert.ok(o.providerKey.length>0&&o.providerKey.length<=128);
 assert.match(o.creationFingerprint,sha);assert.match(o.readbackSha256,sha);
 return {kind:'OWNED',name:o.name,type:o.type,providerKey:o.providerKey,creationFingerprint:o.creationFingerprint,readbackSha256:o.readbackSha256};
}
function sameIdentity(a,b){return a.name===b.name&&a.type===b.type&&a.providerKey===b.providerKey&&a.creationFingerprint===b.creationFingerprint}
function observedAbsent(spec,o){assert.ok(o&&o.kind==='ABSENT');assert.equal(o.name,spec.name);assert.equal(o.type,spec.type);assert.match(o.readbackSha256,sha);return true;}
function normBaseline(x){assert.ok(x&&x.kind==='SIMULATED_PERIMETER');assert.match(x.servingPinsSha256,sha);assert.match(x.perimeterSha256,sha);return {servingPinsSha256:x.servingPinsSha256,perimeterSha256:x.perimeterSha256};}
export async function simulateGreenfieldLifecycle({plan,adapter,record}){
 const specs=exactResources(plan);assert.equal(adapter.kind,'LOCAL_FAULT_INJECTION_ADAPTER');assert.equal(typeof record,'function');
 const planHash=hash(plan),state=new Map(specs.map(s=>[s.key,{status:'UNARMED',spec:s,owned:null,createAttempts:0,deleteAttempts:0}]));
 let sequence=0,failed=null,cleanupFailure=false,observations=null,baseline;
 const note=async(stage,extra={})=>record({kind:'LOCAL_M12_LIFECYCLE_JOURNAL',sequence:++sequence,stage,planHash,runId:plan.runId,...extra,providerMutation:false,hostedAuthorized:false,releaseAuthorized:false});
 const samePerimeter=async()=>{assert.deepEqual(normBaseline(await adapter.readPerimeter()),baseline,'perimeter drift');};
 const auth=async kind=>{const a=await adapter.readAuthority(kind);assert.deepEqual(a,{kind:'SIMULATED_ADMISSION',purpose:kind,runId:plan.runId,planHash},'admission drift');};
 const inspect=async s=>adapter.observe(s);
 const mark=async(s,stage,extra={})=>note(stage,{key:s.key,name:s.name,type:s.type,...extra});
 const fail=(stage)=>{failed??=stage};
 const verifyEvidence=async()=>{
  const e=await adapter.observeNativeAndAssets();
  assert.equal(e.kind,'SIMULATED_NATIVE_AND_ASSET_OBSERVATION');assert.equal(e.roles,3);assert.equal(e.assets,297);
  assert.equal(e.roleAndCenterDenials,true);assert.equal(e.sessionRevocation,true);assert.equal(e.businessActionQualification,'NOT_RUN');
  return e;
 };
 try{
  await auth('CREATE');await auth('CLEANUP');baseline=normBaseline(await adapter.readPerimeter());
  for(const s of specs)observedAbsent(s,await inspect(s));
  await note('LIFECYCLE_ARMED');
  for(const s of specs){
   const r=state.get(s.key);assert.ok(s.dependsOn.every(k=>state.get(k).status==='OWNED'));
   await auth('CREATE');await auth('CLEANUP');await samePerimeter();observedAbsent(s,await inspect(s));
   await mark(s,'CREATE_ARMED');r.status='CREATE_ARMED';r.createAttempts++;
   let returned,threw=false;
   try{returned=owned(s,await adapter.create(s));}catch{threw=true;}
   // A native success result is not sufficient; read back exact identity.
   // A lost response must not be inferred as ownership from a name alone.
   try{
    const live=await inspect(s);
    if(live.kind==='ABSENT'){observedAbsent(s,live);r.status='NOT_APPLIED';fail('CREATE_NOT_APPLIED');break;}
    if(live.kind==='OWNED'){
     const current=owned(s,live);
     if(returned&&sameIdentity(current,returned)){r.owned=current;r.status='OWNED';await mark(s,'CREATE_OBSERVED',{providerKey:current.providerKey,creationFingerprint:current.creationFingerprint});}
     else{r.status='UNKNOWN';fail('CREATE_EFFECT_UNKNOWN');break;}
    }else{r.status='UNKNOWN';fail('CREATE_EFFECT_UNKNOWN');break;}
   }catch{if(!r.owned)r.status='UNKNOWN';fail('CREATE_READBACK_OR_JOURNAL');break;}
   if(threw){fail('CREATE_RESPONSE_LOST');break;}
  }
  if(!failed&&specs.every(s=>state.get(s.key).status==='OWNED')){
   await auth('CREATE');await samePerimeter();observations=await verifyEvidence();await samePerimeter();
  }
 }catch{fail('PRECHECK_OR_LIFECYCLE_FAILED');}
 // Cleanup follows dependencies; no retry, force, or name-only deletion.
 // If authority changes, known resources are retained with explicit unresolved status.
 for(const s of [...specs].reverse()){
  const r=state.get(s.key);if(r.status!=='OWNED')continue;
  const dependent=specs.some(x=>x.dependsOn.includes(s.key)&&!terminal.has(state.get(x.key).status));
  if(dependent){cleanupFailure=true;await mark(s,'CLEANUP_BLOCKED_DEPENDENT').catch(()=>{});continue;}
  try{
   await auth('CLEANUP');const live=await inspect(s);
   if(live.kind==='ABSENT'){observedAbsent(s,live);r.status='REMOVED';await mark(s,'ALREADY_ABSENT');continue;}
   const now=owned(s,live);assert.ok(sameIdentity(r.owned,now),'ownership drift');
   await mark(s,'DELETE_ARMED',{providerKey:now.providerKey,creationFingerprint:now.creationFingerprint});r.status='DELETE_ARMED';r.deleteAttempts++;
   try{await adapter.remove(s,now);}catch{/* observe, never retry */}
   const back=await inspect(s);observedAbsent(s,back);r.status='REMOVED';await mark(s,'DELETE_OBSERVED');
  }catch{cleanupFailure=true;if(r.status==='DELETE_ARMED')r.status='UNKNOWN_DELETE';await mark(s,'CLEANUP_UNRESOLVED').catch(()=>{});}
 }
 if([...state.values()].some(r=>!terminal.has(r.status)))cleanupFailure=true;
 let finalPerimeter=false,finalAbsence=false;
 try{await samePerimeter();finalPerimeter=true;for(const s of specs)observedAbsent(s,await inspect(s));finalAbsence=true;}catch{cleanupFailure=true;}
 const states=Object.fromEntries([...state].map(([k,r])=>[k,{status:r.status,createAttempts:r.createAttempts,deleteAttempts:r.deleteAttempts}]));
 const result={kind:'PAP2724_GREENFIELD_LIFECYCLE_SIMULATION',outcome:!failed&&!cleanupFailure&&observations&&finalPerimeter&&finalAbsence?'SIMULATION_PASS':'HOLD',failure:failed,cleanupFailure,finalPerimeter,finalAbsence,states,observations,planHash,localSimulationOnly:true,providerMutation:false,hostedAuthorized:false,productionAcceptance:false,releaseAuthorized:false};
 try{await note('LIFECYCLE_TERMINAL',{outcome:result.outcome});}catch{result.outcome='HOLD';result.failure??='TERMINAL_JOURNAL_FAILED';}
 return result;
}
