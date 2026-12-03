// PAP-2532: exact staging review admission, disabled by default.
import {isMissionMediaReviewQuery,parseMissionIntegratedQuery} from "./mission-m1-query";
export {isMissionMediaReviewQuery} from "./mission-m1-query";
/** Environment-controlled canonical list fixture; explicit real record links remain live. */
export function isMissionMediaReviewLocation(params:URLSearchParams):boolean {
 const live=parseMissionIntegratedQuery(params);
 return isMissionMediaReviewQuery(params)||(live!==null&&live.record===undefined);
}
export function missionMediaReviewAllowed(env:unknown,host:string,flag:unknown,params:URLSearchParams,actor:{entitled:boolean;userId:string|null;permissionKeys:readonly string[]}){
 return env==="staging"&&host==="ho.staging.pinohouse.art"&&flag==="1"&&isMissionMediaReviewLocation(params)&&actor.entitled===true&&!!actor.userId&&actor.permissionKeys.includes("catalog.learning.view")&&actor.permissionKeys.includes("learning.mission.manage");
}
