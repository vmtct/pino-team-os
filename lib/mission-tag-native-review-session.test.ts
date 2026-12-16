import test from "node:test";
import assert from "node:assert/strict";
import {missionTagNativeAdmission as admit,bindMissionTagNativeReview as bind} from "./mission-tag-native-review-session";
import {MISSION_TAG_REVIEW_IDS as ids} from "./mission-tag-association-review";
const uid=(n:number)=>"01900000-0000-7000-8000-"+String(n).padStart(12,"0");
const actorId=uid(99),path="01a03c6e-cc58-78f3-aa4f-3e9b3ac2afe2",host="ho.staging.pinohouse.art",origin="https://"+host;
const permissions=["team.bo.access","catalog.learning.view","learning.mission.manage","global_tag.definition.view"];
const input={environment:"staging",host,flag:"1",mediaReviewActive:false,actor:{userId:actorId,entitled:true,permissionKeys:permissions},emptyAssociationBaseline:ids};
const signal=()=>new AbortController().signal;
const tag={id:uid(1),key:"fixed",label:"Fixed",status:"ACTIVE",color:"info",version:1};
const res=(data:unknown,status=200)=>Response.json({data},{status});
function fixture(opts:{tags?:unknown[],status?:number,allowArchivedDetach?:boolean}={}){
 let actor=actorId,grants=[...permissions],disposed=false,registryCalls=0,missionCalls=0,refreshCalls=0;
 const seen:{url:string;method?:string;credentials?:string;cache?:string;redirect?:string;body?:unknown}[]=[];
 let list=opts.tags??[tag],missionVersion=1;
 const session={origin,scope:{surface:"HO" as const},context:{authorize:(k:string)=>!disposed&&grants.includes(k)},refresh:async()=>{refreshCalls++;if(disposed)throw Error("disposed");return {userId:actor,permissionKeys:grants}},
 transport:((u:RequestInfo|URL,o?:RequestInit)=>{missionCalls++;assert.ok(String(u).startsWith("/api/ho/learning/missions/"));assert.equal(o?.method,"GET");return Promise.resolve(res({id:String(u).split("/").pop(),pathProgramId:path,status:"ACTIVE",version:missionVersion}))}) as typeof fetch,dispose:()=>{disposed=true}};
 const fetcher=((u:RequestInfo|URL,o?:RequestInit)=>{registryCalls++;seen.push({url:String(u),method:o?.method,credentials:o?.credentials,cache:o?.cache,redirect:o?.redirect,body:o?.body});return Promise.resolve(res({items:list},opts.status??200))}) as typeof fetch;
 const a=admit({...input,allowArchivedDetach:opts.allowArchivedDetach})!;
 const api=bind(a,session,fetcher);
 return {api,session,fetcher,seen,actor:(v:string)=>{actor=v},revoke:(k:string)=>{grants=grants.filter(p=>p!==k)},registry:(x:unknown[])=>{list=x},version:(n:number)=>{missionVersion=n},counts:()=>({registryCalls,missionCalls,refreshCalls,disposed})};
}
test("server admission requires exact Staging HO flag, actor, permission and fixture baseline",()=>{assert.ok(admit(input));for(const i of [{...input,environment:"production"},{...input,host:"bo.staging.pinohouse.art"},{...input,flag:undefined},{...input,mediaReviewActive:true},{...input,actor:{...input.actor,entitled:false}},{...input,actor:{...input.actor,userId:"bad"}},{...input,actor:{...input.actor,permissionKeys:permissions.slice(0,-1)}},{...input,emptyAssociationBaseline:[ids[0],ids[0]]}])assert.equal(admit(i),null)});
test("archived detach is default-deny explicit admission only",()=>{assert.equal(admit(input)?.allowArchivedDetach,false);assert.equal(admit({...input,allowArchivedDetach:true})?.allowArchivedDetach,true)});
test("native session origin and surface cannot be substituted",()=>{const f=fixture();for(const s of [{...f.session,origin:"https://ho.pinohouse.art"},{...f.session,scope:{surface:"BO" as const}}])assert.throws(()=>bind(admit(input)!,s,f.fetcher));assert.equal(f.counts().registryCalls,0)});
test("actual authorized native GET endpoints only; no credentials copied or body",async()=>{const f=fixture();const snap=await f.api.read(ids[0],signal());assert.equal(snap.coreVersion,1);assert.deepEqual(snap.tags,[]);assert.ok(f.counts().missionCalls>=2);assert.deepEqual(f.seen[0],{url:origin+"/api/founder/global-tags/definitions?limit=100&offset=0",method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",body:undefined})});
test("empty real registry remains empty",async()=>{const f=fixture({tags:[]});assert.deepEqual(await f.api.choices(signal()),[]);const r=await f.api.read(ids[0],signal());assert.equal((await f.api.save(r,[tag.id],uid(8),signal())).status,"error")});
test("native registry response status is not masked as empty",async()=>{const f=fixture({status:403});await assert.rejects(f.api.choices(signal()));assert.equal(f.counts().registryCalls,1)});
test("actor change blocks before record or registry transport",async()=>{const f=fixture();f.actor(uid(70));await assert.rejects(f.api.read(ids[0],signal()));assert.equal(f.counts().registryCalls,0);assert.equal(f.counts().missionCalls,0)});
test("fresh permission revocation blocks save without persistence",async()=>{const f=fixture(),r=await f.api.read(ids[0],signal());f.revoke("learning.mission.manage");assert.equal((await f.api.save(r,[tag.id],uid(8),signal())).status,"denied");assert.equal((await f.api.read(ids[0],signal())).reviewRevision,0)});
test("only QA ids may dispatch mission reads",async()=>{const f=fixture();await assert.rejects(f.api.read(uid(25),signal()));assert.equal(f.counts().missionCalls,0)});
test("core version drift fails simulated CAS without modifying record",async()=>{const f=fixture(),r=await f.api.read(ids[0],signal());f.version(2);assert.equal((await f.api.save(r,[tag.id],uid(8),signal())).status,"conflict")});
test("successful save remains ephemeral; actual transport remains GET-only",async()=>{const f=fixture(),r=await f.api.read(ids[0],signal());const result=await f.api.save(r,[tag.id],uid(8),signal());assert.equal(result.status,"saved");assert.equal((await f.api.read(ids[0],signal())).coreVersion,1);assert.ok(f.seen.every(x=>x.method==="GET"&&x.body===undefined));const g=fixture();assert.deepEqual((await g.api.read(ids[0],signal())).tags,[])});
test("dispose clears session and review state",async()=>{const f=fixture();f.api.dispose();assert.equal(f.counts().disposed,true);await assert.rejects(f.api.read(ids[0],signal()))});

test("durable HO tag approval reaches Core once and verifies the new native version",async()=>{
 const f=fixture();
 const route=origin+"/api/ho/learning/missions/"+ids[0]+"/tags";
 let currentVersion=1;
 let currentTags:unknown[]=[];
 let mutations=0;
 const transport:typeof fetch=async (url,options)=>{
  assert.equal(String(url),route);
  assert.equal(options?.credentials,"same-origin");
  if(options?.method==="GET")return res({version:currentVersion,tags:currentTags});
  assert.equal(options?.method,"PUT");
  assert.equal(new Headers(options?.headers).get("idempotency-key"),uid(8));
  assert.deepEqual(JSON.parse(String(options?.body)),{expectedVersion:1,tagIds:[tag.id]});
  mutations++;
  currentVersion++;
  currentTags=[tag];
  f.version(currentVersion);
  return res({snapshot:{record:{kind:"learning_mission",id:ids[0]},version:2,tagIds:[tag.id]},replayed:false});
 };
 const api=bind(admit(input)!,f.session,transport,true);
 const before=await api.read(ids[0],signal());
 assert.equal(before.mode,"DURABLE_MISSION_ASSOCIATION");
 assert.deepEqual(before.tags,[]);
 assert.deepEqual(await api.save(before,[tag.id],uid(8),signal(),()=>true),
  {status:"saved",value:[tag.id],coreVersion:2,reviewRevision:2,replayed:false});
 assert.equal(mutations,1);
 const after=await api.read(ids[0],signal());
 assert.deepEqual(after.tags,[tag]);
 f.revoke("learning.mission.manage");
 assert.equal((await api.save(after,[],uid(8),signal(),()=>true)).status,"denied");
 assert.equal(mutations,1);
 api.dispose();
});
