import { isStaffProfileId } from "./staff-current-profile-path";
import { decodeStaffContactCorrectionReceipt, type StaffContactField, type StaffContactCorrection } from "./staff-current-contact-correction";
import { readNativeCurrentStaffProfile, type StaffCurrentProfile, type StaffCurrentSelection } from "./staff-current-profile-read";
import { adapterError, type SurfaceSession } from "./workspace-adapters/session";

export function normalizeNativeContact(field: StaffContactField, raw: string): string | null {
  if (field === "email") {
    const value = raw.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 320) throw adapterError(400);
    return value;
  }
  if (field !== "currentAddress") throw adapterError(400);
  const value = raw.trim();
  if (value.length > 500) throw adapterError(400);
  return value || null;
}

/** One authorized command, then exact current-profile readback. Never retry a POST. */
export async function saveNativeStaffContact(input: {
  session: SurfaceSession; actorId: string; snapshot: StaffCurrentProfile; field: StaffContactField; rawValue: string;
  isCurrentSelection: (selection: StaffCurrentSelection) => boolean; signal: AbortSignal;
}): Promise<StaffCurrentProfile> {
  const { session, actorId, snapshot, field, signal, isCurrentSelection } = input;
  const selection = Object.freeze({ staffMemberId: snapshot.staffMemberId, selectedCenterId: snapshot.selectedCenterId });
  const value = normalizeNativeContact(field, input.rawValue);
  const command: StaffContactCorrection = { field, value, expectedStaffUpdatedAt: snapshot.staffUpdatedAt, expectedValue: snapshot[field] };
  const fence = () => {
    signal.throwIfAborted();
    if (!isStaffProfileId(actorId) || !isStaffProfileId(selection.staffMemberId) || !isStaffProfileId(selection.selectedCenterId) ||
        snapshot.status !== "active" || session.origin !== "https://bo.staging.pinohouse.art" || session.scope.surface !== "BO" ||
        !("centerId" in session.scope) || session.scope.centerId !== selection.selectedCenterId || !isCurrentSelection(selection))
      throw adapterError(403);
  };
  const verify = async () => {
    fence();
    const principal = await session.refresh(signal);
    fence();
    if (principal.userId !== actorId || !["team.bo.access", "staff.record.view", "staff.record.update"].every(key => session.context.authorize(key)))
      throw adapterError(403);
  };
  await verify();
  const response = await session.transport("/api/bo/workforce/staff-records/" + encodeURIComponent(selection.staffMemberId) +
    "/current-contact-correction?centerId=" + encodeURIComponent(selection.selectedCenterId), {
    method: "POST", signal, headers: { "content-type": "application/json", "x-pino-expected-actor": actorId }, body: JSON.stringify(command),
  });
  fence();
  if (!response.ok) throw adapterError(response.status);
  const receipt = await (async () => {
    try {
      const body: unknown = await response.json();
      if (!body || typeof body !== "object" || !("data" in body)) throw Error();
      return decodeStaffContactCorrectionReceipt(body.data, selection.staffMemberId, selection.selectedCenterId, command);
    } catch { throw adapterError(502); }
  })();
  await verify();
  const profile = await readNativeCurrentStaffProfile({ session, actorId, selection, signal, isCurrentSelection });
  await verify();
  if (profile.staffUpdatedAt !== receipt.staffUpdatedAt || profile[field] !== value) throw adapterError(409);
  return profile;
}
