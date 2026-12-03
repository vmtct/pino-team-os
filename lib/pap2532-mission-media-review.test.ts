import test from "node:test";
import assert from "node:assert/strict";
import {createReviewMediaStore,commitReviewMediaProperty,parseMissionArtworkUrl,moveSupport,validateReviewMedia} from "../app/ho/learning/missions/mission-media-review-model";
import {missionMediaReviewAllowed,isMissionMediaReviewQuery,isMissionMediaReviewLocation} from "../app/ho/learning/missions/mission-media-stage-admission";
const [a,b,c]=["a.png","b.jpeg","c.webp"].map(name=>parseMissionArtworkUrl("https://assets.pinohouse.art/syllabus/AC/Verdantia/"+name)!);
test("empty initial state and independent store; one Hero and ordered support",()=>{const s=createReviewMediaStore();assert.deepEqual(s.read(),{version:0,hero:null,support:[]});assert.ok(s.save(0,a,[b,c]).ok);assert.deepEqual(s.read().support.map(i=>i.id),[b.id,c.id]);assert.equal(createReviewMediaStore().read().hero,null);});
test("reorder, replace, remove and stale version",()=>{const s=createReviewMediaStore();assert.ok(s.save(0,a,[b,c]).ok);assert.ok(s.save(1,null,moveSupport(s.read().support,0,1)).ok);assert.deepEqual(s.read().support.map(i=>i.id),[c.id,b.id]);assert.equal(s.save(1,a,[]).ok,false);assert.ok(s.save(2,b,[]).ok);assert.equal(s.read().hero?.id,b.id);});
test("duplicate references and external or arbitrary svg denied",()=>{assert.ok(validateReviewMedia(a,[a]));assert.ok(validateReviewMedia(a,[{...a,id:"other"}]));assert.ok(validateReviewMedia(null,[{id:"x",name:"x",src:"https://example.com/x.png"}]));assert.ok(validateReviewMedia(null,[{id:"x",name:"x",src:"data:image/svg+xml;utf8,<svg/>"}]));assert.equal(validateReviewMedia(null,[b]),null);});
test("canonical public Mission artwork URLs only; no upload or private namespace",()=>{
 const base="https://assets.pinohouse.art/syllabus/AC/Verdantia/";
 assert.deepEqual(parseMissionArtworkUrl(" "+base+"hello%20world.png "),parseMissionArtworkUrl(base+"hello%20world.png"));
 for(const url of ["http://assets.pinohouse.art/syllabus/AC/a.png","https://assets.pinohouse.art.evil.test/syllabus/AC/a.png","https://assets.pinohouse.art/core/a.png",base+"a.svg",base+"a.png?token=secret",base+"a.png#x",base+"../a.png",base+"a%2Fb.png","data:image/png;base64,AAAA","blob:abc","https://evil.test/a.png"])assert.equal(parseMissionArtworkUrl(url),null,url);
 assert.equal(parseMissionArtworkUrl(base+"hello%20world.png")?.name,"hello world.png");
 assert.deepEqual(parseMissionArtworkUrl(base+"hello world.png"),parseMissionArtworkUrl(base+"hello%20world.png"));
 assert.deepEqual(parseMissionArtworkUrl(base+"%61.png"),parseMissionArtworkUrl(base+"a.png"));
 assert.ok(validateReviewMedia(parseMissionArtworkUrl(base+"%61.png"),[parseMissionArtworkUrl(base+"a.png")!]));
 assert.equal(parseMissionArtworkUrl(base+"%2e%2e/a.png"),null);
 assert.equal(parseMissionArtworkUrl(base+"a%252fb.png"),null);
});
test("exact staging fixture admission only; ordinary mission route remains separate",()=>{const q=new URLSearchParams("mediaReview=1"),actor={entitled:true,userId:"synthetic-authority-test",permissionKeys:["catalog.learning.view","learning.mission.manage"]};assert.equal(isMissionMediaReviewQuery(q),true);assert.equal(missionMediaReviewAllowed("staging","ho.staging.pinohouse.art","1",q,actor),true);for(const [env,host,flag] of [["production","ho.staging.pinohouse.art","1"],["staging","bo.staging.pinohouse.art","1"],["staging","ho.staging.pinohouse.art",undefined]])assert.equal(missionMediaReviewAllowed(env,host!,flag,q,actor),false);assert.equal(missionMediaReviewAllowed("staging","ho.staging.pinohouse.art","1",q,{...actor,permissionKeys:["catalog.learning.view"]}),false);assert.equal(isMissionMediaReviewQuery(new URLSearchParams("record=MISSION-MOCK-001&record=MISSION-MOCK-001")),false);for(const query of ["record=MISSION-MOCK-001","record=real","mediaReview=1&record=MISSION-MOCK-001","mediaReview=1&mediaReview=1","mediaReview=0","mediaReview=1&next=/bo","mediaReview=1&_rsc=abc"])assert.equal(isMissionMediaReviewQuery(new URLSearchParams(query)),false);assert.equal(isMissionMediaReviewQuery(new URLSearchParams("mediaReview=1&utm_source=qa")),true);assert.equal(missionMediaReviewAllowed("staging","ho.staging.pinohouse.art","1",q,{...actor,entitled:false}),false);assert.equal(missionMediaReviewAllowed("staging","ho.staging.pinohouse.art","1",q,{...actor,userId:null}),false);});

test("native TDD registry exposes Media only for explicit isolated review; existing Mission schema unchanged",async()=>{const {createMissionM1Boundary,MISSION_M1_ID}=await import("../app/ho/learning/missions/mission-m1-boundary");const {composeTabs}=await import("./workspace-schema");const signal=new AbortController().signal;const original=await createMissionM1Boundary().open(signal);assert.deepEqual(composeTabs(original.adapter.schema).map(t=>t.id),["overview","history"]);const b=createMissionM1Boundary(MISSION_M1_ID,undefined,true),r=await b.open(signal);assert.deepEqual(composeTabs(r.adapter.schema).map(t=>t.id),["overview","media","history"]);assert.ok(b.mediaReview);assert.ok(b.mediaReview.save(0,a,[b.mediaReview.read().hero??c]).ok);const originalRecord=await r.adapter.detail(MISSION_M1_ID,signal);assert.equal(originalRecord?.row.plsValue,30);assert.equal(originalRecord?.version,"1");assert.equal(createMissionM1Boundary().mediaReview,undefined);});

test("canonical module M1-B requires no preview query and is admitted by guarded Staging config only",async()=>{
 const {readFileSync}=await import("node:fs");
 const actor={entitled:true,userId:"synthetic-authority-test",permissionKeys:["catalog.learning.view","learning.mission.manage"]};
 const stage=JSON.parse(readFileSync("wrangler.ho-staging.json","utf8"));
 assert.equal(stage.name,"pino-team-os-staging");assert.equal(stage.vars.APP_ENV,"staging");assert.equal(stage.vars.HO_MISSION_MEDIA_STAGE_REVIEW,"1");assert.equal(stage.keep_vars,false);
 assert.doesNotMatch(readFileSync("wrangler.staging.jsonc","utf8"),/HO_MISSION_MEDIA_STAGE_REVIEW/);
 assert.ok(readFileSync(".github/workflows/candidate-staging-deploy.yml","utf8").includes("fs.readFileSync('./wrangler.ho-staging.json'"));
 for(const query of ["","utm_source=qa","mediaReview=1"]){const p=new URLSearchParams(query);assert.equal(isMissionMediaReviewLocation(p),true);assert.equal(missionMediaReviewAllowed("staging","ho.staging.pinohouse.art",stage.vars.HO_MISSION_MEDIA_STAGE_REVIEW,p,actor),true);assert.equal(missionMediaReviewAllowed("staging","ho.staging.pinohouse.art",undefined,p,actor),false);assert.equal(missionMediaReviewAllowed("production","ho.staging.pinohouse.art","1",p,actor),false);}
 for(const query of ["record=01900000-0000-7000-8000-000000000002","record=MISSION-MOCK-001","record=","mediaReview=1&record=real","mediaReview=1&mediaReview=1","tab=media"]){const p=new URLSearchParams(query);assert.equal(isMissionMediaReviewLocation(p),false);assert.equal(missionMediaReviewAllowed("staging","ho.staging.pinohouse.art","1",p,actor),false);}
 const b=await import("../app/ho/learning/missions/mission-m1-boundary");
 const fixture=b.createMissionM1Boundary(undefined,undefined,true);
 const r=await fixture.open(new AbortController().signal);assert.equal(r.navigation.read().kind,"table");assert.equal((await r.adapter.list(fixture.query,new AbortController().signal)).total,1);
});


test("inline Hero and Support commit share one versioned reference; cancel is no write",async()=>{
 const s=createReviewMediaStore(),observed:number[]=[];const off=s.subscribe(()=>observed.push(s.getSnapshot().version));
 const ctl=new AbortController(),verify=async()=>true,allow=()=>true;
 const commit=(target:Parameters<typeof commitReviewMediaProperty>[2],value:unknown,version=s.read().version)=>commitReviewMediaProperty(s,version,target,value,verify,allow,ctl.signal);
 assert.deepEqual(await commit("hero",a.src),{status:"saved",value:a.src});
 assert.equal(s.getSnapshot().hero?.src,a.src);assert.equal(s.read().version,1);
 assert.deepEqual(await commit("add-support",b.src),{status:"saved",value:b.src});
 assert.equal((await commit("hero",b.src)).status,"error");
 assert.equal((await commit("hero","https://evil.test/x.png")).status,"error");
 assert.equal((await commit("hero",c.src,1)).status,"conflict");
 assert.equal((await commitReviewMediaProperty(s,2,"hero",c.src,async()=>false,allow,ctl.signal)).status,"error");
 assert.equal((await commitReviewMediaProperty(s,2,"hero",c.src,verify,()=>false,ctl.signal)).status,"denied");
 assert.equal((await commitReviewMediaProperty(s,2,"hero",c.src,async()=>{s.save(2,a,[b,c]);return true;},allow,ctl.signal)).status,"conflict");
 assert.equal(s.read().hero?.src,a.src);assert.equal(s.read().version,3);
 assert.equal((await commit({supportId:b.id},c.src)).status,"error");
 assert.equal((await commit({supportId:b.id},"")).status,"error");
 assert.equal((await commit("hero","")).status,"saved");assert.equal(s.read().hero,null);assert.deepEqual(s.read().support,[b,c]);assert.deepEqual(observed,[1,2,3,4]);
 const n=s.read().version;assert.equal((await commit("hero","")).status,"saved");assert.equal(s.read().version,n);
 const abort=new AbortController();assert.equal((await commitReviewMediaProperty(s,n,"hero",a.src,async()=>{abort.abort();return true;},allow,abort.signal)).status,"denied");assert.equal(s.read().version,n);
 off();
});

test("Hero draft stays separate from saved state, shares across views and retains its version fence",async()=>{
 const s=createReviewMediaStore(),ctl=new AbortController(),allow=()=>true,verify=async()=>true;
 s.setHeroDraft(a.src);assert.equal(s.getSnapshot().heroDraft?.value,a.src);assert.equal(s.read().hero,null);assert.equal(s.read().version,0);
 s.setHeroDraft(c.src);assert.equal(s.getSnapshot().heroDraft?.version,0);
 assert.ok(s.save(0,null,[b]).ok);assert.equal(s.getSnapshot().heroDraft?.version,0);
 assert.equal((await commitReviewMediaProperty(s,0,"hero",c.src,verify,allow,ctl.signal)).status,"conflict");
 s.discardHeroDraft();assert.equal(s.getSnapshot().heroDraft,null);assert.equal(s.read().version,1);
 s.setHeroDraft(a.src);assert.equal((await commitReviewMediaProperty(s,1,"hero",a.src,verify,allow,ctl.signal)).status,"saved");
 s.discardHeroDraft();assert.equal(s.read().hero?.src,a.src);assert.deepEqual(s.read().support,[b]);assert.equal(s.read().version,2);
});
