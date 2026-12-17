import test from "node:test";
import assert from "node:assert/strict";
import {createWorkshopTagReader} from "@/app/components/mytime-workshop/workshop-tag-readonly-live";
const id="01900000-0000-7000-8000-000000289601", origin="https://ho.staging.pinohouse.art";
const tag={id:"01900000-0000-7000-8000-000000289602",key:"fixed",label:"Fixed",color:"info",status:"ARCHIVED",version:2};
test("authorized canonical Workshop GET only, archive and empty distinguished from denial and failure",async()=>{
 let status=200, calls=0, tags:unknown[]=[tag], allowed=true;
 const reader=createWorkshopTagReader(origin,()=>allowed,async(input,init)=>{
  calls++;assert.equal(input,origin+"/api/founder/global-tags/associations/mytime_workshop_event/"+id);assert.equal(init?.method,"GET");assert.equal(init?.body,undefined);
  return Response.json({data:{version:2,tags}},{status});
 });
 const signal=new AbortController().signal;
 reader.expect([id]);assert.equal(reader.read(id).kind,"loading");
 await reader.load(id,signal);assert.deepEqual(reader.read(id),{kind:"ready",tags:[tag]});
 tags=[];await reader.load(id,signal);assert.deepEqual(reader.read(id),{kind:"ready",tags:[]});
 status=403;await reader.load(id,signal);assert.equal(reader.read(id).kind,"denied");
 status=503;await reader.load(id,signal);assert.equal(reader.read(id).kind,"unavailable");
 status=200;tags=[tag,tag];await reader.load(id,signal);assert.equal(reader.read(id).kind,"unavailable");
 allowed=false;await reader.load(id,signal);assert.equal(reader.read(id).kind,"denied");assert.equal(calls,5);
});
test("BO host, invalid identity and missing privilege do not dispatch tag reads",async()=>{
 const f:typeof fetch=async()=>{assert.fail("unexpected dispatch")};
 const signal=new AbortController().signal;
 const bo=createWorkshopTagReader("https://bo.staging.pinohouse.art",()=>true,f);
 await bo.load(id,signal);assert.equal(bo.read(id).kind,"denied");
 const ho=createWorkshopTagReader(origin,()=>true,f);
 await ho.load("wrong",signal);assert.equal(ho.read("wrong").kind,"unavailable");
 const denied=createWorkshopTagReader(origin,p=>p!=="global_tag.association.manage",f);
 await denied.load(id,signal);assert.equal(denied.read(id).kind,"denied");
});
