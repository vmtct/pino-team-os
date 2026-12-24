import {tosVNextScopedHref} from "./tos-vnext-canonical-entry";

export type ShiftCenter = {id:string;displayName:string};

export function openShiftDestination(centerId:string, centers:readonly ShiftCenter[] = []) {
  const matches=centers.filter(center=>center.id===centerId);
  if(matches.length!==1 || !matches[0].displayName.trim())return null;
  try {
    return {label:matches[0].displayName,href:tosVNextScopedHref("/tos/shift/today",centerId)};
  } catch { return null; }
}
