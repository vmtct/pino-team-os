import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createProtectedReleaseBaselineIO} from './team-wave-release-baseline.mjs';
import {RELEASE_REPO} from './team-wave-production-journal.mjs';
const sha='a'.repeat(40),tree='b'.repeat(40),uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const pin=n=>({source:sha,version:uuid(n),deployment:uuid(n+1)});
const env={GITHUB_REPOSITORY:RELEASE_REPO,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'issues',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'13',CF_ACCOUNT_ID:'952c3c8a236f8e4cbcf6ee10b86ad70c',GH_TOKEN:'fixture-team',CORE_RELEASE_GH_TOKEN:'fixture-core',CF_API_TOKEN:'fixture-cf'};
function fixture(){
 const a={source:sha,core:pin(1),evaluator:pin(3)};
 const ca={coreReleaseIssue:'21',coreReleaseRun:'22',evaluatorIssue:'23',evaluatorRun:'24'};
 const f={a,ca,calls:[],fetches:[],exitScript:null,coreResult:'GREENFIELD_CORE_AUTHORITY_VERIFIED: exact current OPEN serving proof; no new release authority',evaluatorResult:{teamSha:sha,evaluatorSha:a.evaluator.source,version:a.evaluator.version,deployment:a.evaluator.deployment}};
 const spawn=(cmd,args,opts)=>{
  f.calls.push({cmd,args,env:opts.env});
  if(cmd==='gh')return {status:0,stdout:'{}'};
  if(cmd==='git'){return {status:0,stdout:args.includes('HEAD')?sha:args.includes('HEAD^{tree}')?tree:''};}
  const script=args[0];if(script===f.exitScript)return {status:1,stdout:''};
  return {status:0,stdout:script.endsWith('assert-team-core-authority.sh')?f.coreResult:script.endsWith('assert-evaluator-provider-authority.sh')?JSON.stringify(f.evaluatorResult):''};
 };
 const fetchImpl=async(url,options)=>{f.fetches.push({url,options});return {ok:true,json:async()=>({success:true,result:{}})};};
 f.create=(patch={})=>createProtectedReleaseBaselineIO({env:{...env,...patch},spawn,fetchImpl,readConfig:()=>readFileSync('wrangler.jsonc','utf8')});
 return f;
}
test('trusted baseline adapter runs canonical exact read authority chain',()=>{
 const f=fixture(),io=f.create();io.canonicalAuthority(f.a,f.ca);
 assert.deepEqual(f.calls.map(c=>c.args),[
  ['scripts/assert-main-validation.sh',RELEASE_REPO,sha],
  ['scripts/assert-team-core-authority.sh','GREENFIELD_OPEN_20261208',sha,f.a.core.deployment,'21','22'],
  ['scripts/assert-evaluator-provider-authority.sh','23','24'],
  ['scripts/assert-no-core-verification-in-flight.sh'],
  ['scripts/assert-no-unresolved-recovery.sh']
 ]);
});
for(const name of ['assert-main-validation.sh','assert-team-core-authority.sh','assert-evaluator-provider-authority.sh','assert-no-core-verification-in-flight.sh','assert-no-unresolved-recovery.sh'])test('baseline adapter denies failed '+name,()=>{const f=fixture();f.exitScript='scripts/'+name;assert.throws(()=>f.create().canonicalAuthority(f.a,f.ca));});
test('baseline adapter rejects stale evaluator source or deployment and noncanonical Core result',()=>{
 for(const mutate of [f=>f.evaluatorResult.teamSha=tree,f=>f.evaluatorResult.deployment=uuid(99),f=>f.coreResult='PASS']){
  const f=fixture();mutate(f);assert.throws(()=>f.create().canonicalAuthority(f.a,f.ca));
 }
});
test('baseline adapter only admits exact protected issue-run environment',()=>{
 for(const patch of [{GITHUB_REPOSITORY:'fork/repo'},{GITHUB_REF:'refs/heads/dev'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_RUN_ID:'0'},{CF_ACCOUNT_ID:'foreign'}])assert.throws(()=>fixture().create(patch));
});
test('baseline GitHub reads and git checkout strip provider credentials',()=>{
 const f=fixture(),io=f.create();io.github('/git/ref/heads/main');io.github('/actions/runs/13');io.github('/issues/42');
 assert.deepEqual(io.checkout(),{head:sha,tree,clean:true});
 assert.ok(f.calls.every(x=>!x.env.CF_API_TOKEN&&!x.env.CORE_RELEASE_GH_TOKEN));
 assert.ok(f.calls.filter(x=>x.cmd==='git').every(x=>!x.env.GH_TOKEN));
 assert.throws(()=>io.github('/issues/42/comments'));assert.throws(()=>io.github('/actions/workflows/x'));
});
test('baseline provider only issues exact GET requests and denies unknown paths',async()=>{
 const f=fixture(),io=f.create(),base='/accounts/'+env.CF_ACCOUNT_ID+'/workers/';
 await io.provider(base+'scripts/pino-team-os/deployments');await io.provider(base+'scripts/pino-team-os/versions/'+uuid(3));
 await io.provider(base+'domains');await io.provider(base+'scripts');
 assert.ok(f.fetches.every(c=>c.options.method==='GET'));
 await assert.rejects(io.provider(base+'scripts/unknown/deployments'));await assert.rejects(io.provider(base+'scripts/pino-team-os/versions/invalid'));
 assert.equal(f.fetches.length,4);
});
test('baseline reader deliberately has no activation or postflight entrypoint',()=>{
 const source=readFileSync('scripts/team-wave-release-baseline.mjs','utf8');
 assert.ok(source.includes('readTrustedCandidateEvidence({authorization:a,io:evidenceIO})'));
 assert.ok(source.includes('assertCandidateProvider({candidate:version,baseline,config'));
 assert.ok(source.includes('promotionAuthorized:false,productionAcceptance:false'));
 assert.doesNotMatch(source,/method:\s*['"](?:POST|PUT|PATCH|DELETE)['"]|executeGuardedTeamWaveRelease\(/);
});

import {providerPerimeterSha256} from './team-wave-provider-perimeter.mjs';
import {readSanitizedProviderEnvelope,makeRehearsalFailureReceipt} from './team-wave-rehearsal-diagnostics.mjs';
test('unordered provider inventory and JSON object key order are semantically stable; real drift is not',()=>{
 const x={domains:[{hostname:'bo.example.invalid',service:'team',meta:{a:1,b:2}},{hostname:'tos.example.invalid',service:'team'}],routes:[{pattern:'a/*',script:'web'},{pattern:'b/*',script:'other'}],preview:{enabled:false,previews_enabled:false}};
 const y={domains:[{service:'team',hostname:'tos.example.invalid'},{meta:{b:2,a:1},service:'team',hostname:'bo.example.invalid'}],routes:[{script:'other',pattern:'b/*'},{script:'web',pattern:'a/*'}],preview:{previews_enabled:false,enabled:false}};
 const before=providerPerimeterSha256(x);assert.equal(providerPerimeterSha256(y),before);
 for(const change of [z=>z.domains[0].service='wrong',z=>z.routes[0].pattern='changed/*',z=>z.preview.enabled=true,z=>z.domains[0].extra=true,z=>z.routes.push({pattern:'new/*',script:'other'})]){
  const z=structuredClone(y);change(z);assert.notEqual(providerPerimeterSha256(z),before);
 }
});
test('safe provider diagnostics report fixed endpoint/status and never response body, message or assertion operands',async()=>{
 for(const [fetch,reason,status] of [[async()=>{throw Error('SECRET_FIXTURE');},'TRANSPORT',null],[async()=>new Response('SECRET_FIXTURE',{status:403}),'HTTP_STATUS',403],[async()=>new Response('SECRET_FIXTURE',{status:200}),'INVALID_JSON',200],[async()=>Response.json({success:false,errors:['SECRET_FIXTURE']}),'PROVIDER_ENVELOPE',200]]){
  try{await readSanitizedProviderEnvelope('TEAM_SUBDOMAIN',fetch);assert.fail('unexpected success');}catch(error){
   const receipt=makeRehearsalFailureReceipt({stage:'BASELINE_RECHECK_FETCH',error,run:'42',source:'a'.repeat(40)});
   assert.deepEqual(receipt.provider,{endpoint:'TEAM_SUBDOMAIN',reason,httpStatus:status});assert.doesNotMatch(JSON.stringify(receipt),/SECRET_FIXTURE/);
  }
 }
 const receipt=makeRehearsalFailureReceipt({stage:'BASELINE_COMPARE',error:Error('SECRET_FIXTURE'),run:'42',source:'a'.repeat(40)});
 assert.equal(receipt.reason,'GUARD_OR_OTHER_FAILURE');assert.doesNotMatch(JSON.stringify(receipt),/SECRET_FIXTURE/);
});
test('canonical guard emits only fixed stage labels on failure',()=>{const f=fixture(),stages=[];f.exitScript='scripts/assert-evaluator-provider-authority.sh';assert.throws(()=>f.create().canonicalAuthority(f.a,f.ca,s=>stages.push(s)));assert.deepEqual(stages,['CANONICAL_MAIN','CANONICAL_CORE','CANONICAL_EVALUATOR']);});
