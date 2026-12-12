import {hoProductionCentersSession,adapterError,type SurfaceSession} from "./workspace-adapters/session";
import {createM11HoLearningFetcher,m11HoLearningPermissions,type M11HoLearningFeature} from "./ho-m11-learning-contract";
/** Feature-specific read-only adapter; command clients use the same exact BFF independently. */
export function hoProductionLearningSession(feature:M11HoLearningFeature,actorId:string,origin:string|undefined,fetcher:typeof fetch=fetch):SurfaceSession{
 const base=hoProductionCentersSession(origin,fetcher),scoped=createM11HoLearningFetcher(feature,actorId,fetcher);
 const prove=()=>{const p=base.principal;if(!p||p.userId!==actorId||!m11HoLearningPermissions(feature,p.permissionKeys)||!base.context.authorize("team.bo.access"))throw adapterError(403);return p;};
 return {...base,get principal(){return base.principal;},async refresh(signal){const p=await base.refresh(signal);try{prove();return p;}catch(e){base.revoke();throw e;}},
  transport:async(input,init)=>{if(input instanceof Request||(init?.method??"GET").toUpperCase()!=="GET")throw adapterError(404);prove();const u=new URL(String(input),base.origin);if(u.pathname==="/api/bo/context")throw adapterError(404);return scoped(u.toString(),init);}
 };
}
