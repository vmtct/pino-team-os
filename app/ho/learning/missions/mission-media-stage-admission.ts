// PAP-2532: exact staging review admission, disabled by default.
import {isMissionMediaReviewQuery} from "./mission-m1-query";
export {isMissionMediaReviewQuery} from "./mission-m1-query";
export function missionMediaReviewAllowed(env:unknown,host:string,flag:unknown,params:URLSearchParams,actor:{entitled:boolean;userId:string|null;permissionKeys:readonly string[]}){
 return env==="staging"&&host==="ho.staging.pinohouse.art"&&flag==="1"&&isMissionMediaReviewQuery(params)&&actor.entitled===true&&!!actor.userId&&actor.permissionKeys.includes("catalog.learning.view")&&actor.permissionKeys.includes("learning.mission.manage");
}
