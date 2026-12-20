import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {TddRegistry,type Approval} from "./workspace-schema";
import {itemDefinition,extensionVerifier} from "../app/ho/pinoria/wardrobe/schema";
import {assetUrl,validateItem,saveFaceCloseEye} from "../app/ho/pinoria/wardrobe/item-client";
test("PAP-1119 Item creation form stays within feature-scoped DS layout",()=>{
 const page=readFileSync(new URL("../app/ho/pinoria/wardrobe/HoItemsTdd.tsx",import.meta.url),"utf8");
 const css=readFileSync(new URL("../app/components/pinoria-item/item-calibration.css",import.meta.url),"utf8");
 assert.match(page,/<section className="ho-pinoria-items" aria-label="Pinoria Items">/);
 assert.match(css,/\.ho-pinoria-items \.pino-item-create-form\{/);
});
test("PAP-1119 approved interactive Calibration registers only with scoped Founder authority",()=>{
 assert.throws(()=>new TddRegistry().register({...itemDefinition,data:{id:"local",list:async()=>({rows:[],total:0}),detail:async()=>null}}),/not verified/);
 const ok=new TddRegistry((a:Approval,s)=>extensionVerifier(a,s));
 const admitted=ok.register({...itemDefinition,data:{id:"local",list:async()=>({rows:[],total:0}),detail:async()=>null}});
 assert.equal(admitted.detail.businessTabs[0]?.kind,"approved-extension");
 assert.equal(extensionVerifier(itemDefinition.detail.businessTabs[0].approval,{surface:"BO",key:"wardrobe",extensionId:"pap1119-ho-item-calibration-v1"}),false);
 assert.equal(extensionVerifier(itemDefinition.detail.businessTabs[0].approval,{surface:"HO",key:"roles",extensionId:"pap1119-ho-item-calibration-v1"}),false);
});
test("PAP-1119 only renders Core-owned R2 upload keys, no synthetic asset URLs",()=>{
 const ok={key:"pinoria/item/uploads/"+"a".repeat(64)+".png",mimeType:"image/png" as const,byteSize:12,sha256:"c".repeat(64)};
 const id="019b1126-0001-7000-8000-000000000001";
 assert.equal(assetUrl(ok,id),"/api/ho/pinoria/items/"+id+"/media");
 assert.equal(assetUrl(ok,id,true),"/api/ho/pinoria/items/"+id+"/draft-media");
 assert.equal(assetUrl({...ok,key:"https://evil.invalid/image.png"},id),null);
 assert.equal(assetUrl({...ok,key:"demo/pinoria/fake-item.png"},id),null);
});
test("PAP-1119 validates the strict HO Core read projection",()=>{
 const base={id:"019b1126-0001-7000-8000-000000000001",key:"real-item",displayName:"Test",type:"WEARABLE",slot:"HAIR",status:"DRAFT",
  asset:{key:"pinoria/item/uploads/"+"0".repeat(64)+".png",mimeType:"image/png",byteSize:10,sha256:"0".repeat(64)},
  positionX:0,positionY:0,scale:1,rotationDegrees:null,revision:1,createdAt:"",updatedAt:"",publishedAt:null,unpublishedAt:null};
 assert.equal(validateItem(base).revision,1);
 const pending={...base,key:"pending-key",positionX:.36,positionY:-.24,revision:3};
 const published=validateItem({...base,status:"PUBLISHED",revision:3,pendingDraft:pending});
 assert.equal(published.positionX,0);
 assert.equal(published.type === "SET" ? null : published.pendingDraft?.positionX,.36);
 assert.throws(()=>validateItem({...base,status:"PUBLISHED",revision:3,pendingDraft:{...pending,revision:2}}));
 assert.throws(()=>validateItem({...base,status:"PUBLISHED",revision:3,pendingDraft:{...pending,asset:{...pending.asset,key:"https://evil.invalid/file.png"}}}));
 assert.throws(()=>validateItem({...base,revision:"1"}));
 assert.throws(()=>validateItem({...base,slot:"ZINDEX"}));
});

test("PAP-2934 FACE alternate projection and private routes remain revision scoped",()=>{
 const id="019b1126-0001-7000-8000-000000000001";const asset={key:"pinoria/item/uploads/"+"a".repeat(64)+".png",mimeType:"image/png" as const,byteSize:12,sha256:"c".repeat(64)};
 const base={id,key:"face",displayName:"FACE",type:"WEARABLE",slot:"FACE",status:"PUBLISHED",asset,positionX:0,positionY:0,scale:1,rotationDegrees:null,revision:2,createdAt:"",updatedAt:"",publishedAt:null,unpublishedAt:null};
 const closeEyeAsset={...asset,key:"pinoria/item/uploads/"+"b".repeat(64)+".png"};
 assert.equal(assetUrl(closeEyeAsset,id,false,true),"/api/ho/pinoria/items/"+id+"/close-eye-media");assert.equal(assetUrl(closeEyeAsset,id,true,true),"/api/ho/pinoria/items/"+id+"/draft-close-eye-media");
 assert.doesNotThrow(()=>validateItem({...base,closeEyeAsset,pendingDraft:{...base,closeEyeAsset:null}}));
 assert.throws(()=>validateItem({...base,slot:"HAIR",closeEyeAsset}));assert.throws(()=>validateItem({...base,closeEyeAsset:{...asset,sha256:"bad"}}));assert.throws(()=>validateItem({...base,pendingDraft:{...base,closeEyeAsset:{...asset,key:"https://invalid.example/eye.png"}}}));
});
test("PAP-2934 clear stages revision, preserves published asset and rejects stale CAS",async()=>{
 const id="019b1126-0001-7000-8000-000000000001",asset={key:"pinoria/item/uploads/"+"a".repeat(64)+".png",mimeType:"image/png",byteSize:12,sha256:"c".repeat(64)},closeEyeAsset={...asset,key:"pinoria/item/uploads/"+"b".repeat(64)+".png"};
 const before={id,key:"face",displayName:"FACE",type:"WEARABLE",slot:"FACE",status:"PUBLISHED",asset,closeEyeAsset,positionX:.2,positionY:0,scale:1,rotationDegrees:null,revision:2,rarity:4,checkInItem:true,createdAt:"",updatedAt:"",publishedAt:null,unpublishedAt:null};
 const original=globalThis.fetch;let patches=0;globalThis.fetch=async(_url,init)=>{if(init?.method==="PATCH"){patches++;const body=JSON.parse(String(init.body));assert.equal(body.expectedRevision,2);assert.equal(body.closeEyeAsset,null);assert.equal(body.positionX,.2);assert.equal(body.rarity,4);assert.equal(body.checkInItem,true);return Response.json({data:{...before,revision:3,pendingDraft:{...before,revision:3,closeEyeAsset:null}}});}return Response.json({data:before});};
 try{const r=await saveFaceCloseEye(id,2,null);assert.equal(r.closeEyeAsset?.key,closeEyeAsset.key);assert.equal(r.pendingDraft?.closeEyeAsset,null);await assert.rejects(saveFaceCloseEye(id,1,null),e=>(e as {status:number}).status===409);assert.equal(patches,1);}finally{globalThis.fetch=original;}
});
