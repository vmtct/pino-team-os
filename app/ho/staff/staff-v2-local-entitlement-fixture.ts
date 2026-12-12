/**
 * PAP-2676 native Staff M1A fixture binding only.
 * No runtime admission, no inference of V2 grants from employment/legacy roles.
 */
import type {Snapshot,RoleChoice} from "./staff-access-presentation-model";
import {sample,type Fixture,type Projection} from "./staff-surface-entitlement-preview-model";
export const subjectId="STAFF-MOCK-001";
const accountId="M1-HYPOTHETICAL-ACCOUNT:"+subjectId;
export const fixtureAt="2026-12-11T03:10:00.000Z";
export function bindStaffEntitlementSample(snapshot:Snapshot,roles:readonly RoleChoice[]){
 if(snapshot.staffId!==subjectId||snapshot.accountId!==accountId||
   !Number.isSafeInteger(snapshot.revision)||snapshot.revision<1||
   snapshot.assignments.some(a=>a.protected||roles.some(r=>r.id===a.roleId&&r.protected)))return null;
 // This fixed empty projection is an explicitly selected hypothetical V2
 // fixture. Never derive it from the legacy assignment list or affiliation.
 // Activation only changes eligibility for editing the local proposal.
 const fixture:Fixture={...structuredClone(sample),subjectId:"M1-"+subjectId,revision:snapshot.revision,
   activeAccount:snapshot.accountStatus==="active",activeStaff:snapshot.employment==="active",
   legacyRoles:snapshot.assignments.map(a=>(roles.find(r=>r.id===a.roleId)?.label??"V1")+
      " · "+a.scope.type),current:{boCenters:[],tosEntry:false,tosCenters:[]}};
 const projection:Projection|null=fixture.activeAccount?{mode:"M1A_SYNTHETIC_CORE_PROJECTION",
   subjectId:fixture.subjectId,revision:fixture.revision,expiresAt:"2026-12-12T00:00:00.000Z",
   ho:false,bo:false,boCenters:[],tos:false,selfService:false,duty:[]}:null;
 return {fixture,projection,at:fixtureAt};
}
