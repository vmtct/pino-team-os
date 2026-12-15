/** PAP-2816 M1B: narrowly scoped read-only native Person Account contract.
 * Canonical Core remains the record/relationship/ACL authority. No create or PIN route. */
export const PERSON_ACCOUNT_M1B_CENTER = "01a2724a-8c36-7c8f-ad95-d9e3521fff6d";
export const PERSON_ACCOUNT_PATH = "identity/person-accounts";
export const CANONICAL_PERSON_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const id = CANONICAL_PERSON_ID;
export const personAccountDetailPath = new RegExp("^"+PERSON_ACCOUNT_PATH+"/("+id.source.slice(1,-1)+")$");
export type AccountRole = "Student"|"Parent"|"Guest"|"Staff";
export type AccountStatus = "ACTIVE"|"SUSPENDED"|"DISABLED";
const roles = new Set<AccountRole>(["Student","Parent","Guest","Staff"]);
const statuses = new Set<AccountStatus>(["ACTIVE","SUSPENDED","DISABLED"]);
type Dict = Record<string,unknown>;
function invalid():never{throw new RangeError("Invalid Person Account read scope or response");}
function object(x:unknown):Dict{
 if(!x||typeof x!=="object"||Array.isArray(x))invalid();
 return x as Dict;
}
function str(x:unknown):string{if(typeof x!=="string"||!x.trim()||x.length>512)invalid();return x;}
function nullableString(x:unknown):string|null{return x===null?null:str(x);}
function canonical(x:unknown):string{if(typeof x!=="string"||!id.test(x))invalid();return x;}
function integer(x:unknown,min:number,max=Number.MAX_SAFE_INTEGER):number{if(typeof x!=="number"||!Number.isSafeInteger(x)||x<min||x>max)invalid();return x;}
function bool(x:unknown):boolean{if(typeof x!=="boolean")invalid();return x;}
function timestamp(x:unknown):string{if(typeof x!=="string"||!Number.isFinite(Date.parse(x))||new Date(x).toISOString()!==x)invalid();return x;}
export function isPersonAccountReadPath(path:string):boolean{return path===PERSON_ACCOUNT_PATH||personAccountDetailPath.test(path);}
export function personAccountReadRequest(path:string,url:URL){
 if(!isPersonAccountReadPath(path)||url.pathname!=="/api/bo/"+path)invalid();
 const detail=personAccountDetailPath.exec(path),params=url.searchParams;
 const permitted=detail?["centerId"]:["centerId","limit","afterPersonId","search"];
 for(const k of params.keys())if(!permitted.includes(k)||params.getAll(k).length!==1)invalid();
 const centerId=canonical(params.get("centerId")),q=new URLSearchParams();
 const limitRaw=params.get("limit"),after=params.get("afterPersonId"),rawSearch=params.get("search");
 let limit=25;
 if(limitRaw!==null){if(!/^(?:[1-9]|[1-4][0-9]|50)$/.test(limitRaw))invalid();limit=Number(limitRaw);q.set("limit",limitRaw);}
 if(after!==null)q.set("afterPersonId",canonical(after));
 if(rawSearch!==null){if(rawSearch.length>120||/[\u0000-\u001f\u007f]/.test(rawSearch))invalid();const search=rawSearch.trim().replace(/\s+/g," ");if(search)q.set("search",search);}
 return {centerId,personId:detail?.[1]??null,limit,afterPersonId:after,core:{method:"GET" as const,path:path+(q.size?"?"+q.toString():""),resource:{centerId}}};
}
export type PersonAccountReadRow = {
 personId:string;personVersion:number;fullName:string|null;age:number|null;mobileLastFour:string|null;mobileDisplay:string|null;roles:AccountRole[];
 account:{status:AccountStatus;createdAt:string;createdBy:string|null;updatedAt:string;updatedBy:string|null;version:number;createdCenterId:string};
 loginReadiness:{mobileVerified:boolean;credentialReady:boolean;ready:boolean};
};
export function projectPersonAccount(value:unknown):PersonAccountReadRow{
 const x=object(value),a=object(x.account),r=object(x.loginReadiness);
 const personId=canonical(x.personId),personVersion=integer(x.personVersion,1),fullName=nullableString(x.fullName);
 if(x.displayName!==fullName)invalid();
 const age=x.age===null?null:integer(x.age,0,200);
 const mobileLastFour=x.mobileLastFour===null?null:typeof x.mobileLastFour==="string"&&/^\d{4}$/.test(x.mobileLastFour)?x.mobileLastFour:invalid();
 const mobileDisplay=x.mobileDisplay==null?null:typeof x.mobileDisplay==="string"&&/^\+[1-9]\d{6,14}$/.test(x.mobileDisplay)&&x.mobileDisplay.slice(-4)===mobileLastFour?x.mobileDisplay:invalid();
 if(!Array.isArray(x.roles)||x.roles.length<1||x.roles.length>4||new Set(x.roles).size!==x.roles.length||!x.roles.every(v=>roles.has(v as AccountRole)))invalid();
 const accountRoles=x.roles as AccountRole[];
 if(x.roleEligibility!==(accountRoles.some(v=>v!=="Staff")?"ELIGIBLE_ACTOR_LINK":"STAFF_ONLY"))invalid();
 if(!statuses.has(a.status as AccountStatus))invalid();
 const status=a.status as AccountStatus,mobileVerified=bool(r.mobileVerified),credentialReady=bool(r.credentialReady),ready=bool(r.ready);
 if(ready!==(status==="ACTIVE"&&mobileVerified&&credentialReady))invalid();
 // Deliberate positive projection: do not relay raw Core bodies, secret fields,
 // internal actor IDs, legacy PINs, labels, or arbitrary additional properties.
 return {personId,personVersion,fullName,age,mobileLastFour,mobileDisplay,roles:accountRoles,
 account:{status,createdAt:timestamp(a.createdAt),createdBy:nullableString(a.createdBy),updatedAt:timestamp(a.updatedAt),updatedBy:nullableString(a.updatedBy),version:integer(a.version,1),createdCenterId:canonical(a.createdCenterId)},
 loginReadiness:{mobileVerified,credentialReady,ready}};
}
export function projectPersonAccountRead(body:unknown,request:ReturnType<typeof personAccountReadRequest>){
 const data=object(object(body).data);
 if(data.scopeCenterId!==request.centerId)invalid();
 if(request.personId){
  const row=projectPersonAccount(data);
  if(row.personId!==request.personId)invalid();
  return {data:{...row,scopeCenterId:request.centerId}};
 }
 if(!Array.isArray(data.items)||data.items.length>request.limit)invalid();
 const items=data.items.map(projectPersonAccount);
 let prior=request.afterPersonId??"";
 for(const row of items){if(row.personId<=prior)invalid();prior=row.personId;}
 const next=data.nextPersonId===null?null:canonical(data.nextPersonId);
 if(next!==null&&(items.length!==request.limit||next!==items.at(-1)?.personId))invalid();
 return {data:{scopeCenterId:request.centerId,items,nextPersonId:next}};
}
