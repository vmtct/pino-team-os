import test from "node:test";
import assert from "node:assert/strict";
import {parseSpecialtyAssociationRead,createSpecialtyReadOnlyProjection} from "./specialty-tag-readonly-live";
import {specialtyQuery} from "./schema";
import {GLOBAL_TAG_HO_HOST} from "@/lib/global-tag-host-contract";
const tag={id:"0194ae56-2000-7000-8000-000000000001",key:"art",label:"Art",status:"ARCHIVED",color:"neutral",version:1};
test("strict canonical association response",()=>{
 assert.deepEqual(parseSpecialtyAssociationRead({data:{version:1,tags:[tag]}}),[tag]);
 assert.throws(()=>parseSpecialtyAssociationRead({data:{version:1,tags:[tag,tag]}}));
 assert.throws(()=>parseSpecialtyAssociationRead({data:{version:1,tags:[{...tag,status:"UNKNOWN"}]}}));
});
test("projection rejects noncanonical origin and never exposes a mutation binding",()=>{
 const base={pagination:"local-ui",list:async()=>({records:[],total:0}),detail:async()=>null} as const;
 assert.throws(()=>createSpecialtyReadOnlyProjection(base,()=>true,"https://invalid.example"));
 const projection=createSpecialtyReadOnlyProjection(base,()=>false,"https://"+GLOBAL_TAG_HO_HOST);
 assert.equal(projection.provider.mutation,undefined);
 assert.equal(projection.stateFor("unknown").kind,"denied");
 projection.dispose();
});