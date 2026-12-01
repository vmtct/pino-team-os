/** PAP-1568: durable pending Guest command identity. Local storage is NOT authority.
 * One pending attempt per authenticated actor on this origin; no names or credentials.
 */
import type {GuestHouseIntent} from "./reception-guest-intent";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const id=(v:unknown):v is string=>typeof v==="string"&&uuid.test(v);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const version=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0;
const invalid=()=>Error("INVALID_GUEST_ATTEMPT_JOURNAL");
export const ADULT_EXIT_REASON="Xác minh khách trưởng thành đã ra về tại quầy.";
export function parseGuestAttempt(value:unknown,actor:string):GuestHouseIntent{
 if(!id(actor)||!object(value)||!exact(value,["actorId","key","command"])||value.actorId!==actor||typeof value.key!=="string"||!/^[A-Za-z0-9._:-]{1,128}$/.test(value.key)||!object(value.command))throw invalid();
 const c=value.command;
 if(!id(c.centerId)||!id(c.personId)||!id(c.guestId))throw invalid();
 const scope={centerId:c.centerId,personId:c.personId,guestId:c.guestId};
 if(c.action==="CHECK_IN"&&exact(c,["centerId","personId","guestId","action","expectedGuestVersion","expectedPersonVersion"])&&version(c.expectedGuestVersion)&&version(c.expectedPersonVersion))
  return{actorId:actor,key:value.key,command:{...scope,action:"CHECK_IN",expectedGuestVersion:c.expectedGuestVersion,expectedPersonVersion:c.expectedPersonVersion}};
 if(c.action==="CHECK_OUT"&&exact(c,["centerId","personId","guestId","action","expectedVisitId","expectedVersion","verifiedAdultExit","reason"])&&id(c.expectedVisitId)&&c.expectedVersion===1&&c.verifiedAdultExit===true&&c.reason===ADULT_EXIT_REASON)
  return{actorId:actor,key:value.key,command:{...scope,action:"CHECK_OUT",expectedVisitId:c.expectedVisitId,expectedVersion:1,verifiedAdultExit:true,reason:ADULT_EXIT_REASON}};
 throw invalid();
}
const same=(a:GuestHouseIntent,b:GuestHouseIntent)=>JSON.stringify(a)===JSON.stringify(b);
export type GuestHouseJournal=Readonly<{read:()=>Promise<GuestHouseIntent|null>;reserve:(a:GuestHouseIntent)=>Promise<void>;complete:(a:GuestHouseIntent)=>Promise<void>}>;
export async function reserveGuestAttempt(journal:GuestHouseJournal,candidate:GuestHouseIntent):Promise<GuestHouseIntent>{
 const a=parseGuestAttempt(candidate,candidate.actorId),existing=await journal.read();
 if(existing&&!same(parseGuestAttempt(existing,a.actorId),a))throw Error("GUEST_ATTEMPT_ALREADY_PENDING");
 await journal.reserve(a);
 const confirmed=await journal.read();
 if(!confirmed||!same(parseGuestAttempt(confirmed,a.actorId),a))throw Error("GUEST_ATTEMPT_NOT_DURABLE");
 return a;
}
function open(factory:IDBFactory):Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const r=factory.open("pino-reception-guest-attempt-v1",1);let settled=false;
  r.onupgradeneeded=()=>{r.result.createObjectStore("pending");};
  r.onerror=()=>{settled=true;reject(r.error??invalid());};
  r.onblocked=()=>{settled=true;reject(invalid());};
  r.onsuccess=()=>{if(settled){r.result.close();return;}settled=true;resolve(r.result);};
 });
}
async function tx<T>(factory:IDBFactory,mode:"readonly"|"readwrite",work:(s:IDBObjectStore,finish:(v:T)=>void,fail:(e:unknown)=>void)=>void):Promise<T>{
 const db=await open(factory);
 try{return await new Promise<T>((resolve,reject)=>{
  const t=db.transaction("pending",mode,{durability:"strict"});let value:T,ready=false;
  const fail=(e:unknown)=>{try{t.abort();}catch{/* terminal */}reject(e);};
  t.onabort=()=>reject(t.error??invalid());t.onerror=()=>reject(t.error??invalid());
  t.oncomplete=()=>{if(ready)resolve(value);else reject(invalid());};
  try{work(t.objectStore("pending"),v=>{value=v;ready=true;},fail);}catch(e){fail(e);}
 });}finally{db.close();}
}
export function indexedGuestHouseJournal(actor:string,factory:IDBFactory=indexedDB):GuestHouseJournal{
 if(!id(actor))throw invalid();
 return Object.freeze({
  read:()=>tx<GuestHouseIntent|null>(factory,"readonly",(s,finish,fail)=>{
   const r=s.get(actor);r.onsuccess=()=>{try{finish(r.result===undefined?null:parseGuestAttempt(r.result,actor));}catch(e){fail(e);}};
  }),
  reserve:async(candidate:GuestHouseIntent)=>{
   const a=parseGuestAttempt(candidate,actor);
   return tx<void>(factory,"readwrite",(s,finish,fail)=>{
    const r=s.get(actor);r.onsuccess=()=>{try{
     if(r.result!==undefined){if(!same(parseGuestAttempt(r.result,actor),a))throw Error("GUEST_ATTEMPT_ALREADY_PENDING");finish(undefined);return;}
     s.add(a,actor);finish(undefined);
    }catch(e){fail(e);}};
   });
  },
  complete:async(candidate:GuestHouseIntent)=>{
   const a=parseGuestAttempt(candidate,actor);
   return tx<void>(factory,"readwrite",(s,finish,fail)=>{
    const r=s.get(actor);r.onsuccess=()=>{try{
     if(r.result===undefined||!same(parseGuestAttempt(r.result,actor),a))throw Error("GUEST_ATTEMPT_CHANGED");
     s.delete(actor);finish(undefined);
    }catch(e){fail(e);}};
   });
  }
 });
}

/** Explicit recovery never derives a fresh command from a lookup result.
 * The stored original command is the only input, and the UI selection is
 * checked against a fresh journal read before any retry.
 */
export async function readGuestAttemptForRecovery(journal:GuestHouseJournal,shown:GuestHouseIntent,actor:string,center:string):Promise<GuestHouseIntent>{
 const expected=parseGuestAttempt(shown,actor);
 if(!id(center)||expected.command.centerId!==center)throw Error("GUEST_ATTEMPT_SCOPE_CHANGED");
 const raw=await journal.read();
 if(!raw)throw Error("GUEST_ATTEMPT_CHANGED");
 const current=parseGuestAttempt(raw,actor);
 if(!same(current,expected))throw Error("GUEST_ATTEMPT_CHANGED");
 return current;
}
