import test from "node:test";
import assert from "node:assert/strict";
import {createItemReadOnlyProjection,parseItemAssociationRead} from "@/app/ho/pinoria/wardrobe/item-tag-readonly-live";
import {itemTagVisualizationQuery} from "@/app/ho/pinoria/wardrobe/ItemTagReadOnlyPresentation";
import type {SurfaceProvider,ProviderRecord} from "@/lib/workspace-adapters";
import type {itemFields} from "@/app/ho/pinoria/wardrobe/schema";
const id="01900000-0000-7000-8000-000000289801",origin="https://ho.staging.pinohouse.art";
const tag={id:"01900000-0000-7000-8000-000000289802",key:"fixed",label:"Fixed",color:"info",status:"ARCHIVED",version:2};
test("Item association envelope preserves archives and distinct empty state, rejects malformed",()=>{
 assert.deepEqual(parseItemAssociationRead({data:{version:0,tags:[]}}),[]);
 assert.deepEqual(parseItemAssociationRead({data:{version:1,tags:[tag]}}),[tag]);
 assert.throws(()=>parseItemAssociationRead({data:{version:1,tags:[tag,tag]}}));
});
test("canonical list/detail identity, valid lifecycle and GET only; denied and error not empty",async()=>{
 let permitted=true,status=200,requests=0;
 const row={id,displayName:"QA",type:"SET",status:"DRAFT",revision:4} as ProviderRecord<typeof itemFields>["row"];
 const base:SurfaceProvider<typeof itemFields>={pagination:"local-ui",list:async()=>({records:[{row}],total:1}),detail:async()=>({row})};
 const f:typeof fetch=async(input,init)=>{requests++;assert.equal(input,origin+"/api/founder/global-tags/associations/pinoria_item/"+id);assert.equal(init?.method,"GET");assert.equal(init?.body,undefined);return Response.json({data:{version:2,tags:[tag]}},{status});};
 const p=createItemReadOnlyProjection(base,()=>permitted,origin,f),signal=new AbortController().signal;
 const r=await p.provider.list(itemTagVisualizationQuery,{surface:"HO"},f,signal);assert.equal(r.total,1);assert.equal(r.records[0]?.row.id,id);assert.equal(r.records[0]?.row.revision,4);
 assert.equal(p.stateFor(id,r.records[0]?.row.globalTagIds).kind,"ready");assert.equal(p.stateFor(id,[]).kind,"unavailable");
 status=403;await p.provider.detail(id,{surface:"HO"},f,signal);assert.equal(p.stateFor(id,null).kind,"denied");
 status=503;await p.provider.detail(id,{surface:"HO"},f,signal);assert.equal(p.stateFor(id,null).kind,"unavailable");
 permitted=false;await p.provider.detail(id,{surface:"HO"},f,signal);assert.equal(requests,3);assert.equal(p.stateFor(id,null).kind,"denied");p.dispose();
});
