import { isStaffProfileId } from "./staff-current-profile-path";
import { decodeStaffPersonCorrectionReceipt, normalizeStaffPersonValue, type StaffPersonCorrection, type StaffPersonField } from "./staff-current-person-correction";
import { readNativeCurrentStaffProfile, type StaffCurrentProfile, type StaffCurrentSelection } from "./staff-current-profile-read";
import { adapterError, type SurfaceSession } from "./workspace-adapters/session";

type Person = NonNullable<StaffCurrentProfile["person"]>;
const pad = (value: number) => String(value).padStart(2, "0");
export function nativePersonValue(person: Person, field: StaffPersonField): string | null {
  if (field !== "birthDate") return person[field];
  return person.birthPrecision === "FULL_DATE" && person.birthYear !== null && person.birthMonth !== null && person.birthDay !== null
    ? person.birthYear + "-" + pad(person.birthMonth) + "-" + pad(person.birthDay) : null;
}

/** One scoped CAS, verified through the existing native read. Never retry a mutation. */
export async function saveNativeStaffPerson(input: {
  session: SurfaceSession; actorId: string; snapshot: StaffCurrentProfile; field: StaffPersonField; rawValue: string | null;
  isCurrentSelection: (selection: StaffCurrentSelection) => boolean; signal: AbortSignal;
}): Promise<StaffCurrentProfile> {
  const { session, actorId, snapshot, field, signal, isCurrentSelection } = input;
  const selection = Object.freeze({ staffMemberId: snapshot.staffMemberId, selectedCenterId: snapshot.selectedCenterId });
  const person = snapshot.person;
  if (!person || !isStaffProfileId(person.personId) || !Number.isSafeInteger(person.version) || person.version < 1) throw adapterError(403);
  const value = normalizeStaffPersonValue(field, input.rawValue);
  const command: StaffPersonCorrection = { field, expectedPersonId: person.personId, expectedPersonVersion: person.version, value };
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
    "/current-person-correction?centerId=" + encodeURIComponent(selection.selectedCenterId), {
    method: "POST", signal, headers: { "content-type": "application/json", "x-pino-expected-actor": actorId }, body: JSON.stringify(command),
  });
  fence();
  if (!response.ok) throw adapterError(response.status);
  const receipt = await (async () => {
    try {
      const body: unknown = await response.json();
      if (!body || typeof body !== "object" || !("data" in body)) throw Error();
      return decodeStaffPersonCorrectionReceipt(body.data, selection.staffMemberId, selection.selectedCenterId, command);
    } catch { throw adapterError(502); }
  })();
  await verify();
  const profile = await readNativeCurrentStaffProfile({ session, actorId, selection, signal, isCurrentSelection });
  await verify();
  if (profile.status !== "active" || !profile.person || profile.person.personId !== receipt.personId ||
      profile.person.version !== receipt.personVersion || nativePersonValue(profile.person, field) !== value ||
      (field === "birthDate" && profile.person.birthPrecision !== (value === null ? "UNKNOWN" : "FULL_DATE"))) throw adapterError(409);
  return profile;
}
