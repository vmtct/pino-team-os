/** PAP-2676 + PAP-2418: exact server-selected canonical synthetic Staff M1B.
 * Navigation and compatibility translation only. This module confers no auth. */
import {parseStaffLocalRoute,staffLocalRouteSearch} from "./staff-local-route-state";
import {parseHoStaffView} from "./staff-navigation-view";
import {STAFF_HO_REVIEW_ORIGIN,STAFF_REVIEW_QUERY,staffStageReviewEnabled,staffStageReviewUrl,type StaffReviewEnv} from "./staff-stage-review-route";
export const STAFF_COMBINED_M1B_PATH="/ho/staff";
export function staffReviewDirectoryView(value:unknown,combined:boolean){
 const parsed=parseHoStaffView(value);return combined&&parsed==="register"?"all":parsed;
}
export function staffCombinedM1BEnabled(env:StaffReviewEnv,host:string):boolean{
 return env.STAFF_COMBINED_M1B_REVIEW==="enabled"&&staffStageReviewEnabled(env,"HO",host);
}
/** Only the approved pinned fixture grammar. Old review links are aliases, never mode selectors. */
export function staffCombinedM1BUrl(params:URLSearchParams):URL|null{
 const q=new URLSearchParams(params);
 if(q.has(STAFF_REVIEW_QUERY)){
  if(q.getAll(STAFF_REVIEW_QUERY).length!==1||q.get(STAFF_REVIEW_QUERY)!=="1")return null;
  q.delete(STAFF_REVIEW_QUERY);
 }
 const state=parseStaffLocalRoute(q);if(!state)return null;
 return new URL(STAFF_COMBINED_M1B_PATH+staffLocalRouteSearch(state),STAFF_HO_REVIEW_ORIGIN);
}
/** Reuse the existing exact Staff server/client proof grammar, not an external request or grant.
 * Input is the canonical URL; the result is an internal validation argument only. */
export function staffCombinedM1BProofUrl(url:URL):URL|null{
 if(url.origin!==STAFF_HO_REVIEW_ORIGIN||url.pathname!==STAFF_COMBINED_M1B_PATH||
    url.username||url.password||url.hash||url.searchParams.has(STAFF_REVIEW_QUERY)||
    !parseStaffLocalRoute(url.searchParams))return null;
 const q=new URLSearchParams(url.searchParams);q.set(STAFF_REVIEW_QUERY,"1");
 return staffStageReviewUrl("HO",q);
}
/** Existing login continuation accepts the old strict alias. On successful server authorization
 * the combined page redirects to the canonical URL; the alias cannot enable combined mode. */
export function staffCombinedM1BRecoveryPath(url:URL):string|null{
 const proof=staffCombinedM1BProofUrl(url);return proof?proof.pathname+proof.search:null;
}
