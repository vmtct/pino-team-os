import test from "node:test";
import assert from "node:assert/strict";
import {createMissionTagAssociationReview as create, MISSION_TAG_REVIEW_IDS as ids,type ReviewScope,type AuthorizedMissionRead} from "./mission-tag-association-review";
import type {MissionRegistryTag} from "./mission-global-tag-registry";
const id=(n:number)=>"01900000-0000-7000-8000-"+String(n).padStart(12,"0");
const A=ids[0],B=ids[1],actor=id(900),path="01a03c6e-cc58-78f3-aa4f-3e9b3ac2afe2";
const sig=()=>new AbortController().signal;
const tag=(n:number,key:string,status:MissionRegistryTag["status"]="ACTIVE"):MissionRegistryTag=>({id:id(n),key,label:key,color:"info",status,version:1});
const F=tag(1,"fixed"),E=tag(2,"elective"),P=tag(3,"practice");
const admission={environment:"staging" as const,enabled:true as const,actorId:actor,emptyAssociationBaseline:ids};
function fixture(){
 let registry:readonly MissionRegistryTag[]=[F,E,P],definitions:readonly MissionRegistryTag[]=[F,E,P];
 let scope:ReviewScope={environment:"staging",surface:"HO",actorId:actor,entitled:true,authorize:()=>true};
 let records:Record<string,AuthorizedMissionRead>={[A]:{id:A,version:1,status:"ACTIVE",pathProgramId:path},[B]:{id:B,version:1,status:"ACTIVE",pathProgramId:path}};
 let detach=false, reads=0;
 const deps={scope:async()=>scope,mission:async(id:string)=>{reads++;return records[id]??null},registry:async()=>registry,
 definition:async(id:string)=>{const x=definitions.find(t=>t.id===id);if(!x)throw Error("missing definition");return x},
 canDetachArchived:()=>detach};
 const api=create(admission,deps);
 return {api,deps,scope:(s:Partial<ReviewScope>)=>{scope={...scope,...s}},record:(id:string,s:Partial<AuthorizedMissionRead>)=>{records[id]={...records[id]!,...s}},registry:(t:readonly MissionRegistryTag[])=>{registry=t;definitions=t},archive:(x:MissionRegistryTag)=>{registry=registry.filter(t=>t.id!==x.id);definitions=definitions.map(t=>t.id===x.id?{...t,status:"ARCHIVED",version:2}:t)},detach:(v:boolean)=>{detach=v},reads:()=>reads};
}
const read=(x:ReturnType<typeof fixture>,id:string=A)=>x.api.read(id,sig());
const save=(x:ReturnType<typeof fixture>,s:Awaited<ReturnType<typeof read>>,v:readonly string[],n=800)=>x.api.save(s,v,id(n),sig());
test("admission is staging, exact actor and two independently empty QA baselines only",()=>{const f=fixture();for(const a of [{...admission,environment:"production"},{...admission,enabled:false},{...admission,actorId:"bad"},{...admission,emptyAssociationBaseline:[A]},{...admission,emptyAssociationBaseline:[A,A]}])assert.throws(()=>create(a as typeof admission,f.deps))});
test("only owned synthetic QA records admitted before source read",async()=>{const f=fixture();await assert.rejects(read(f,id(77)));assert.equal(f.reads(),0)});
test("actual registry empty does not synthesize Fixed/Elective",async()=>{const f=fixture();f.registry([]);assert.deepEqual(await f.api.choices(sig()),[]);const r=await read(f);assert.deepEqual(r.tags,[]);assert.equal((await save(f,r,[F.id])).status,"error")});
test("separate review revision never changes real Core version",async()=>{const f=fixture(),r=await read(f);assert.equal(r.coreVersion,1);assert.equal(r.reviewRevision,0);assert.deepEqual(await save(f,r,[F.id]),{status:"saved",value:[F.id],coreVersion:1,reviewRevision:1,replayed:false});assert.equal((await read(f)).coreVersion,1);assert.equal((await read(f,B)).reviewRevision,0)});
test("replay exact key and payload is immutable; changed payload conflicts",async()=>{const f=fixture(),r=await read(f);await save(f,r,[F.id]);assert.equal((await save(f,r,[F.id]) as {replayed?:boolean}).replayed,true);assert.equal((await save(f,r,[E.id])).status,"conflict");assert.equal((await read(f)).reviewRevision,1)});
test("stale editor and real version drift fail closed",async()=>{const f=fixture(),r=await read(f);await save(f,r,[F.id]);assert.equal((await save(f,r,[E.id],801)).status,"conflict");f.record(A,{version:2});assert.equal((await save(f,r,[F.id],802)).status,"conflict");await assert.rejects(read(f))});
test("mutually exclusive registered keys and duplicate selections rejected",async()=>{const f=fixture(),r=await read(f);assert.equal((await save(f,r,[F.id,E.id])).status,"error");assert.equal((await save(f,r,[F.id,F.id])).status,"error");assert.equal((await read(f)).reviewRevision,0)});
test("fresh dynamic registry definitions are usable without source change",async()=>{const f=fixture(),r=await read(f),x=tag(4,"new-dynamic");f.registry([F,E,P,x]);assert.equal((await f.api.choices(sig())).some(t=>t.id===x.id),true);assert.equal((await save(f,r,[x.id])).status,"saved")});
test("archive history visible; detach requires explicit current predicate",async()=>{const f=fixture();await save(f,await read(f),[P.id]);f.archive(P);let r=await read(f);assert.equal(r.tags[0]?.status,"ARCHIVED");assert.equal((await save(f,r,[],801)).status,"denied");f.detach(true);assert.equal((await save(f,r,[],802)).status,"saved");r=await read(f);assert.equal((await save(f,r,[P.id],803)).status,"error")});
test("inactive, wrong path and wrong returned identity never write",async()=>{const f=fixture(),r=await read(f);f.record(A,{status:"INACTIVE"});assert.equal((await read(f)).status,"INACTIVE");assert.equal((await save(f,r,[F.id])).status,"denied");f.record(A,{status:"ACTIVE",pathProgramId:id(71)});await assert.rejects(read(f));f.record(A,{pathProgramId:path,id:B});await assert.rejects(read(f))});
test("read denied without catalog or registry permission",async()=>{const f=fixture();f.scope({authorize:p=>p==="catalog.learning.view"});await assert.rejects(read(f));assert.equal(f.reads(),0)});
test("write permission may be revoked; read remains permitted",async()=>{const f=fixture(),r=await read(f);f.scope({authorize:p=>p!=="learning.mission.manage"});assert.equal((await save(f,r,[F.id])).status,"denied");assert.equal((await read(f)).reviewRevision,0)});
test("wrong role, actor, environment and no entitlement fail closed",async()=>{for(const s of [{surface:"BO"},{surface:"TOS"},{environment:"production"},{actorId:id(901)},{entitled:false}]){const f=fixture();f.scope(s);await assert.rejects(read(f));assert.equal(f.reads(),0)}});
test("no persistent state across review instances or disposal",async()=>{const f=fixture(),r=await read(f);await save(f,r,[F.id]);const g=fixture();assert.deepEqual((await read(g)).tags,[]);f.api.dispose();await assert.rejects(read(f));assert.equal((await save(f,r,[F.id])).status,"denied")});
test("concurrent edits resolve one CAS; no second overlay mutation",async()=>{const f=fixture(),r=await read(f);const result=await Promise.all([save(f,r,[F.id]),save(f,r,[E.id],801)]);assert.equal(result.filter(x=>x.status==="saved").length,1);assert.equal(result.filter(x=>x.status==="conflict").length,1);assert.equal((await read(f)).reviewRevision,1)});
test("aborted operation never yields stale successful state",async()=>{const f=fixture(),r=await read(f),c=new AbortController();c.abort();await assert.rejects(f.api.save(r,[F.id],id(800),c.signal));assert.equal((await read(f)).reviewRevision,0)});
