/** PAP-2816: M1B read adapter. No mutation, no fixture fallback, no new auth. */
import {CANONICAL_PERSON_ID,PERSON_ACCOUNT_M1B_CENTER,PERSON_ACCOUNT_PATH,projectPersonAccountRead,personAccountReadRequest,type PersonAccountReadRow,type AccountRole} from "@/lib/bo-person-account-read-contract";
import type {SurfaceSession} from "@/lib/workspace-adapters/session";
export type ReaderSession=Pick<SurfaceSession,"scope"|"origin"|"context"|"transport"|"refresh">;
const origin="https://bo.staging.pinohouse.art",center=PERSON_ACCOUNT_M1B_CENTER,limit=50,maximumPages=4;
const id=CANONICAL_PERSON_ID,roleSet=new Set<AccountRole>(["Student","Parent","Guest","Staff"]);
export type PickerPerson={personId:string;personVersion:number;fullName:string|null;age:number|null;mobileLastFour:string|null;mobileDisplay:string|null;roles:AccountRole[]};
export type AccountReviewRead={accounts:PersonAccountReadRow[];candidates:PickerPerson[];canCreate:boolean;pickerAvailable:boolean};
const fail=()=>{throw Error("Person Account scope or response not verified");};
function dict(value:unknown):Record<string,unknown>{if(!value||typeof value!=="object"||Array.isArray(value))return fail();return value as Record<string,unknown>;}
const canonical=(value:unknown):value is string=>typeof value==="string"&&id.test(value);
const validName=(value:unknown):value is string|null=>value===null||typeof value==="string"&&value.trim().length>0&&value.length<=512;
const validInteger=(value:unknown,min:number,max=Number.MAX_SAFE_INTEGER):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=min&&value<=max;
function pickerRow(value:unknown):PickerPerson{
 const p=dict(value);
 if(!canonical(p.personId)||!validInteger(p.personVersion,1)||!validName(p.fullName)||p.displayName!==p.fullName||
   !(p.age===null||validInteger(p.age,0,200))||!(p.mobileLastFour===null||typeof p.mobileLastFour==="string"&&/^\d{4}$/.test(p.mobileLastFour))||
   !Array.isArray(p.roles)||p.roles.length<1||p.roles.length>4||new Set(p.roles).size!==p.roles.length||!p.roles.every(x=>roleSet.has(x as AccountRole)))return fail();
 const roles=p.roles as AccountRole[];
 if(p.roleEligibility!==(roles.some(r=>r!=="Staff")?"ELIGIBLE_ACTOR_LINK":"STAFF_ONLY"))return fail();
 const mobileDisplay=p.mobileDisplay==null?null:typeof p.mobileDisplay==="string"&&/^\+[1-9]\d{6,14}$/.test(p.mobileDisplay)&&p.mobileDisplay.slice(-4)===p.mobileLastFour?p.mobileDisplay:fail();
 return{personId:p.personId,personVersion:p.personVersion,fullName:p.fullName,age:p.age,mobileLastFour:p.mobileLastFour,mobileDisplay,roles};
}
function page<T extends {personId:string}>(items:unknown,next:unknown,after:string|null,decode:(x:unknown)=>T){
 if(!Array.isArray(items)||items.length>limit)return fail();
 const result=items.map(decode);
 let last=after??"";
 for(const row of result){if(row.personId<=last)return fail();last=row.personId;}
 if(!(next===null||canonical(next)&&result.length===limit&&next===result.at(-1)?.personId))return fail();
 return{items:result,next:next as string|null};
}
const sameRoles=(a:readonly AccountRole[],b:readonly AccountRole[])=>a.length===b.length&&a.every(x=>b.includes(x));
/** Exact Person+version+role scope. Never join by phone/name alone or infer missing contact. */
export function authorizedContact(account:PersonAccountReadRow,picker:PickerPerson|undefined):PersonAccountReadRow{
 if(account.mobileDisplay||!picker||account.personId!==picker.personId||account.personVersion!==picker.personVersion||
    account.fullName!==picker.fullName||account.mobileLastFour!==picker.mobileLastFour||!sameRoles(account.roles,picker.roles)||!picker.mobileDisplay)return account;
 return {...account,mobileDisplay:picker.mobileDisplay};
}
async function attest(session:ReaderSession,actorId:string,signal:AbortSignal){
 signal.throwIfAborted();
 if(session.origin!==origin||session.scope.surface!=="BO"||session.scope.centerId!==center||!canonical(actorId))return fail();
 const current=await session.refresh(signal);
 if(current.userId!==actorId||!session.context.authorize("team.bo.access")||!session.context.authorize("identity.person_account.view"))return fail();
 signal.throwIfAborted();
}
async function get(session:ReaderSession,path:string,signal:AbortSignal){
 signal.throwIfAborted();
 const res=await session.transport("/api/bo/"+path,{method:"GET",signal,cache:"no-store"});
 signal.throwIfAborted();
 return res;
}
function decodeProjectedPage(raw:unknown,query:URLSearchParams):{items:PersonAccountReadRow[];next:string|null}{
 const payload=dict(raw),data=dict(payload.data);
 if(data.scopeCenterId!==center||!Array.isArray(data.items))return fail();
 // The BFF's positive projection drops the redundant compatibility label.
 // Reconstitute only deterministic validation fields, not data or authority.
 const items=data.items.map(x=>{const row=dict(x);return{...row,displayName:row.fullName,roleEligibility:Array.isArray(row.roles)&&row.roles.some(v=>v!=="Staff")?"ELIGIBLE_ACTOR_LINK":"STAFF_ONLY"};});
 const parsed=projectPersonAccountRead({data:{...data,items}},personAccountReadRequest(PERSON_ACCOUNT_PATH,new URL(origin+"/api/bo/"+PERSON_ACCOUNT_PATH+"?"+query)));
 const result=parsed.data;
 if(!("items" in result)||!Array.isArray(result.items)||!(result.nextPersonId===null||canonical(result.nextPersonId)))return fail();
 return{items:result.items,next:result.nextPersonId};
}
async function collectAccounts(session:ReaderSession,signal:AbortSignal){
 const all:PersonAccountReadRow[]=[];let cursor:string|null=null;
 for(let i=0;i<maximumPages;i++){
  const q=new URLSearchParams({centerId:center,limit:String(limit)});if(cursor)q.set("afterPersonId",cursor);
  const response=await get(session,PERSON_ACCOUNT_PATH+"?"+q,signal);
  if(!response.ok)return fail();
  const p=decodeProjectedPage(await response.json(),q);all.push(...p.items);
  cursor=p.next;if(cursor===null)return all;
 }
 return fail(); // do not present a partial list as complete
}
async function collectPicker(session:ReaderSession,signal:AbortSignal){
 const all:PickerPerson[]=[];let cursor:string|null=null;
 for(let i=0;i<maximumPages;i++){
  const q=new URLSearchParams({centerId:center,limit:String(limit)});if(cursor)q.set("afterPersonId",cursor);
  const response=await get(session,"identity/afterschool-users/person-options?"+q,signal);
  if(response.status===403&&i===0)return null;
  if(!response.ok)return fail();
  const d=dict(dict(await response.json()).data);if(d.scopeCenterId!==center)return fail();
  const p:{items:PickerPerson[];next:string|null}=page<PickerPerson>(d.items,d.nextPersonId,cursor,pickerRow);all.push(...p.items);cursor=p.next;
  if(cursor===null)return all;
 }
 return fail();
}
/** Only a separately verified synthetic Person can be offered for the later scoped
 * M1B interaction. No fixture identity is inferred by name, phone, or label. */
export async function loadPersonAccountReview(session:ReaderSession,actorId:string,fixturePersonId:string|null,signal:AbortSignal):Promise<AccountReviewRead>{
 if(fixturePersonId!==null&&!canonical(fixturePersonId))return fail();
 await attest(session,actorId,signal);
 const accounts=await collectAccounts(session,signal);
 const picker=await collectPicker(session,signal);
 await attest(session,actorId,signal);
 const byId=new Map((picker??[]).map(p=>[p.personId,p]));
 const canCreate=Boolean(picker&&fixturePersonId&&session.context.authorize("identity.person_account.create"));
 const candidates=canCreate?(picker??[]).filter(p=>p.personId===fixturePersonId&&p.roles.includes("Parent")&&!accounts.some(a=>a.personId===p.personId)):[];
 return {accounts:accounts.map(a=>authorizedContact(a,byId.get(a.personId))),candidates,canCreate:canCreate&&candidates.length===1,pickerAvailable:picker!==null};
}

/** A persisted row's Detail is re-read from Core, never reconstructed from the table. */
export async function loadPersonAccountReviewDetail(session:ReaderSession,actorId:string,personId:string,signal:AbortSignal):Promise<PersonAccountReadRow>{
 if(!canonical(personId))return fail();
 await attest(session,actorId,signal);
 const path=PERSON_ACCOUNT_PATH+"/"+personId,q=new URLSearchParams({centerId:center});
 const res=await get(session,path+"?"+q,signal);
 if(!res.ok)return fail();
 const d=dict(dict(await res.json()).data);
 if(d.scopeCenterId!==center||d.personId!==personId)return fail();
 const raw={...d,displayName:d.fullName,roleEligibility:Array.isArray(d.roles)&&d.roles.some(x=>x!=="Staff")?"ELIGIBLE_ACTOR_LINK":"STAFF_ONLY"};
 const parsed=projectPersonAccountRead({data:raw},personAccountReadRequest(path,new URL(origin+"/api/bo/"+path+"?"+q)));
 if(!("personId" in parsed.data))return fail();
 const picker=await collectPicker(session,signal);
 await attest(session,actorId,signal);
 return authorizedContact(parsed.data,(picker??[]).find(x=>x.personId===personId));
}
