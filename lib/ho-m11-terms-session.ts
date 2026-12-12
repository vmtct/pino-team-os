import {hoProductionCentersSession,adapterError,type SurfaceSession} from "./workspace-adapters/session";
import {createM11HoTermsFetcher,m11HoTermsPermissions,createM11HoTermWeeksFetcher,m11HoTermWeeksPermissions} from "./ho-m11-terms-contract";
/** Exact read adapter and feature-specific command client, never generic HO transport. */
export function hoProductionTermsSession(actorId:string,origin:string|undefined,fetcher:typeof fetch=fetch):SurfaceSession&{featureFetcher:typeof fetch}{
 const base=hoProductionCentersSession(origin,fetcher),scoped=createM11HoTermsFetcher(actorId,fetcher);
 const prove=()=>{const p=base.principal;if(!p||p.userId!==actorId||!m11HoTermsPermissions(p.permissionKeys)||!base.context.authorize("team.bo.access"))throw adapterError(403);return p;};
 const featureFetcher:typeof fetch=async(input,init)=>{prove();return scoped(input,init);};
 return {...base,get principal(){return base.principal;},async refresh(signal){const p=await base.refresh(signal);try{prove();return p;}catch(e){base.revoke();throw e;}},
  transport:async(input,init)=>{if((init?.method??"GET").toUpperCase()!=="GET")throw adapterError(404);return featureFetcher(input,init);},featureFetcher};
}

/** Read-only independent TermWeek session. No generic HO fetch or mutation. */
export function hoProductionTermWeeksSession(actorId:string,origin:string|undefined,fetcher:typeof fetch=fetch):SurfaceSession{
 const base=hoProductionCentersSession(origin,fetcher),scoped=createM11HoTermWeeksFetcher(actorId,fetcher);
 const prove=()=>{const p=base.principal;if(!p||p.userId!==actorId||!m11HoTermWeeksPermissions(p.permissionKeys)||!base.context.authorize("team.bo.access"))throw adapterError(403);return p;};
 return {...base,get principal(){return base.principal;},async refresh(signal){const p=await base.refresh(signal);try{prove();return p;}catch(e){base.revoke();throw e;}},
  transport:async(input,init)=>{prove();return scoped(input,init);}};
}
