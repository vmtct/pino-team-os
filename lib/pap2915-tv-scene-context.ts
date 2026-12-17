import type { PresenceActorType, PresenceExperience } from "../app/pinoria-tv/presence-contract";
import type { ProjectionPolicy } from "./pinoria-tv-policy-client";

export function projectTvSceneContext(
  scene: {kind:"arrival"|"departure"; name:string; actorType:PresenceActorType; occurredAt:string},
  experience:PresenceExperience,
  visibility:ProjectionPolicy["visibleContext"],
) {
  const name=visibility.name && scene.name.trim() ? scene.name.trim() : null;
  const details:{label:string;value:string}[]=[];
  if(visibility.path && experience?.path)details.push({label:"Hành trình",value:experience.path.displayName});
  if(scene.kind==="departure" && visibility.room && experience?.learningSpace)details.push({label:"Khu vực",value:experience.learningSpace.displayName});
  if(visibility.companion && experience?.companion)details.push({label:"Hộ linh",value:experience.companion.species.displayName});
  if(scene.kind==="departure" && experience){
    if(visibility.pls)details.push({label:"PLS",value:String(experience.resources.plsBalance)});
    if(visibility.fruit)details.push({label:"Fruit",value:String(experience.resources.fruitBalance)});
  }
  const timestamp=Date.parse(scene.occurredAt);
  const staffTime=scene.kind==="arrival" && scene.actorType==="STAFF" && Number.isFinite(timestamp)
    ? new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",dateStyle:"short",timeStyle:"short"}).format(timestamp)
    : null;
  return {heading:scene.kind==="arrival"?(name?"Chào "+name+"!":"Chào mừng!"):(name?"Hẹn gặp lại, "+name+"!":"Hẹn gặp lại!"),details,staffTime};
}
// Show only already-authorized, decoded optional wearing media from the exact live Self.
import type {AvatarFrame} from "./pap1380-tv-presence-avatar";
const EQUIPMENT_SLOTS=new Set(["AURA_GROUND","AURA_BACK","BACK","HEADWEAR","PATH_MARK"]);
export function sceneEquipmentLayers(frame:AvatarFrame|undefined) {
  return frame?.layers.filter(layer=>EQUIPMENT_SLOTS.has(layer.slot)&&/^data:image\/(?:png|webp);base64,/.test(layer.src))??[];
}