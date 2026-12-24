// PAP-2904 Sky Garden. Run in the Staging HO origin. No session data in JSON.
const base = "/api/ho/pinoria/garden/";
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-7[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const object = x => x && typeof x==="object" && !Array.isArray(x);
function check(value, code) { if (!value) throw new Error(code); }
function safe(x) {
  if (typeof x==="number") check(Number.isFinite(x),"INVALID_NUMBER");
  if (!x || typeof x!=="object") return;
  for (const [key,v] of Object.entries(x)) {
    check(!/^(?:__proto__|prototype|constructor|authorization|cookie|password|session|accessToken|refreshToken|token|sessionId)$/i.test(key),"INVALID_CONFIG_FIELD");
    safe(v);
  }
}
function parse(row) {
  check(object(row) && uuid.test(row.item_id) && uuid.test(row.id) &&
    Number.isSafeInteger(row.version) && row.version>0 &&
    ["DRAFT","PUBLISHED","RETIRED"].includes(row.status) &&
    [row.kind,row.item_key,row.name].every(v=>typeof v==="string" && v.length),"INVALID_RECORD");
  const config=JSON.parse(row.config);
  check(object(config),"INVALID_CONFIG");
  safe(config);
  return {id:row.item_id,revisionId:row.id,version:row.version,status:row.status,
    kind:row.kind,key:row.item_key,name:row.name,config};
}

export function studioFiles(bundle) {
  check(bundle.schema==="pinoria.garden/1" && bundle.environment==="staging","WRONG_SOURCE");
  const plants=bundle.items.filter(x=>["SEED","CROP","MATERIAL"].includes(x.kind));
  const layouts=bundle.roots.filter(x=>x.kind==="LAYOUT");
  const files={"garden.json":bundle,"plants.json":{schema:"pinoria.plants/1",environment:"staging",plants}};
  // Inventory imports the whole Garden subset. Preserve all supported kinds and explicit zero prices.
  const inventory=bundle.items.filter(row=>row.status!=="RETIRED").map(row=>{
    const c=row.config;
    check(["SEED","CROP","MATERIAL","DECOR","POT","EXPERT"].includes(row.kind),"UNKNOWN_KIND");
    return {id:row.id,key:row.key,kind:row.kind,displayName:row.name,revision:row.version,
      status:row.status,config:c,plsCost:c.plsCost??null,plsSold:c.plsSold??null,
      rarity:c.rarity??null,tags:c.tags??[],...(c.visual?{visual:c.visual}:{})};
  });
  if(inventory.length) files["inventory.json"]={schema:"pinoria.inventory.v1",environment:"staging",mode:"snapshot",items:inventory};
  for(const row of layouts) {
    const v=row.config;
    if(row.status==="RETIRED" || v.schema!=="pinoria.visual/2") continue;
    check(uuid.test(row.id) && Number.isSafeInteger(row.version) && v.renderer===2 &&
      v.width===1080 && v.height===1920 && v.slotsPerLane===5 &&
      Array.isArray(v.lanes) && v.lanes.length===4 && object(v.media),"INVALID_VISUAL");
    files[row.id+"-r"+row.version+"-"+row.status+".visual.v2.json"]=v;
  }
  safe(files);
  return files;
}

export function gardenClient(send = async (path, init) => {
  check(globalThis.location?.origin==="https://ho.staging.pinohouse.art","STAGING_HO_ONLY");
  return fetch(path,init);
}) {
  async function call(path,method="GET",body,key) {
    const response=await send(base+path,{method,credentials:"same-origin",redirect:"error",cache:"no-store",
      headers:{...(body?{"content-type":"application/json"}:{}),...(key?{"idempotency-key":key}:{})},
      ...(body?{body:JSON.stringify(body)}:{})});
    if(!response.ok) throw new Error("GARDEN_HTTP_"+response.status);
    const json=await response.json();
    check(object(json) && Object.hasOwn(json,"data"),"INVALID_RESPONSE");
    return json.data;
  }
  async function list(domain) {
    const result=[], ids=new Set();
    let after="";
    for(;;) {
      const page=after?await call(domain,"POST",{after}):await call(domain);
      check(Array.isArray(page) && page.length<=100,"INVALID_PAGE");
      for(const raw of page){
        const row=parse(raw);
        const cursor=domain==="items"?row.key:row.id;
        check(cursor>after && !ids.has(row.id),"UNSTABLE_PAGE");
        after=cursor; ids.add(row.id); result.push(row);
      }
      if(page.length<100) return result;
    }
  }
  async function pull(worldIds=[]) {
    check(Array.isArray(worldIds) && worldIds.every(id=>uuid.test(id)),"INVALID_WORLD");
    const items=await list("items"), roots=await list("roots"), templates=[];
    for(const worldId of new Set(worldIds)) {
      const template=await call("templates/"+worldId);
      check(template===null || template.worldId===worldId,"WORLD_MISMATCH");
      templates.push({worldId,template});
    }
    const bundle={schema:"pinoria.garden/1",environment:"staging",items,roots,templates};
    safe(bundle);
    return bundle;
  }
  // One explicit draft per operation. Never publish, retire or replace on conflict.
  async function saveDraft(domain,draft,reason,requestKey) {
    check(["items","roots"].includes(domain) && object(draft) && object(draft.config) &&
      [draft.name,draft.key,draft.kind,reason,requestKey].every(v=>typeof v==="string" && v.trim()) &&
      requestKey.length<=160 && reason.length<=1000,"INVALID_DRAFT");
    safe(draft.config);
    const create=draft.id===undefined && draft.version===undefined;
    const input={name:draft.name.trim(),config:draft.config,reason};
    let receipt;
    if(create) {
      receipt=await call(domain,"POST",{...input,key:draft.key,kind:draft.kind},requestKey);
    } else {
      check(uuid.test(draft.id) && Number.isSafeInteger(draft.version) && draft.version>0,"INVALID_REVISION");
      const current=parse(await call(domain+"/"+draft.id));
      check(current.id===draft.id && current.version===draft.version && current.key===draft.key &&
        current.kind===draft.kind && current.status!=="RETIRED","REVISION_CONFLICT");
      receipt=await call(domain+"/"+draft.id,"PATCH",{...input,expected:draft.version},requestKey);
    }
    check(uuid.test(receipt?.itemId) && uuid.test(receipt.id) && (create || receipt.itemId===draft.id) &&
      receipt.version===(create?1:draft.version+1),"CHECK_RECEIPT");
    const saved=parse(await call(domain+"/"+receipt.itemId));
    check(saved.id===receipt.itemId && saved.revisionId===receipt.id && saved.version===receipt.version &&
      saved.kind===draft.kind && saved.key===draft.key && saved.name===input.name && saved.status==="DRAFT" &&
      JSON.stringify(saved.config)===JSON.stringify(input.config),"CHECK_READBACK");
    return saved;
  }
  return {pull,saveDraft};
}

// Translate Inventory Studio edits to a reviewable draft plan. No automatic writes.
export function previewPatch(bundle,patch) {
  check(bundle.schema==="pinoria.garden/1" && bundle.environment==="staging" &&
    patch.schema==="pinoria.inventory.v1" && patch.environment==="staging" &&
    patch.mode==="patch" && Array.isArray(patch.items),"WRONG_SOURCE");
  const seen=new Set();
  return patch.items.map(edit=>{
    const row=bundle.items.find(x=>x.id===edit.id);
    check(row && !seen.has(row.id) && row.key===edit.key && row.version===edit.expectedRevision &&
      row.status!=="RETIRED","REVISION_CONFLICT");
    seen.add(row.id);
    check(object(edit.changes) && Object.keys(edit.changes).length,"EMPTY_EDIT");
    for(const [k,v] of Object.entries(edit.changes)){
      const price=(k==="plsCost" || k==="plsSold") && (v===null || (Number.isSafeInteger(v) && v>=0));
      const rarity=k==="rarity" && (v===null || (typeof v==="string" && v.trim()));
      const tags=k==="tags" && Array.isArray(v) && v.every(t=>typeof t==="string" && !t.includes(","));
      check(price || rarity || tags,"INVALID_CHANGE");
    }
    return {...row,config:{...row.config,...edit.changes}};
  });
}
