import type {PresenceActorType,PresenceEvent,PresenceExperience,PresenceSourceType} from "../app/pinoria-tv/presence-contract";
import type {AvatarFrame} from "./pap1380-tv-presence-avatar";
export type DepartureOrigin={left:string;top:string;width:string;height:string};
export type LiveDepartureFrame={centerId:string;policyRef:string;selfId:string;actorType:PresenceActorType;sourceType:PresenceSourceType;sourceId:string;frame:AvatarFrame;experience:PresenceExperience;origin:DepartureOrigin|null};
export type DepartureDisplaySnapshot=LiveDepartureFrame & {eventSequence:number;expiresAt:number};
export const departureFrameKey=(selfId:string,sourceType:PresenceSourceType,sourceId:string)=>selfId+":"+sourceType+":"+sourceId;
const MAX_DISPLAY_MS=20000;
// Never read an inactive source. Only reuse already rendered, decoded data of a live exact source.
export function captureDepartureDisplay(event:PresenceEvent,live:LiveDepartureFrame|undefined,centerId:string,policyRef:string|undefined,now:number):DepartureDisplaySnapshot|undefined {
 const at=Date.parse(event.occurredAt);
 if(event.type!=="DEPARTURE"||!live||!policyRef||live.centerId!==centerId||live.policyRef!==policyRef||
  live.selfId!==event.pinoriaSelfId||live.actorType!==event.actorType||live.sourceType!==event.sourceType||live.sourceId!==event.sourceId||
  !Number.isFinite(at)||!Number.isFinite(now)||at>now||now>=at+MAX_DISPLAY_MS)return;
 return {...live,eventSequence:event.sequence,expiresAt:at+MAX_DISPLAY_MS};
}
export function activeDepartureDisplay(snapshot:DepartureDisplaySnapshot|undefined,scene:{id:string;kind:"arrival"|"departure";pinoriaSelfId:string;actorType:PresenceActorType;sourceType:PresenceSourceType;sourceId:string}|null,
 scope:{centerId:string;policyRef:string|undefined;connected:boolean;current:boolean;now:number}):DepartureDisplaySnapshot|undefined{
 if(!snapshot||!scene||scene.kind!=="departure"||!scope.connected||!scope.current||snapshot.centerId!==scope.centerId||snapshot.policyRef!==scope.policyRef||
  String(snapshot.eventSequence)!==scene.id||snapshot.selfId!==scene.pinoriaSelfId||snapshot.actorType!==scene.actorType||
  snapshot.sourceType!==scene.sourceType||snapshot.sourceId!==scene.sourceId||!Number.isFinite(scope.now)||scope.now>=snapshot.expiresAt)return;
 return snapshot;
}
// Presence can still hold the departing actor after the live avatar reader
// has invalidated its frame. Only accept a snapshot vetted by activeDepartureDisplay.
export function sceneFrame(live:AvatarFrame|undefined,active:DepartureDisplaySnapshot|undefined){
 return live??active?.frame;
}
