
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {credentialPolicyDraft,expectedCredentialPolicies} from './team-m12-greenfield-credential-admission.mjs';
import {credentialReviewBody,readM12CredentialReview} from './team-m12-greenfield-protected-credential-review.mjs';
const draft=credentialPolicyDraft(),repo='vmtct/pino-team-os',head='a'.repeat(40),runId='999999999999991',title='Team M12 Greenfield protected credential review';
const now=()=> '2026-12-13T11:30:00Z',issued='2026-12-13T11:00:00Z',short='2026-12-13T17:00:00Z',long='2026-12-14T17:00:00Z';
function setup(mode='ok'){
 const env={GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'issues',GITHUB_RUN_ATTEMPT:'1',GITHUB_ACTOR:'vmtct',GITHUB_TRIGGERING_ACTOR:'vmtct',PINO_M12_PROTECTED_ENVIRONMENT:'g5-team-private-rehearsal',GITHUB_SHA:head,GITHUB_RUN_ID:runId,GH_TOKEN:'fixture-native-gh-read-only-token',PINO_M12_ACCOUNT_POLICY_READER_TOKEN:'fixture-native-policy-read-only-token'};
 const creds={},byId={};for(const [i,k] of ['read','create','cleanup'].entries()){
  const id=String(i+1).repeat(32),token='fixture-native-cloud-token-'+k;env[draft.lanes[k].secret]=token;
  const p={id,name:draft.lanes[k].name,status:'active',issued_on:issued,expires_on:k==='create'?short:long,policies:expectedCredentialPolicies(k)};
  creds[token]=p;byId[id]=p;
 }
 const policy={id:'f'.repeat(32),name:'pino-m12-policy-reader',status:'active',expires_on:long,policies:[{effect:'allow',resources:{['com.cloudflare.api.account.'+draft.accountId]:'*'},permission_groups:[{id:'eb56a6953c034b9d97dd838155666f06'}]}]};
 creds[env.PINO_M12_ACCOUNT_POLICY_READER_TOKEN]=policy;byId[policy.id]=policy;
 const issue={number:9999,title,user:{login:'vmtct'},state:'open',body:credentialReviewBody(head)},event={action:'opened',repository:{id:1330753990,full_name:repo},sender:{login:'vmtct'},issue:structuredClone(issue)};
 const run={id:Number(runId),repository:{full_name:repo},head_repository:{full_name:repo},run_attempt:1,event:'issues',status:'in_progress',head_branch:'main',head_sha:head,path:'.github/workflows/team-wave-qualified-private-rehearsal.yml',actor:{login:'vmtct'},triggering_actor:{login:'vmtct'},display_title:title+' #'+issue.number+' @ '+head};
 const approvals=[{state:'approved',user:{login:'vmtct'},environments:[{id:30147725143,name:'g5-team-private-rehearsal'}]}],trace=[];
 if(mode==='no-review')approvals.length=0;
 if(mode==='bad-ttl')byId['2'.repeat(32)].expires_on=long;
 if(mode==='bad-policy-reader')policy.policies[0].permission_groups.push({id:'a'.repeat(32)});
 if(mode==='duplicate-token')env[draft.lanes.cleanup.secret]=env[draft.lanes.create.secret];
 const fetchImpl=async(url,opt)=>{
  assert.equal(opt.method,'GET');assert.equal(opt.redirect,'error');const u=new URL(url);trace.push({host:u.hostname,path:u.pathname});
  if(u.hostname==='api.github.com'){
   assert.equal(opt.headers.Authorization,'Bearer '+env.GH_TOKEN);
   if(u.pathname.endsWith('/approvals'))return Response.json(approvals);
   if(u.pathname.endsWith('/git/ref/heads/main'))return Response.json({ref:'refs/heads/main',object:{sha:head}});
   if(u.pathname.endsWith('/issues/9999'))return Response.json(issue);
   if(u.pathname.endsWith('/actions/runs/'+runId))return Response.json(run);
  }
  assert.equal(u.hostname,'api.cloudflare.com');assert.ok(u.pathname.startsWith('/client/v4/accounts/'+draft.accountId+'/tokens/'));
  if(mode==='provider-denied')return new Response(null,{status:403});
  const token=opt.headers.Authorization.slice('Bearer '.length),p=creds[token];assert.ok(p);
  const part=u.pathname.split('/').at(-1);
  if(part!=='verify')assert.equal(token,env.PINO_M12_ACCOUNT_POLICY_READER_TOKEN);
  const value=part==='verify'?{id:p.id,status:p.status,expires_on:p.expires_on}:byId[part];
  return Response.json({success:true,errors:[],result:value});
 };
 return {args:{env,event,checkout:async()=>head,fetchImpl,now},trace};
}
test('native environment review and four independent credentials verified via bounded read-only calls',async()=>{const x=setup();const r=await readM12CredentialReview(x.args);assert.equal(r.status,'PASS');assert.equal(r.independentCredentials,4);assert.equal(r.hostedAuthorized,false);assert.equal(r.releaseAuthorized,false);assert.ok(x.trace.some(t=>t.host==='api.cloudflare.com'));for(const secret of Object.values(x.args.env))if(secret.startsWith('fixture-native-'))assert.ok(!JSON.stringify(r).includes(secret));assert.ok(!JSON.stringify(r).includes('f'.repeat(32)));});
test('no native review or duplicate credential blocks all provider requests',async()=>{for(const mode of ['no-review','duplicate-token']){const x=setup(mode);await assert.rejects(()=>readM12CredentialReview(x.args));assert.ok(x.trace.every(t=>t.host==='api.github.com'));}});
test('policy or TTL drift and provider refusal stop read-only review',async()=>{for(const mode of ['bad-ttl','bad-policy-reader','provider-denied']){const x=setup(mode);await assert.rejects(()=>readM12CredentialReview(x.args));assert.ok(x.trace.some(t=>t.host==='api.cloudflare.com'));}});
