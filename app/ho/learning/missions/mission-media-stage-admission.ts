// PAP-2532: exact staging review admission, disabled by default.
import {MISSION_M1_ID} from "./mission-local-query";
export function isMissionMediaReviewQuery(params:URLSearchParams){
 return params.size===1&&params.getAll("record").length===1&&params.get("record")===MISSION_M1_ID;
}
export function missionMediaReviewAllowed(env:unknown,host:string,flag:unknown,params:URLSearchParams,actor:{entitled:boolean;userId:string|null;permissionKeys:readonly string[]}){
 return env==="staging"&&host==="ho.staging.pinohouse.art"&&flag==="1"&&isMissionMediaReviewQuery(params)&&actor.entitled===true&&!!actor.userId&&actor.permissionKeys.includes("catalog.learning.view")&&actor.permissionKeys.includes("learning.mission.manage");
}
