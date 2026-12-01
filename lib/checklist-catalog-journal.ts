/** PAP-2439: durable HO create recovery, isolated per admitted opaque scope.
 * Browser storage is not authority. The caller must establish the scope
 * from the existing authenticated context and verify Core readback before
 * completion. Never persist credentials, media or session tokens. */
import {parseCatalogCreateRecord,sameCatalogCreateRecord,type CatalogCreateRecord,type CatalogCreateJournal} from "./checklist-catalog-runtime";
const dbName="pino-checklist-catalog-create-v1",storeName="pending";
const unavailable=()=>Error("CHECKLIST_CREATE_JOURNAL_UNAVAILABLE");
function scopeCheck(scope:string){parseCatalogCreateRecord(null,scope);}
function open(factory:IDBFactory):Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const r=factory.open(dbName,1);let settled=false;
  r.onupgradeneeded=()=>{r.result.createObjectStore(storeName);};
  r.onerror=()=>{settled=true;reject(r.error??unavailable());};
  r.onblocked=()=>{settled=true;reject(unavailable());};
  r.onsuccess=()=>{if(settled){r.result.close();return;}settled=true;resolve(r.result);};
 });
}
async function transaction<T>(factory:IDBFactory,mode:"readonly"|"readwrite",work:(store:IDBObjectStore,finish:(v:T)=>void,fail:(error:unknown)=>void)=>void):Promise<T>{
 const db=await open(factory);
 try{return await new Promise<T>((resolve,reject)=>{
  const tx=db.transaction(storeName,mode,{durability:"strict"});
  let value:T,ready=false;
  const fail=(error:unknown)=>{try{tx.abort();}catch{/* already terminal */}reject(error);};
  tx.onabort=()=>reject(tx.error??unavailable());
  tx.onerror=()=>reject(tx.error??unavailable());
  tx.oncomplete=()=>{if(ready)resolve(value);else reject(unavailable());};
  try{work(tx.objectStore(storeName),v=>{value=v;ready=true;},fail);}catch(error){fail(error);}
 });}finally{db.close();}
}
function record(scope:string,value:unknown):CatalogCreateRecord{
 const parsed=parseCatalogCreateRecord(value,scope);
 if(!parsed)throw unavailable();
 return parsed;
}
export function indexedCatalogCreateJournal(scope:string,factory:IDBFactory=indexedDB):CatalogCreateJournal{
 scopeCheck(scope);
 const verify=(candidate:string)=>{if(candidate!==scope)throw Error("CHECKLIST_CREATE_JOURNAL_SCOPE");};
 return Object.freeze({
  read:async(candidate:string)=>{
   verify(candidate);
   return transaction<CatalogCreateRecord|null>(factory,"readonly",(s,finish,fail)=>{
    const r=s.get(scope);
    r.onsuccess=()=>{try{finish(r.result===undefined?null:record(scope,r.result));}catch(error){fail(error);}};
   });
  },
  claim:async(candidate:string,value:CatalogCreateRecord)=>{
   verify(candidate);const expected=record(scope,value);
   return transaction<boolean>(factory,"readwrite",(s,finish,fail)=>{
    const r=s.get(scope);
    r.onsuccess=()=>{try{
     if(r.result!==undefined){record(scope,r.result);finish(false);return;}
     s.add(expected,scope);finish(true);
    }catch(error){fail(error);}};
   });
  },
  clear:async(candidate:string,value:CatalogCreateRecord)=>{
   verify(candidate);const expected=record(scope,value);
   return transaction<boolean>(factory,"readwrite",(s,finish,fail)=>{
    const r=s.get(scope);
    r.onsuccess=()=>{try{
     if(r.result===undefined||!sameCatalogCreateRecord(record(scope,r.result),expected)){finish(false);return;}
     s.delete(scope);finish(true);
    }catch(error){fail(error);}};
   });
  }
 });
}
