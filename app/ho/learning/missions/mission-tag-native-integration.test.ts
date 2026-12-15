/** PAP-2822 native integration contract tests. In-process synthetic transport only.
 * No browser auth profile, external network, deployed route or persistent writes.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {surfaceSession} from "@/lib/workspace-adapters/session";
import {bindSurface} from "@/lib/workspace-adapters/adapter";
import {TddRegistry} from "@/lib/workspace-schema";
import {missionIntegratedProvider} from "./schema";
import {missionTagNativeAdmission,bindMissionTagNativeReview} from "@/lib/mission-tag-native-review-session";
import {MISSION_TAG_REVIEW_IDS as ids} from "@/lib/mission-tag-association-review";
import {createMissionTagProvider,missionTagDefinition,missionTagQuery,filterMissionTagAdapter} from "./mission-tag-tdd-projection";
import type {BoRecord} from "@/lib/bo-registration";

const uid=(n:number)=>"01900000-0000-7000-8000-"+String(n).padStart(12,"0");
const A=ids[0],B=ids[1],C=uid(77),actor=uid(900),path="01a03c6e-cc58-78f3-aa4f-3e9b3ac2afe2";
const origin="https://ho.staging.pinohouse.art";
const grants=["team.bo.access","catalog.learning.view","learning.mission.manage","global_tag.definition.view"];
const tag=(n:number,key:string,status="ACTIVE")=>({id:uid(n),key,label:key,color:"info",version:1,status});
const F=tag(1,"fixed"),E=tag(2,"elective"),P=tag(3,"practice");
const sig=()=>new AbortController().signal;
const record=(id:string)=>({id,name:"QA test "+id,code:"QA-"+id,level:1,status:"ACTIVE",plsValue:7,paperSize:"A4",pathProgramId:path,pathKeySnapshot:"artchitect",description:null,guideline:null,category:"PINO Afterschool",supplementalUrl:null,version:1});
const paths=[{id:path,code:"artchitect",displayName:"Artchitect",status:"ACTIVE"},...[
 ["pianohouse","PianoHouse"],["little-piner-art","Little Piner Art"],["little-piner-piano","Little Piner Piano"]
].map(([code,displayName],i)=>({id:uid(100+i),code,displayName,status:"ACTIVE"}))];
const json=(data:unknown,status=200)=>Response.json({data},{status});
async function fixture(opts:{empty?:boolean;allowArchivedDetach?:boolean;many?:boolean}={}){
 let actorId=actor,permissionKeys=[...grants],active=opts.empty?[]:[E,F,P],definitions=[...active],pathDirectory=[...paths];
 const records=opts.many?[...Array.from({length:50},(_,i)=>record(uid(200+i))),record(A),record(B),record(C)]:[record(A),record(B),record(C)];
 const seen:{path:string;method:string;credentials:string|undefined}[]=[];
 const transport:typeof fetch=async(input,init)=>{
  const u=new URL(String(input)),method=init?.method??"GET";
  assert.equal(u.origin,origin);
  assert.equal(method,"GET");assert.equal(init?.body,undefined);
  assert.equal(init?.credentials,"same-origin");assert.equal(init?.redirect,"error");
  assert.equal(init?.cache,"no-store");
  const h=new Headers(init?.headers);for(const k of ["authorization","cookie","host","x-pino-surface"])assert.equal(h.has(k),false);
  seen.push({path:u.pathname+u.search,method,credentials:init?.credentials});
  if(u.pathname==="/api/bo/context")return json({surface:"BO",entitled:true,userId:actorId,permissionKeys});
  if(u.pathname==="/api/ho/learning/paths")return json(pathDirectory);
  if(u.pathname==="/api/bo/learning/missions"){const offset=Number(u.searchParams.get("offset")),limit=Number(u.searchParams.get("limit"));assert.equal(limit,50);return json(records.slice(offset,offset+limit))}
  if(/^\/api\/ho\/learning\/missions\/[^/]+\/history$/.test(u.pathname))return json({events:[],nextCursor:null});
  if(/^\/api\/(?:ho|bo)\/learning\/missions\/[^/]+$/.test(u.pathname)){
   const r=records.find(r=>r.id===u.pathname.split("/").at(-1));return r?json(r):json(null,404);
  }
  if(u.pathname==="/api/founder/global-tags/definitions"){
   const offset=Number(u.searchParams.get("offset")),limit=Number(u.searchParams.get("limit"));
   return json({items:active.slice(offset,offset+limit)});
  }
  if(/^\/api\/founder\/global-tags\/definitions\/[^/]+$/.test(u.pathname)){
   const t=definitions.find(t=>t.id===u.pathname.split("/").at(-1));return t?json(t):json(null,404);
  }
  throw Error("Unexpected synthetic transport route "+u.pathname);
 };
 const admission=missionTagNativeAdmission({environment:"staging",host:new URL(origin).hostname,flag:"1",mediaReviewActive:false,actor:{userId:actor,entitled:true,permissionKeys:grants},emptyAssociationBaseline:ids,allowArchivedDetach:opts.allowArchivedDetach})!;
 const session=surfaceSession("HO",origin,transport);
 const review=bindMissionTagNativeReview(admission,session,transport);
 const projection=createMissionTagProvider(missionIntegratedProvider,review,session.context.authorize);
 const adapter=await bindSurface(session,{registry:new TddRegistry(),definition:missionTagDefinition,provider:projection.provider},sig());
 return {adapter,review,projection,seen,records,revoke:(key:string)=>{permissionKeys=permissionKeys.filter(k=>k!==key)},actor:(id:string)=>{actorId=id},
  version:(id:string,v:number)=>{records.find(r=>r.id===id)!.version=v},archive:(t:typeof F)=>{active=active.filter(x=>x.id!==t.id);definitions=definitions.map(x=>x.id===t.id?{...x,status:"ARCHIVED",version:2}:x)},
  add:(t:typeof F)=>{active=[...active,t].sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);definitions=[...definitions,t]},
  invalidPath:()=>{pathDirectory=pathDirectory.slice(0,3)},dispose:()=>{projection.clear();review.dispose();adapter.dispose()}};
}
const withFixture=async(opts:Parameters<typeof fixture>[0],fn:(f:Awaited<ReturnType<typeof fixture>>)=>Promise<void>)=>{const f=await fixture(opts);try{await fn(f)}finally{f.dispose()}};
test("PAP-2822 full native session and canonical provider bind actual schema and distinct unknown values",async()=>withFixture({},async f=>{
 const list=await f.adapter.list(missionTagQuery,sig());
 assert.equal(list.total,3);assert.deepEqual(list.versions,{[A]:"1",[B]:"1",[C]:"1"});
 assert.deepEqual(list.rows.map(r=>r.tagIds),[[],[],null]);assert.equal(f.adapter.mutation,undefined);
 assert.ok(list.rows.every(r=>r.path==="Artchitect"&&r.plsValue===7&&r.status==="ACTIVE"));
 assert.ok(f.projection.snapshotFor(list.rows[0] as BoRecord));assert.equal(f.projection.snapshotFor(list.rows[2] as BoRecord),null);
 assert.ok(f.seen.some(r=>r.path==="/api/ho/learning/missions/"+A));
 assert.ok(!f.seen.some(r=>r.path==="/api/ho/learning/missions/"+C));
}));
test("PAP-2822 full native ephemeral save, list/detail and filter parity; Core metadata unchanged",async()=>withFixture({},async f=>{
 const captured=await f.review.read(A,sig()),before=structuredClone(f.records);
 const s=await f.review.save(captured,[F.id],uid(800),sig());assert.equal(s.status,"saved");
 const detail=await f.adapter.detail(A,sig());assert.deepEqual(detail?.row.tagIds,[F.id]);assert.equal(detail?.version,"1");
 const list=await filterMissionTagAdapter(f.adapter,[F.id]).list(missionTagQuery,sig());
 assert.deepEqual(list.rows.map(r=>r.id),[A]);assert.equal(list.total,1);assert.deepEqual(list.versions,{[A]:"1"});
 assert.deepEqual(f.records,before);assert.ok(f.seen.every(x=>x.method==="GET"));
}));
test("PAP-2822 full native history remains Core-backed, never ephemeral receipt history",async()=>withFixture({},async f=>{
 await f.review.save(await f.review.read(A,sig()),[F.id],uid(801),sig());
 const result=await f.adapter.history(f.adapter.subject(A),sig());
 assert.deepEqual(result,{status:"authorized",events:[],nextCursor:null});
 assert.ok(f.seen.some(r=>r.path==="/api/ho/learning/missions/"+A+"/history?limit=20"));
}));
test("PAP-2822 full native registry empty is empty; no fallback or unknown attach",async()=>withFixture({empty:true},async f=>{
 assert.deepEqual(await f.review.choices(sig()),[]);
 assert.deepEqual((await f.adapter.list(missionTagQuery,sig())).rows.map(r=>r.tagIds),[[],[],null]);
 assert.equal((await f.review.save(await f.review.read(A,sig()),[F.id],uid(802),sig())).status,"error");
}));
test("PAP-2822 full native registry refresh allows new dynamic definition without source change",async()=>withFixture({},async f=>{
 const fresh=tag(8,"zz-new-dynamic");f.add(fresh);
 assert.ok((await f.review.choices(sig())).some(t=>t.id===fresh.id));
 assert.equal((await f.review.save(await f.review.read(B,sig()),[fresh.id],uid(803),sig())).status,"saved");
 assert.deepEqual((await f.adapter.detail(B,sig()))?.row.tagIds,[fresh.id]);
}));
test("PAP-2822 full native permission revoke and actor change prevent stale reads/saves",async()=>{
 await withFixture({},async f=>{
  const old=await f.review.read(A,sig());f.revoke("learning.mission.manage");
  assert.equal((await f.review.save(old,[F.id],uid(804),sig())).status,"denied");
  assert.equal((await f.review.read(A,sig())).reviewRevision,0);
  f.revoke("global_tag.definition.view");await assert.rejects(f.adapter.list(missionTagQuery,sig()));
 });
 await withFixture({},async f=>{const old=await f.review.read(A,sig());f.actor(uid(901));assert.equal((await f.review.save(old,[F.id],uid(805),sig())).status,"denied");await assert.rejects(f.adapter.detail(A,sig()))});
});
test("PAP-2822 full native Core version drift hides stale association rather than inferring empty",async()=>withFixture({},async f=>{
 await f.review.save(await f.review.read(A,sig()),[F.id],uid(806),sig());f.version(A,2);
 const result=await f.adapter.detail(A,sig());assert.equal(result?.version,"2");assert.equal(result?.row.tagIds,null);
 assert.equal(f.projection.snapshotFor(result!.row as BoRecord),null);
}));
test("PAP-2822 full native archived definition detail retained; default-deny and explicitly admitted detach",async()=>{
 for(const allow of [false,true])await withFixture({allowArchivedDetach:allow},async f=>{
  assert.equal((await f.review.save(await f.review.read(A,sig()),[P.id],uid(807),sig())).status,"saved");
  f.archive(P);const s=await f.review.read(A,sig());assert.equal(s.tags[0]?.status,"ARCHIVED");
  assert.equal((await f.review.save(s,[],uid(808),sig())).status,allow?"saved":"denied");
  assert.ok(f.seen.some(r=>r.path==="/api/founder/global-tags/definitions/"+P.id));
 });
});
test("PAP-2822 full native multi-page catalogue filters verified associations after complete read",async()=>withFixture({many:true},async f=>{
 await f.review.save(await f.review.read(B,sig()),[E.id],uid(809),sig());
 const list=await filterMissionTagAdapter(f.adapter,[E.id]).list({...missionTagQuery,page:1,pageSize:8},sig());
 assert.equal(list.total,1);assert.deepEqual(list.rows.map(r=>r.id),[B]);
 assert.ok(f.seen.some(r=>r.path==="/api/bo/learning/missions?limit=50&offset=50"));
}));
test("PAP-2822 full native canonical path source invalid fails closed, no inferred metadata",async()=>withFixture({},async f=>{
 f.invalidPath();await assert.rejects(f.adapter.list(missionTagQuery,sig()));
}));
