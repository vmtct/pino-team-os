
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {prepareM12NativeSmoke} from './team-m12-greenfield-native-smoke.mjs';
const inputBytes=readFileSync(new URL('./fixtures/pap2724-greenfield-input-draft.json',import.meta.url));
const h=b=>createHash('sha256').update(b).digest('hex');
assert.equal(h(inputBytes),'b2c573ed14a2405b228381bd02ca5e17b4c02f19949ca83e25f2b6887e7237fa');
const id=n=>'019d0000-0001-7000-8000-'+String(n).padStart(12,'0');
const identities={founder:{email:'qa-pap2724-founder@example.invalid',userId:id(1),staffMemberId:null},manager:{email:'qa-pap2724-manager@example.invalid',userId:id(2),staffMemberId:id(3)},staff:{email:'qa-pap2724-staff@example.invalid',userId:id(4),staffMemberId:id(5)}};
const args={inputBytes,identities,centerId:id(6),foreignCenterId:id(7)};
const p=prepareM12NativeSmoke(args);
assert.equal(p.kind,'M12_GREENFIELD_NATIVE_SMOKE_PLAN');assert.equal(p.sourceOnly,true);assert.equal(p.hostedAuthorized,false);assert.equal(p.releaseAuthorized,false);
assert.equal(Object.keys(p.assets).length,297);assert.equal(Object.values(p.policy).filter(x=>x.asset).length,297);
assert.equal(Object.values(p.policy).filter(x=>x.method==='POST'&&x.email).length,3);
assert.ok(!Object.values(p.policy).some(x=>x.url.includes('/api/ho/billing/product-plans')||x.url.includes('/api/ho/learning-spaces')||x.url.includes('/api/ho/staff/create')));
assert.throws(()=>prepareM12NativeSmoke({...args,inputBytes:Buffer.from('{}')}));
assert.throws(()=>prepareM12NativeSmoke({...args,foreignCenterId:args.centerId}));
assert.throws(()=>prepareM12NativeSmoke({...args,identities:{...identities,staff:{...identities.staff,userId:identities.manager.userId}}}));
assert.throws(()=>prepareM12NativeSmoke({...args,identities:{...identities,founder:{...identities.founder,email:'founder@pinohouse.art'}}}));
const mod=await import('data:text/javascript;base64,'+Buffer.from(p.source).toString('base64'));
let forwarded=0;const env={TARGET:{async fetch(){forwarded++;return new Response('TEST_ONLY',{status:200})}}};
const g='https://bo.pinohouse.art/__pino_m12_greenfield_native_smoke/';
const denied=[
 new Request('https://ho.pinohouse.art/__pino_m12_greenfield_native_smoke/anon-status-founder'),
 new Request(g+'unknown'),
 new Request(g+'anon-status-founder?x=1'),
 new Request(g+'anon-status-founder',{method:'POST'}),
 new Request(g+'anon-status-founder',{headers:{cookie:'pino_staff_password_session=test'}}),
 new Request(g+'status-founder'),
 new Request(g+'anon-status-founder',{headers:{authorization:'Bearer test'}}),
 new Request(g+'login-founder',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'not-qa@example.invalid',password:'test-only'})}),
 new Request(g+'login-founder',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:identities.founder.email,password:'test-only',extra:true})}),
 new Request(g+'login-founder',{method:'POST',headers:{'content-type':'text/plain'},body:'test'})
];
for(const req of denied){const r=await mod.default.fetch(req,env);assert.equal(r.status,404)}
assert.equal(forwarded,0);
assert.equal((await mod.default.fetch(new Request(g+'anon-status-founder'),env)).status,200);
assert.equal(forwarded,1);
const result={kind:'PAP2724_GREENFIELD_PRIVATE_CALLER_SOURCE_REGRESSION',inputSha256:h(inputBytes),callerTemplateSha256:h(p.source),boundedOperations:Object.keys(p.policy).length,assets:297,syntheticNegativeChecks:denied.length+4,positiveStubChecks:1,localTemplateOnly:true,hostedAuthorized:false,providerQualification:false,releaseAuthorized:false};
console.log(JSON.stringify(result,null,2));
