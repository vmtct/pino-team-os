/** PAP-2439: feature-local verified catalog command/readback adapter.
 * The caller supplies existing authorized ports. No identity, permission,
 * network admission or runtime activation is implied. */
import {createCatalogCommand,updateCatalogCommand,parseCatalog,parseCatalogWrite,type CatalogItem} from "./checklist-configuration-contract";
import type {ChecklistItem} from "./pap2439-checklist-fixture";
export type CatalogInput=Readonly<Pick<CatalogItem,"label"|"mode"|"status">>;
export type CatalogCommand=ReturnType<typeof createCatalogCommand>|ReturnType<typeof updateCatalogCommand>;
export type CatalogPorts={write:(command:CatalogCommand,signal:AbortSignal)=>Promise<unknown>;read:(signal:AbortSignal)=>Promise<unknown>};
export type CatalogCreateRetry=Readonly<{signature:string;key:string}>;
export function catalogPresentation(value:unknown):readonly ChecklistItem[]{
 return Object.freeze(parseCatalog(value).map(({itemId,...item})=>Object.freeze({id:itemId,...item})));
}
export function catalogWire(items:readonly ChecklistItem[]):readonly CatalogItem[]{
 return parseCatalog(items.map(({id,...item})=>({itemId:id,...item})));
}
export function catalogCreateRetry(prior:CatalogCreateRetry|null,input:CatalogInput,newKey:()=>string):CatalogCreateRetry{
 const body=createCatalogCommand(input,"validate-only").body;
 const signature=JSON.stringify([body.label,body.mode,body.status]);
 if(prior){if(prior.signature!==signature)throw Error("CHECKLIST_CREATE_RETRY_CONFLICT");return prior;}
 const key=newKey();createCatalogCommand(body,key);
 return Object.freeze({signature,key});
}
export async function saveVerifiedCatalog(before:unknown,input:CatalogInput,operation:Readonly<{kind:"CREATE";key:string;initialItemIds?:readonly string[]}|{kind:"UPDATE";itemId:string;expectedVersion:number}>,ports:CatalogPorts,signal:AbortSignal){
 signal.throwIfAborted();
 const catalog=parseCatalog(before);
 const old=operation.kind==="UPDATE"?catalog.find(item=>item.itemId===operation.itemId):undefined;
 if(operation.kind==="UPDATE"&&(!old||old.version!==operation.expectedVersion))throw Error("CHECKLIST_CATALOG_STALE");
 const command=operation.kind==="CREATE"?createCatalogCommand(input,operation.key):updateCatalogCommand(old!,input);
 const saved=parseCatalogWrite(await ports.write(command,signal),input,old);
 signal.throwIfAborted();
 if(operation.kind==="CREATE"&&(operation.initialItemIds??catalog.map(item=>item.itemId)).includes(saved.itemId))throw Error("CHECKLIST_CREATE_ID_CONFLICT");
 const current=parseCatalog(await ports.read(signal));
 signal.throwIfAborted();
 const equal=(a:CatalogItem,b:CatalogItem)=>a.itemId===b.itemId&&a.version===b.version&&a.label===b.label&&a.mode===b.mode&&a.status===b.status;
 if(!current.some(item=>equal(item,saved))||catalog.some(item=>{const next=current.find(row=>row.itemId===item.itemId);return !next||next.version<item.version||next.version===item.version&&!equal(item,next);}))throw Error("CHECKLIST_CATALOG_READBACK_CONFLICT");
 return Object.freeze({saved,catalog:current});
}

/** No persistence is supplied here. The admitted caller must bind the journal
 * to an opaque principal/environment scope, retain it across refresh, and
 * provide atomic absent-only claim and exact-match clear. Never store tokens. */
export type CatalogCreateRecord=Readonly<{scope:string;key:string;input:CatalogInput;initialItemIds:readonly string[]}>;
export type CatalogCreateJournal=Readonly<{read:(scope:string)=>unknown;claim:(scope:string,record:CatalogCreateRecord)=>boolean|Promise<boolean>;clear:(scope:string,record:CatalogCreateRecord)=>boolean|Promise<boolean>}>;
const canonicalId=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function validScope(scope:string){if(typeof scope!=="string"||scope.length<1||scope.length>200||scope!==scope.trim())throw Error("CHECKLIST_CREATE_JOURNAL_SCOPE");}
export function parseCatalogCreateRecord(value:unknown,scope:string):CatalogCreateRecord|null{
 validScope(scope);
 if(value===null)return null;
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("CHECKLIST_CREATE_JOURNAL_INVALID");
 const r=value as Record<string,unknown>;
 if(Object.keys(r).length!==4||r.scope!==scope||typeof r.key!=="string"||!Array.isArray(r.initialItemIds))throw Error("CHECKLIST_CREATE_JOURNAL_INVALID");
 const ids:unknown[]=r.initialItemIds;
 if(!ids.every((id):id is string=>typeof id==="string"&&canonicalId.test(id))||new Set(ids).size!==ids.length)throw Error("CHECKLIST_CREATE_JOURNAL_INVALID");
 const command=createCatalogCommand(r.input as CatalogInput,r.key);
 if(command.body.status!=="DRAFT")throw Error("CHECKLIST_CREATE_JOURNAL_INVALID");
 return Object.freeze({scope,key:command.idempotencyKey,input:command.body,initialItemIds:Object.freeze([...ids].sort())});
}
export function sameCatalogCreateRecord(a:CatalogCreateRecord|null,b:CatalogCreateRecord|null){return JSON.stringify(a)===JSON.stringify(b);}
export async function prepareJournaledCatalogCreate(scope:string,expected:CatalogCreateRecord|null,before:unknown,input:CatalogInput,journal:CatalogCreateJournal,newKey:()=>string):Promise<CatalogCreateRecord>{
 const actual=parseCatalogCreateRecord(await journal.read(scope),scope);
 if(!sameCatalogCreateRecord(expected,actual))throw Error("CHECKLIST_CREATE_JOURNAL_CHANGED");
 if(actual){
  const candidate=catalogCreateRetry(null,input,()=>actual.key);
  if(candidate.signature!==catalogCreateRetry(null,actual.input,()=>actual.key).signature)throw Error("CHECKLIST_CREATE_RETRY_CONFLICT");
  return actual;
 }
 const retry=catalogCreateRetry(null,input,newKey);
 const record=parseCatalogCreateRecord({scope,key:retry.key,input,initialItemIds:parseCatalog(before).map(item=>item.itemId)},scope)!;
 if(!await journal.claim(scope,record)||!sameCatalogCreateRecord(record,parseCatalogCreateRecord(await journal.read(scope),scope)))throw Error("CHECKLIST_CREATE_JOURNAL_CHANGED");
 return record;
}
export async function completeJournaledCatalogCreate(record:CatalogCreateRecord,journal:CatalogCreateJournal){
 if(!sameCatalogCreateRecord(record,parseCatalogCreateRecord(await journal.read(record.scope),record.scope))||!await journal.clear(record.scope,record)||parseCatalogCreateRecord(await journal.read(record.scope),record.scope)!==null)throw Error("CHECKLIST_CREATE_JOURNAL_CHANGED");
}
