/** Only after actual Founder HO shell admission. No standalone route or permission grant. */
import {decideM1Preview} from "@/lib/m1-preview/admission.server";
import type {BoShellContext} from "@/lib/bo-shell-gate";
import {fixtureDefinitions,parseReviewIds,type PersonPlsReviewAdmission} from "./person-pls-review-model";
import {READ} from "./schema";
export function admitPersonPlsReview(environment:string|undefined,hostname:string,mode:string|undefined,rawIds:string|undefined,context:BoShellContext|null):PersonPlsReviewAdmission|undefined{
 const ids=parseReviewIds(rawIds);
 const authorized=context?.entitled===true&&typeof context.userId==="string"&&context.userId.length>0&&context.permissionKeys.includes(READ);
 if(!decideM1Preview({environment,hostname,surface:"HO",requested:true,featureEnabled:mode==="1",authenticated:authorized,surfaceAuthorized:authorized,featureReviewAuthorized:authorized,scopeAuthorized:authorized&&ids!==null}).allowed||!ids)return undefined;
 return fixtureDefinitions.map((f,i)=>({...f,id:ids[i]}));
}
