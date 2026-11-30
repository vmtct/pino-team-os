// PAP-2032: read-only native Person projection for the existing BO TDD shell.
import type {BoModule,BoRecord,BoValue} from "@/lib/bo-registration";
import type {PersonWishBoEvent,PersonWishBoDetail} from "@/lib/person-pls-wish-bo-contract";
import {wishEventModule,wishOutcomeModule} from "./wish-event-view";

// Preserve existing layout, field keys and widths. Source lineage is detail-only.
export const personWishEventModule:BoModule={...wishEventModule,fields:wishEventModule.fields.map(f=>f.key==="name"?{...f,label:"Person"}:{...f})};
export const personWishOutcomeModule=wishOutcomeModule;
export function personWishEventRow(e:PersonWishBoEvent):BoRecord{
 const name=e.personName?e.personName+(e.personGender==="MALE"?" \u2642":e.personGender==="FEMALE"?" \u2640":""):"\u2014";
 return {id:e.eventId,name,center:e.centerName,banner:e.bannerName,count:e.count,spent:e.spent,highestRarity:e.highestRarity,status:e.status,createdAt:e.createdAt,actor:e.actorName,reversedAt:e.reversedAt??e.createdAt,reversedBy:e.reversedAt?e.reversedByName:e.actorName};
}
export function personWishOutcomeRows(e:PersonWishBoDetail):BoRecord[]{
 return e.outcomes.map(o=>({id:e.eventId+":"+o.ordinal,name:o.itemName??"\u2014",ordinal:o.ordinal,itemId:o.itemId,itemRevision:o.itemRevision,rarity:o.rarity,duplicate:o.duplicate,provenance:o.provenance,grantEventId:o.grantEventId}));
}
type Property=Readonly<{label:string;value:BoValue}>;
export function personWishDetailProperties(e:PersonWishBoDetail):readonly Property[]{
 return [
  {label:"Event ID",value:e.eventId},{label:"Person ID",value:e.personId},{label:"Self ID",value:e.selfId},
  {label:"Source type",value:e.sourceType},{label:"Source ID",value:e.sourceId},
  {label:"Policy revision",value:e.policyRevisionId},{label:"Banner revision",value:e.bannerRevisionId},
  {label:"Family",value:e.familyId},{label:"PLS / Wish",value:e.unitCost},
  {label:"S\u1ed1 d\u01b0 tr\u01b0\u1edbc",value:e.balanceBefore},{label:"S\u1ed1 d\u01b0 sau",value:e.balanceAfter}
 ];
}
export function personWishHistory(e:PersonWishBoDetail):readonly Property[]{
 const rows:Property[]=[{label:"COMMITTED",value:e.createdAt},{label:"Created by (User)",value:e.actorName}];
 if(e.status==="INVALIDATED")rows.push({label:"INVALIDATED",value:e.reversedAt},{label:"Last Modified by (User)",value:e.reversedByName},{label:"L\u00fd do",value:e.reversalReason},{label:"Ho\u00e0n PLS",value:e.reversalDelta},{label:"Refund Event ID",value:e.refundEventId});
 return rows;
}
