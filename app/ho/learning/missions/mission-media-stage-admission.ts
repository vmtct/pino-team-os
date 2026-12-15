// PAP-2532 / PAP-2822: exact explicit Staging Media review admission.
import {isMissionMediaReviewQuery} from "./mission-m1-query";
export {isMissionMediaReviewQuery} from "./mission-m1-query";
/** Founder-approved separation: canonical catalogue and real record links remain live.
 * Media review retains its existing explicit navigation and server-side gates.
 */
export function isMissionMediaReviewLocation(params:URLSearchParams):boolean {
 return isMissionMediaReviewQuery(params);
}
export function missionMediaReviewAllowed(env:unknown,host:string,flag:unknown,params:URLSearchParams,actor:{entitled:boolean;userId:string|null;permissionKeys:readonly string[]}){
 return env==="staging"&&host==="ho.staging.pinohouse.art"&&flag==="1"&&isMissionMediaReviewLocation(params)&&actor.entitled===true&&!!actor.userId&&actor.permissionKeys.includes("catalog.learning.view")&&actor.permissionKeys.includes("learning.mission.manage");
}
