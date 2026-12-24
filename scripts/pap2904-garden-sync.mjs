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
    return {id:c.studioLocalId??row.id,key:row.key,kind:row.kind,displayName:row.name,revision:row.version,
      status:row.status,config:c,plsCost:c.plsCost??null,plsSold:c.plsSold??null,
      rarity:c.rarity??null,tags:c.tags??[],...(c.visual?{visual:c.visual}:{})};
  });
  if(inventory.length) files["inventory.json"]={schema:"pinoria.inventory.v1",environment:"staging",mode:"snapshot",items:inventory};
  for(const row of layouts) {
    const v=row.config.studioVisual??row.config;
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
    if(domain==="roots" && draft.kind==="LAYOUT" && draft.config.schema==="pinoria.visual/2") draft=layoutDraft(draft,draft.config);
    capacity(draft.config);
    const create=draft.id===undefined && draft.version===undefined;
    const input={name:draft.name.trim(),config:draft.config,reason};
    check(input.name===draft.name && input.name.length<=160,"INVALID_NAME");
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
    const row=findItem(bundle,edit.id,edit.key);
    check(row && !seen.has(row.id) && row.key===edit.key && row.version===edit.expectedRevision &&
      row.status!=="RETIRED","REVISION_CONFLICT");
    seen.add(row.id);
    check(object(edit.changes) && Object.keys(edit.changes).length,"EMPTY_EDIT");
    return mergeItem(row,edit.changes);
  });
}

// Studio keeps the full object. The Core publish contract uses numeric capacity.
function overlay(before,after) {
  safe(after);
  if(Array.isArray(after)) return after.map((v,i)=>overlay(Array.isArray(before)?before[i]:undefined,v));
  if(!object(after) || !object(before)) return after;
  const out={...before};
  for(const [k,v] of Object.entries(after)) out[k]=overlay(before[k],v);
  return out;
}
function capacity(config) {
  safe(config);
  check(JSON.stringify(config).length<=65536,"CONFIG_TOO_LARGE");
  return config;
}
function visualV2(v) {
  check(object(v) && v.schema==="pinoria.visual/2" && v.renderer===2 &&
    v.width===1080 && v.height===1920 && v.slotsPerLane===5 &&
    Array.isArray(v.lanes) && v.lanes.length===4 && v.lanes.every(object) &&
    object(v.media),"INVALID_VISUAL");
  return v;
}
export function layoutDraft(row,visual) {
  check(row.kind==="LAYOUT" && row.status!=="RETIRED","INVALID_LAYOUT");
  visualV2(visual);
  const prior=row.config??{};
  const raw=prior.schema==="pinoria.visual/2";
  const before=raw?prior:prior.studioVisual;
  if(before?.region) check(before.region===visual.region,"REGION_MISMATCH");
  const config=capacity({...(raw?{}:prior),lanes:4,slotsPerLane:5,studioVisual:overlay(before,visual)});
  return {...row,config};
}

function validateFields(changes) {
  safe(changes);
  for(const [k,v] of Object.entries(changes)){
    const price=(k==="plsCost" || k==="plsSold") && (v===null || (Number.isSafeInteger(v) && v>=0));
    const rarity=k==="rarity" && (v===null || (typeof v==="string" && v.trim()));
    const tags=k==="tags" && Array.isArray(v) && v.every(t=>typeof t==="string" && !t.includes(","));
    const name=k==="displayName" && typeof v==="string" && v.length>0 && v.length<=160 && v===v.trim();
    const visual=k==="visual" && object(v) && Number.isInteger(v.version) && object(v.slots) &&
      Object.values(v.slots).every(a=>object(a) && typeof a.key==="string" &&
        /^garden\/[a-zA-Z0-9_./-]+\.(gif|webp|png)$/.test(a.key) && !a.key.includes(".."));
    check(price || rarity || tags || name || visual,"INVALID_CHANGE");
  }
}

function mergeItem(row,changes) {
  validateFields(changes);
  const {displayName,...config}=changes;
  return {...row,name:displayName??row.name,config:capacity({...row.config,...config})};
}

// Core UUIDs stay authoritative. A local ID must never override another record.
function findItem(bundle,id,key) {
  const matches=bundle.items.filter(x=>x.id===id || x.config.studioLocalId===id || x.key===key);
  check(matches.length<=1,"AMBIGUOUS_ITEM");
  const row=matches[0];
  if(row) check(row.key===key && (row.id===id || row.config.studioLocalId===id),"IDENTITY_CONFLICT");
  return row;
}

export function previewSnapshot(bundle,snapshot) {
  check(bundle.schema==="pinoria.garden/1" && bundle.environment==="staging" &&
    snapshot.schema==="pinoria.inventory.v1" && snapshot.environment==="staging" &&
    snapshot.mode==="snapshot" && Array.isArray(snapshot.items),"WRONG_SOURCE");
  safe(snapshot);
  const ids=new Set(), keys=new Set();
  return snapshot.items.map(x=>{
    const {id,key,kind,revision,status,config={},...changes}=x;
    check(["SEED","CROP","POT","DECOR","EXPERT","MATERIAL"].includes(kind) &&
      typeof id==="string" && /^[a-z0-9-]{1,100}$/i.test(id) && typeof key==="string" &&
      /^[A-Za-z0-9_.-]{1,120}$/.test(key) && object(config) && typeof changes.displayName==="string" &&
      status!=="RETIRED" && !ids.has(id) && !keys.has(key),"INVALID_ITEM");
    ids.add(id); keys.add(key);
    const current=findItem(bundle,id,key);
    if(!current){
      check(!uuid.test(id) && revision===1 && !Object.hasOwn(config,"studioLocalId"),"UNKNOWN_ITEM");
      return mergeItem({key,kind,config:{...config,studioLocalId:id}},changes);
    }
    check(current.version===revision && current.kind===kind && current.status!=="RETIRED" &&
      (config.studioLocalId??current.config.studioLocalId)===current.config.studioLocalId,"REVISION_CONFLICT");
    return mergeItem({...current,config:{...current.config,...config}},changes);
  });
}

// Optional Studio documents are versioned with one identified layout.
// Only the operator invokes this path. Never activate or expand a document on a runtime read.
const documents=["metadata","project","master","playlist"];
async function transform(bytes,stream,limit){
  const reader=new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts=[]; let size=0;
  try {
    for(;;){
      const {done,value}=await reader.read();
      if(done) break;
      size+=value.byteLength;
      check(size<=limit,"DOCUMENT_TOO_LARGE");
      parts.push(value);
    }
  } finally {await reader.cancel();}
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
export async function attachStudioDocument(row,kind,document) {
  check(row.kind==="LAYOUT" && row.status!=="RETIRED" && documents.includes(kind) &&
    object(document),"INVALID_DOCUMENT");
  safe(document);
  if(kind==="playlist") check(document.format==="Chromia M1" && Array.isArray(document.gardens) &&
    Object.hasOwn(document,"library"),"INVALID_PLAYLIST");
  else check(Array.isArray(document.lanes) && document.coordinateSystem &&
    (kind!=="master" || document.masterM?.schema===1),"INVALID_PROJECT");
  const data=new TextEncoder().encode(JSON.stringify(document));
  check(data.length<=8*1024*1024,"DOCUMENT_TOO_LARGE");
  const packed=await transform(data,new CompressionStream("gzip"),48000);
  let encoded="";
  for(const byte of packed) encoded+=String.fromCharCode(byte);
  const config=capacity({...row.config,studioDocuments:{...row.config.studioDocuments,
    [kind]:{encoding:"gzip+base64",size:data.length,value:btoa(encoded)}}});
  const result={...row,config};
  const restored=await restoreStudioDocument(result,kind);
  check(JSON.stringify(restored)===JSON.stringify(document),"DOCUMENT_MISMATCH");
  return result;
}
export async function restoreStudioDocument(row,kind) {
  const record=row.config.studioDocuments?.[kind];
  check(row.kind==="LAYOUT" && documents.includes(kind) && record?.encoding==="gzip+base64" &&
    typeof record.value==="string" && record.value.length<=64000 && Number.isSafeInteger(record.size) &&
    record.size>0 && record.size<=8*1024*1024,"INVALID_DOCUMENT");
  const packed=Uint8Array.from(atob(record.value),c=>c.charCodeAt(0));
  const bytes=await transform(packed,new DecompressionStream("gzip"),record.size);
  check(bytes.length===record.size,"DOCUMENT_MISMATCH");
  const value=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  safe(value);
  return value;
}
