import { valid, type Scene } from "./model";
import type { PinoriaPresentation } from "../presentation-types";

// Optional live projection on the authenticated, center-scoped events page only.
export function readAmbientWish(data: unknown, centerId: string, policyRef: string, now=Date.now()): PinoriaPresentation | null {
  const item = (data as {wishPresentation?: {projection?: Scene; claimedAt?: string; policyRef?: string; kind?: string}} | null)?.wishPresentation;
  if (!item || item.kind !== "WISH_REVEAL" || !policyRef || item.policyRef !== policyRef ||
      !item.projection || !valid(item.projection, centerId) || typeof item.claimedAt !== "string") return null;
  const age = now - Date.parse(item.claimedAt);
  if (!Number.isFinite(age) || age < 0 || age > 30000) return null;
  return {kind:"WISH_REVEAL", id:item.projection.eventId, projection:item.projection, claimedAt:item.claimedAt};
}
