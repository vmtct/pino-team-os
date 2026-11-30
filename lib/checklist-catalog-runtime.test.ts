import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {catalogPresentation,catalogWire,catalogCreateRetry,saveVerifiedCatalog,parseCatalogCreateRecord,prepareJournaledCatalogCreate,completeJournaledCatalogCreate,type CatalogCreateRecord,type CatalogCreateJournal,type CatalogInput} from "./checklist-catalog-runtime";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const a={itemId:id(1),label:"Desk",mode:"CHECK" as const,status:"DRAFT" as const,version:1},b={itemId:id(2),label:"Tools",mode:"CHECK_PHOTO" as const,status:"DRAFT" as const,version:1};
const input:CatalogInput={label:b.label,mode:b.mode,status:b.status};
test("PAP-2439 HO catalog has canonical IDs and preserves exact versions",()=>{
 assert.deepEqual(catalogWire(catalogPresentation([a,b])),[a,b]);
 assert.throws(()=>catalogPresentation([{...a,itemId:"checklist-local-1"}]),/UNVERIFIED/);
 assert.throws(()=>catalogPresentation([a,a]),/UNVERIFIED/);
});
test("PAP-2439 HO create preserves same request key after lost response and verifies exact catalog",async()=>{
 const retry=catalogCreateRetry(null,input,()=>"request-123"),same=catalogCreateRetry(retry,input,()=>{throw Error("new key");});
 assert.equal(same,retry);
 assert.throws(()=>catalogCreateRetry(retry,{...input,label:"Other"},()=>"request-456"),/RETRY_CONFLICT/);
 const calls:string[]=[],signal=new AbortController().signal;
 const ports={write:async(cmd:Parameters<Parameters<typeof saveVerifiedCatalog>[3]["write"]>[0])=>{assert.equal(cmd.method,"POST");if(cmd.method==="POST")calls.push(cmd.idempotencyKey);return b;},read:async()=>{if(calls.length===1)throw Error("response lost");return [a,b];}};
 await assert.rejects(saveVerifiedCatalog([a],input,{kind:"CREATE",key:retry.key},ports,signal),/response lost/);
 const result=await saveVerifiedCatalog([a],input,{kind:"CREATE",key:same.key},ports,signal);
 assert.deepEqual(calls,["request-123","request-123"]);assert.deepEqual(result.saved,b);
 await assert.rejects(saveVerifiedCatalog([a,b],input,{kind:"CREATE",key:same.key},ports,signal),/ID_CONFLICT/);
});
test("PAP-2439 HO catalog edit and lifecycle use CAS and fresh immutable readback",async()=>{
 const published={...a,status:"PUBLISHED" as const,version:2},change={label:a.label,mode:a.mode,status:published.status};
 const signal=new AbortController().signal;
 const ports={write:async(cmd:Parameters<Parameters<typeof saveVerifiedCatalog>[3]["write"]>[0])=>{assert.equal(cmd.method,"PATCH");if(cmd.method==="PATCH")assert.equal(cmd.body.expectedVersion,1);return published;},read:async()=>[published,b]};
 assert.deepEqual((await saveVerifiedCatalog([a,b],change,{kind:"UPDATE",itemId:a.itemId,expectedVersion:1},ports,signal)).saved,published);
 await assert.rejects(saveVerifiedCatalog([a,b],change,{kind:"UPDATE",itemId:a.itemId,expectedVersion:0},ports,signal),/STALE/);
 await assert.rejects(saveVerifiedCatalog([a,b],change,{kind:"UPDATE",itemId:a.itemId,expectedVersion:1},{...ports,read:async()=>[published,{...b,label:"Tampered"}]},signal),/READBACK_CONFLICT/);
 await assert.rejects(saveVerifiedCatalog([a,b],change,{kind:"UPDATE",itemId:a.itemId,expectedVersion:1},{...ports,read:async()=>[a,b]},signal),/READBACK_CONFLICT/);
 await assert.rejects(saveVerifiedCatalog([{...a,status:"RETIRED"},b],change,{kind:"UPDATE",itemId:a.itemId,expectedVersion:1},ports,signal),/UNVERIFIED/);
 const abort=new AbortController();abort.abort();
 await assert.rejects(saveVerifiedCatalog([a,b],change,{kind:"UPDATE",itemId:a.itemId,expectedVersion:1},ports,abort.signal),/abort/i);
});
test("PAP-2439 HO shared TDD editor does not use preview permission for runtime",()=>{
 const ui=readFileSync("app/ho/checklist/ChecklistContent.tsx","utf8"),schema=readFileSync("app/ho/checklist/schema.ts","utf8");
 assert.match(schema,/CHECKLIST_HO_VIEW="delivery.checklist.ho_view"/);
 assert.match(schema,/CHECKLIST_HO_MANAGE="delivery.checklist.ho_manage"/);
 assert.match(ui,/const viewKey=runtime\?CHECKLIST_HO_VIEW:CHECKLIST_PREVIEW,manageKey=runtime\?CHECKLIST_HO_MANAGE:CHECKLIST_PREVIEW/);
 assert.match(ui,/const canEdit=manage&&!busy&&!blocked&&!retryOnly/);
 assert.match(ui,/await saveVerifiedCatalog\(catalogWire\(current.current\),input,operation,runtime,signal\)/);
 assert.match(ui,/signal.throwIfAborted\(\);\s*const rows=catalogPresentation/);
 assert.match(ui,/!runtime&&<p role="status">M1/);
 assert.match(ui,/disabled=\{busy\|\|retryOnly\|\|blocked\}/);
});

test("PAP-2439 operation journal survives refresh with exact prior key, including committed-but-unread create",async()=>{
 let persisted:CatalogCreateRecord|null=null;
 const journal:CatalogCreateJournal={read:()=>persisted,claim:(_scope,row)=>{if(persisted)return false;persisted=JSON.parse(JSON.stringify(row)) as CatalogCreateRecord;return true;},clear:(_scope,row)=>{if(JSON.stringify(row)!==JSON.stringify(persisted))return false;persisted=null;return true;}};
 const scope="synthetic-ho-session",record=await prepareJournaledCatalogCreate(scope,null,[a],input,journal,()=>"request-123");
 const afterRefresh=parseCatalogCreateRecord(journal.read(scope),scope);
 assert.deepEqual(afterRefresh,record);
 assert.throws(()=>parseCatalogCreateRecord(journal.read(scope),"different-session"),/JOURNAL_INVALID/);
 await assert.rejects(prepareJournaledCatalogCreate(scope,null,[a,b],input,journal,()=>"new-request"),/JOURNAL_CHANGED/);
 await assert.rejects(prepareJournaledCatalogCreate(scope,afterRefresh,[a,b],{...input,label:"Different"},journal,()=>"new-request"),/RETRY_CONFLICT/);
 const resumed=await prepareJournaledCatalogCreate(scope,afterRefresh,[a,b],input,journal,()=>{throw Error("must not generate new key");});
 const signal=new AbortController().signal;
 const operation={kind:"CREATE" as const,key:resumed.key,initialItemIds:resumed.initialItemIds};
 await assert.rejects(saveVerifiedCatalog([a,b],input,operation,{write:async()=>b,read:async()=>{throw Error("lost");}},signal),/lost/);
 assert.deepEqual(journal.read(scope),record);
 const result=await saveVerifiedCatalog([a,b],input,operation,{write:async cmd=>{assert.equal(cmd.method,"POST");if(cmd.method==="POST")assert.equal(cmd.idempotencyKey,"request-123");return b;},read:async()=>[a,b]},signal);
 assert.deepEqual(result.saved,b);
 await completeJournaledCatalogCreate(record,journal);assert.equal(journal.read(scope),null);
 await assert.rejects(completeJournaledCatalogCreate(record,journal),/JOURNAL_CHANGED/);
});
test("PAP-2439 actual schema registry distinguishes read and manage from fixture",async()=>{
 const s=await import("../app/ho/checklist/schema"),{allows,allowsField}=await import("./workspace-schema/index");
 const context=(...keys:string[])=>({surface:"HO" as const,authorize:(key:string)=>keys.includes(key)});
 assert.equal(allows(s.runtimeChecklistSchema,context(s.CHECKLIST_PREVIEW),"read"),false);
 assert.equal(allows(s.runtimeChecklistSchema,context(s.CHECKLIST_HO_VIEW),"read"),true);
 assert.equal(allowsField(s.runtimeChecklistSchema,context(s.CHECKLIST_HO_VIEW),"name","display"),true);
 assert.equal(allowsField(s.runtimeChecklistSchema,context(s.CHECKLIST_HO_VIEW),"name","inlineEdit"),false);
 assert.equal(allows(s.runtimeChecklistSchema,context(s.CHECKLIST_HO_MANAGE),"create"),false);
 assert.equal(allows(s.runtimeChecklistSchema,context(s.CHECKLIST_HO_VIEW,s.CHECKLIST_HO_MANAGE),"create"),true);
 assert.equal(allowsField(s.runtimeChecklistSchema,context(s.CHECKLIST_HO_VIEW,s.CHECKLIST_HO_MANAGE),"name","inlineEdit"),true);
 assert.equal(allows(s.checklistSchema,context(s.CHECKLIST_PREVIEW),"edit"),true);
});
