import test from "node:test";
import assert from "node:assert/strict";
import {parseMissionAssociationRead,createMissionReadOnlyProjection} from "./mission-tag-readonly-live";
import {missionTagVisualizationQuery} from "./MissionTagReadOnlyPresentation";
import type {SurfaceProvider} from "@/lib/workspace-adapters";
import type {missionFields} from "./schema";
const id="01900000-0000-7000-8000-000000290009";
const tag={id:"01900000-0000-7000-8000-000000290001",key:"fixed",label:"Fixed",color:"info",status:"ARCHIVED",version:2};
const origin="https://ho.staging.pinohouse.art";
test("V2 projected association parse: exact tags, archived, zero-version empty, invalid denied",()=>{
 assert.deepEqual(parseMissionAssociationRead({data:{version:0,tags:[]}}),[]);
 assert.deepEqual(parseMissionAssociationRead({data:{version:1,tags:[tag]}}),[tag]);
 assert.throws(()=>parseMissionAssociationRead({data:{version:1,tags:[tag,tag]}}));
 assert.throws(()=>parseMissionAssociationRead({data:{version:1,tags:[{...tag,status:"DELETED"}]}}));
 assert.throws(()=>parseMissionAssociationRead({data:{version:1}}));
});
test("authorized native row count/identity preserved; exact GET only; denial and error not empty",async()=>{
 const row={id,name:"Test"} as unknown as Awaited<ReturnType<SurfaceProvider<typeof missionFields>["list"]>>["records"][number]["row"];
 let permitted=true,status=200,requests=0;
 const base:SurfaceProvider<typeof missionFields>={pagination:"local-ui",list:async()=>({records:[{row,version:"7"}],total:1}),detail:async()=>({row,version:"7"})};
 const fetcher:typeof fetch=async(input,init)=>{
  requests++;
  assert.equal(input,origin+"/api/founder/global-tags/associations/learning_mission/"+id);
  assert.equal(init?.method,"GET");assert.equal(init?.body,undefined);
  return Response.json({data:{version:2,tags:[tag]}},{status});
 };
 const p=createMissionReadOnlyProjection(base,()=>permitted,origin,fetcher);
 const signal=new AbortController().signal;
 const r=await p.provider.list(missionTagVisualizationQuery,{surface:"HO"},fetcher,signal);
 assert.equal(r.total,1);assert.equal(r.records[0]?.version,"7");
 assert.equal(p.stateFor(id,r.records[0]?.row.tagIds).kind,"ready");
 assert.equal(p.stateFor(id,[]).kind,"unavailable");
 status=403;await p.provider.detail(id,{surface:"HO"},fetcher,signal);assert.equal(p.stateFor(id,null).kind,"denied");
 status=503;await p.provider.detail(id,{surface:"HO"},fetcher,signal);assert.equal(p.stateFor(id,null).kind,"unavailable");
 permitted=false;await p.provider.detail(id,{surface:"HO"},fetcher,signal);assert.equal(requests,3);assert.equal(p.stateFor(id,null).kind,"denied");
 p.dispose();
});