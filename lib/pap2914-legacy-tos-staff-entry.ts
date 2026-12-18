import {isTosVNextCenterAuthorized,tosVNextScopedHref} from "./tos-vnext-canonical-entry";
/** PAP-2914: legacy Staff entry is navigation only; canonical page independently authenticates. */
export function legacyTosStaffDestination(query:Record<string,string|string[]|undefined>,actor:{staffMemberId?:unknown;founderMode?:unknown;centers?:unknown}):string|null{
 if(typeof actor.staffMemberId!=="string"||!actor.staffMemberId||actor.founderMode===true||!Array.isArray(actor.centers))return null;
 const keys=Object.keys(query).filter(k=>query[k]!==undefined);
 if(keys.length===0)return "/tos";
 if(keys.some(k=>k!=="centerId"&&k!=="from"))return null;
 const center=query.centerId;
 if(typeof center!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(center)||!isTosVNextCenterAuthorized(center,actor.centers))return null;
 if(query.from===undefined)return tosVNextScopedHref("/tos",center);
 if(query.from==="extra-time")return tosVNextScopedHref("/tos/shift/income",center);
 return null;
}
