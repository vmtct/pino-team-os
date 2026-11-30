import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {indexedCatalogCreateJournal} from "./checklist-catalog-journal";
import {prepareJournaledCatalogCreate,completeJournaledCatalogCreate,parseCatalogCreateRecord,type CatalogCreateJournal,type CatalogCreateRecord} from "./checklist-catalog-runtime";
const scope="synthetic-checklist-scope",input={label:"Desk",mode:"CHECK" as const,status:"DRAFT" as const};
test("PAP-2439 waits for durable claim before making create key available",async()=>{
 let stored:CatalogCreateRecord|null=null,release:()=>void=()=>{},claimStarted=false;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 const journal:CatalogCreateJournal={read:async()=>stored,claim:async(_scope,row)=>{claimStarted=true;await gate;stored=row;return true;},clear:async(_scope,row)=>{assert.deepEqual(row,stored);stored=null;return true;}};
 let finished=false;
 const pending=prepareJournaledCatalogCreate(scope,null,[],input,journal,()=>"request-123").then(row=>{finished=true;return row;});
 await Promise.resolve();await Promise.resolve();
 assert.equal(claimStarted,true);assert.equal(finished,false);release();
 const row=await pending;assert.deepEqual(stored,row);
 await completeJournaledCatalogCreate(row,journal);assert.equal(stored,null);
});
test("PAP-2439 asynchronous journal conflict and failure never yield fresh create identity",async()=>{
 const row=parseCatalogCreateRecord({scope,key:"request-123",input,initialItemIds:[]},scope)!;
 const racing:CatalogCreateJournal={read:async()=>null,claim:async()=>false,clear:async()=>false};
 await assert.rejects(prepareJournaledCatalogCreate(scope,null,[],input,racing,()=>"request-456"),/JOURNAL_CHANGED/);
 const rejected={...racing,read:async()=>{throw Error("storage unavailable");}};
 await assert.rejects(prepareJournaledCatalogCreate(scope,null,[],input,rejected,()=>"request-456"),/storage unavailable/);
 const deniedClear={...racing,read:async()=>row};
 await assert.rejects(completeJournaledCatalogCreate(row,deniedClear),/JOURNAL_CHANGED/);
});
test("PAP-2439 IndexedDB adapter rejects foreign scope and unavailable database",async()=>{
 const factory={open(){throw Error("blocked storage");}} as unknown as IDBFactory;
 const journal=indexedCatalogCreateJournal(scope,factory);
 await assert.rejects(async()=>journal.read("other-scope"),/JOURNAL_SCOPE/);
 await assert.rejects(async()=>journal.read(scope),/blocked storage/);
 const source=readFileSync("lib/checklist-catalog-journal.ts","utf8");
 assert.match(source,/pino-checklist-catalog-create-v1/);
 assert.match(source,/durability:"strict"/);
 assert.match(source,/tx.oncomplete/);
 assert.match(source,/s.add\(expected,scope\)/);
 assert.match(source,/sameCatalogCreateRecord\(record\(scope,r.result\),expected\)/);
});
