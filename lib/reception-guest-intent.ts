/** PAP-1568: bind the exact Guest command to actor, Person, profile and Center on retry. */
import {decodeGuestHouseRow,type GuestHouseRow,type GuestHouseCommand,type createGuestHouseApi} from "./reception-guest-house-api";
import {ADULT_EXIT_REASON,type GuestHouseJournal} from "./reception-guest-journal";
const canonicalId=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export type GuestHouseRuntimePort=Readonly<{actorId:string;api:ReturnType<typeof createGuestHouseApi>;journal:GuestHouseJournal;verifyActor:()=>Promise<boolean>}>;
export type GuestHouseIntent=Readonly<{actorId:string;key:string;command:GuestHouseCommand}>;
export const validGuestActor=(value:string)=>canonicalId.test(value);
export function guestIntentScope(actorId:string,row:GuestHouseRow){
 return JSON.stringify([actorId,row.centerId,row.personId,row.guestProfileId]);
}
export function guestHouseIntent(actorId:string,centerId:string,row:GuestHouseRow,key:string,adultExitConfirmed:boolean,pending?:GuestHouseIntent):GuestHouseIntent|null{
 if(!validGuestActor(actorId)||!decodeGuestHouseRow(row,centerId)||row.allowedAction===null)return null;
 if(pending){
  return pending.actorId===actorId&&pending.command.centerId===centerId&&pending.command.personId===row.personId&&pending.command.guestId===row.guestProfileId&&/^[A-Za-z0-9._:-]{1,128}$/.test(pending.key)?pending:null;
 }
 if(!/^[A-Za-z0-9._:-]{1,128}$/.test(key))return null;
 const scope={centerId,personId:row.personId,guestId:row.guestProfileId};
 if(row.allowedAction==="CHECK_IN"&&row.visitState==="ABSENT"&&row.entryEligible&&!row.openVisit)
  return{actorId,key,command:{...scope,action:"CHECK_IN",expectedGuestVersion:row.guestVersion,expectedPersonVersion:row.personVersion}};
 if(row.allowedAction==="CHECK_OUT"&&row.visitState==="OPEN"&&row.openVisit&&adultExitConfirmed)
  return{actorId,key,command:{...scope,action:"CHECK_OUT",expectedVisitId:row.openVisit.id,expectedVersion:1,verifiedAdultExit:true,reason:ADULT_EXIT_REASON}};
 return null;
}
