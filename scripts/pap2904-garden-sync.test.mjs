import {test} from "node:test";
import assert from "node:assert/strict";
import {gardenClient,studioFiles,previewPatch} from "./pap2904-garden-sync.mjs";
const id=n=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const raw=(n,kind="CROP",config={})=>({id:id(n+500),item_id:id(n),item_key:"K"+String(n).padStart(4,"0"),
  kind,config:JSON.stringify(config),name:"Garden",status:"DRAFT",version:1});
const ok=data=>Response.json({data});
test("101 records per collection, separate cursors, template and visual V2",async()=>{
  const visual={schema:"pinoria.visual/2",renderer:2,width:1080,height:1920,slotsPerLane:5,media:{},lanes:[{},{},{},{}]};
  const data=await gardenClient(async(path,opt)=>{
    assert.equal(opt.credentials,"same-origin");
    assert.equal(opt.redirect,"error");
    if(path.includes("templates/"))return ok({worldId:id(500)});
    const items=path.endsWith("/items");
    if(opt.method==="GET") return ok(Array.from({length:100},(_,i)=>items?raw(i):raw(i,"ELEMENT")));
    assert.deepEqual(JSON.parse(opt.body),{after:items?"K0099":id(99)});
    return ok([items?raw(100):raw(100,"LAYOUT",visual)]);
  }).pull([id(500)]);
  const files=studioFiles(data);
  assert.equal(files["plants.json"].plants.length,101);
  assert.equal(data.roots.length,101);
  assert.deepEqual(files[id(100)+"-r1-DRAFT.visual.v2.json"],visual);
  assert.equal(data.templates[0].worldId,id(500));
  data.roots[100].config.lanes=[];
  assert.throws(()=>studioFiles(data),/INVALID_VISUAL/);
});
test("refuse incomplete or unsafe exports",async()=>{
  await assert.rejects(gardenClient(async()=>ok([raw(1),raw(1)])).pull(),/UNSTABLE_PAGE/);
  await assert.rejects(gardenClient(async()=>ok([raw(1,"CROP",{token:"fixture"})])).pull(),/INVALID_CONFIG_FIELD/);
  await assert.rejects(gardenClient(async()=>new Response(null,{status:403})).pull(),/403/);
});
const draft={name:"Garden",key:"K0001",kind:"CROP",config:{rarity:"Common"}};
test("explicit create, patch, readback and stale revision protection",async()=>{
  let row, writes=0;
  const client=gardenClient(async(path,opt)=>{
    if(opt.method==="GET")return ok(row);
    assert.ok(opt.headers["idempotency-key"]);
    const body=JSON.parse(opt.body);
    assert.equal(body.expected,row?.version);
    writes++;
    row={...raw(1,"CROP",body.config),id:id(500+writes),version:writes};
    return ok({itemId:id(1),id:row.id,version:writes});
  });
  const initial=await client.saveDraft("items",draft,"test","a");
  const changed=await client.saveDraft("items",{...initial,config:{rarity:"Rare"}},"test","b");
  assert.equal(changed.version,2);
  await assert.rejects(client.saveDraft("items",initial,"test","c"),/REVISION_CONFLICT/);
  assert.equal(writes,2);
});
test("never retry uncertain writes or accept different readback",async()=>{
  let writes=0;
  const client=gardenClient(async(_,opt)=>{
    if(opt.method==="POST"){writes++;return ok({id:id(501),itemId:id(1),version:1});}
    return ok(raw(1));
  });
  await assert.rejects(client.saveDraft("items",draft,"test","a"),/CHECK_READBACK/);
  assert.equal(writes,1);
});

test("Inventory preserves kinds, zero vs missing, and unknown config through patch preview",async()=>{
  const bundle=await gardenClient(async path=>ok(path.endsWith("/items")?
    [raw(1,"CROP",{plsCost:0,plantKey:"B01"}),raw(2,"POT"),{...raw(3),status:"RETIRED"}]:[])).pull();
  const snapshot=studioFiles(bundle)["inventory.json"];
  assert.equal(snapshot.items.length,2);
  assert.equal(snapshot.items[0].plsSold,null);
  assert.equal(snapshot.items[0].plsCost,0);
  const patch={...snapshot,mode:"patch",items:[{id:id(1),key:"K0001",expectedRevision:1,changes:{plsSold:0}}]};
  assert.deepEqual(previewPatch(bundle,patch)[0].config,{plantKey:"B01",plsCost:0,plsSold:0});
  patch.items[0].changes={crop:"unsafe"};
  assert.throws(()=>previewPatch(bundle,patch),/INVALID_CHANGE/);
  patch.items[0].expectedRevision=9;
  assert.throws(()=>previewPatch(bundle,patch),/REVISION_CONFLICT/);
});
