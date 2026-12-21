import type { PresenceActorType, PresenceExperience } from "../app/pinoria-tv/presence-contract";
import type { ProjectionPolicy } from "./pinoria-tv-policy-client";

export function projectTvSceneContext(
  scene: {kind:"arrival"|"departure"; name:string; actorType:PresenceActorType; occurredAt:string},
  experience:PresenceExperience,
  visibility:ProjectionPolicy["visibleContext"],
) {
  const name = visibility.name ? scene.name.trim() || null : null;
  const details: {label:string;value:string}[] = [];
  const arrival = scene.kind === "arrival";
  const staff = scene.actorType === "STAFF";
  const timestamp = Date.parse(scene.occurredAt);
  // Staff never inherits a student wallet, including on a dual-role Self.
  // The current presence contract has no independent Staff balance projection.
  if (name && staff && Number.isFinite(timestamp)) {
    details.push({
      label: arrival ? "Giờ đến" : "Giờ ra",
      value: new Intl.DateTimeFormat("vi-VN", {
        timeZone:"Asia/Ho_Chi_Minh", hour:"2-digit", minute:"2-digit", hourCycle:"h23",
      }).format(timestamp),
    });
  }
  if (name && scene.actorType === "LEARNER" && experience) {
    if (arrival) {
      if (visibility.path && experience.path) details.push({label:"Hành trình",value:experience.path.displayName});
      if (visibility.companion && experience.companion) details.push({label:"Hộ linh",value:experience.companion.species.displayName});
    } else {
      if (visibility.pls) details.push({label:"PLS hiện có", value:String(experience.resources.plsBalance)});
      if (visibility.fruit) details.push({label:"Fruit hiện có", value:String(experience.resources.fruitBalance)});
    }
  }
  const hour = Number.isFinite(timestamp) ? Number(new Intl.DateTimeFormat("en-GB", {
    timeZone:"Asia/Ho_Chi_Minh",hour:"2-digit",hourCycle:"h23",
  }).format(timestamp)) : null;
  const hello = hour === null ? "Chào mừng," : hour < 12 ? "Chào buổi sáng," : hour < 18 ? "Chào buổi chiều," : "Chào buổi tối,";
  const salutation = !name ? (arrival ? "Xin chào!" : "Hẹn gặp lại!") : (arrival ? hello : "Hẹn gặp lại,");
  const message = !name ? null : staff
    ? (arrival ? "Chúc bạn một ngày nhiều niềm vui!" : "Cảm ơn bạn đã đồng hành cùng các bạn nhỏ.")
    : (arrival ? "Cùng khám phá Pinoria nhé!" : "Cảm ơn bạn đã đến Pinoria hôm nay.");
  return {name, salutation, message, details};
}
// Show only already-authorized, decoded optional wearing media from the exact live Self.
import type {AvatarFrame} from "./pap1380-tv-presence-avatar";
const EQUIPMENT_SLOTS=new Set(["AURA_GROUND","AURA_BACK","BACK","HEADWEAR","PATH_MARK"]);
export function sceneEquipmentLayers(frame:AvatarFrame|undefined) {
  return frame?.layers.filter(layer=>EQUIPMENT_SLOTS.has(layer.slot)&&/^data:image\/(?:png|webp);base64,/.test(layer.src))??[];
}