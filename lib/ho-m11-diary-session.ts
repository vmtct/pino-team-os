import {hoProductionCentersSession,adapterError,type SurfaceSession} from "./workspace-adapters/session";
import {createM11HoDiaryFetcher,m11HoDiaryPermissions} from "./ho-m11-diary-contract";
/** PAP-2706: feature-bound read session. No generic HO API grant. */
export function hoProductionDiarySession(actorId:string,origin:string|undefined,fetcher:typeof fetch=fetch):SurfaceSession{
 const base=hoProductionCentersSession(origin,fetcher),scoped=createM11HoDiaryFetcher(actorId,fetcher);
 const prove=()=>{const p=base.principal;if(!p||p.userId!==actorId||!m11HoDiaryPermissions(p.permissionKeys)||!base.context.authorize("team.bo.access"))throw adapterError(403);return p;};
 return {...base,get principal(){return base.principal;},async refresh(signal){const p=await base.refresh(signal);try{prove();return p;}catch(e){base.revoke();throw e;}},
 transport:async(input,init)=>{prove();return scoped(input,init);}};
}
