// PAP-2032: pure native read descriptor for future BO facade composition.
// This does not admit a route, grant permission, perform IO or determine economy mode.
import {parsePersonWishBoPage,parsePersonWishBoDetail} from "./person-pls-wish-bo-contract";
const origin="https://bo.staging.pinohouse.art",root="/api/bo/pinoria/person-pls-wish/events",core="pinoria/person-pls-wish/events";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const fail=():never=>{throw Error("PERSON_WISH_READ_CONTRACT_INVALID");};
const canonical=(v:unknown):string=>typeof v==="string"&&uuid.test(v)?v:fail();
type Cursor=Readonly<{createdAt:string;eventId:string}>;
type Scope=Readonly<{centerId:string;personId?:string}>;
type List=Readonly<{method:"GET";path:string;resource:Readonly<{centerId:string}>;body:Readonly<{limit:number;personId?:string;before?:Cursor}>}>;
type Detail=Readonly<{method:"GET";path:string;resource:Readonly<{centerId:string}>}>;
export type PersonWishReadPlan=Readonly<{kind:"list";scope:Scope;request:List}|{kind:"detail";scope:Scope;eventId:string;request:Detail}>;
export function planPersonWishRead(input:{url:string;method:string;environment:string;mode:string;hasIdempotencyKey?:boolean}):PersonWishReadPlan{
 if(input.environment!=="staging"||input.mode!=="PERSON"||input.method!=="GET"||input.hasIdempotencyKey||input.url.length>2048||!input.url.startsWith(origin+root)||/[\r\n\t#]/.test(input.url))return fail();
 let u:URL;try{u=new URL(input.url);}catch{return fail();}
 if(u.origin!==origin||u.username||u.password||u.hash||input.url.split("?")[0]!==origin+u.pathname)return fail();
 const isList=u.pathname===root;
 if(!isList&&!u.pathname.startsWith(root+"/"))return fail();
 const eventId=isList?null:canonical(u.pathname.slice(root.length+1));
 const q=u.searchParams,allowed=isList?["centerId","limit","personId","beforeCreatedAt","beforeEventId"]:["centerId"];
 for(const k of q.keys())if(!allowed.includes(k)||q.getAll(k).length!==1)return fail();
 const centerId=canonical(q.get("centerId")),resource=Object.freeze({centerId});
 if(eventId)return Object.freeze({kind:"detail",scope:Object.freeze({centerId}),eventId,request:Object.freeze({method:"GET",path:core+"/"+eventId,resource})});
 const rawLimit=q.get("limit")??"50",limit=Number(rawLimit),person=q.get("personId"),createdAt=q.get("beforeCreatedAt"),beforeId=q.get("beforeEventId");
 if(!/^[1-9][0-9]{0,2}$/.test(rawLimit)||limit>100||(createdAt===null)!==(beforeId===null))return fail();
 const personId=person===null?undefined:canonical(person);
 let before:Cursor|undefined;
 if(createdAt!==null){if(!Number.isFinite(Date.parse(createdAt))||new Date(createdAt).toISOString()!==createdAt)return fail();before=Object.freeze({createdAt,eventId:canonical(beforeId)});}
 return Object.freeze({kind:"list",scope:Object.freeze({centerId,...(personId?{personId}:{})}),request:Object.freeze({method:"GET",path:core,resource,body:Object.freeze({limit,...(personId?{personId}:{}),...(before?{before}:{})})})});
}
export function decodePersonWishRead(plan:PersonWishReadPlan,result:{status:number;body:unknown}){
 if(result.status!==200||!result.body||typeof result.body!=="object"||Array.isArray(result.body)||!("data" in result.body))return fail();
 return plan.kind==="list"?parsePersonWishBoPage(result.body.data,plan.scope,plan.request.body.limit,plan.request.body.before):parsePersonWishBoDetail(result.body.data,plan.scope,plan.eventId);
}
