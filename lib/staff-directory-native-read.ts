import { adapterError, type SurfaceSession } from "./workspace-adapters/session";
import { readSelectedRegistrationDossier, type StaffEvidenceSelection } from "./staff-registration-evidence-read";
import type { BoRecord } from "./bo-registration";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const FIELDS = ["department", "displayLabel", "id", "roleLabel", "status"].sort().join(",");
const optionalLabel = (value: unknown): value is string | null => value === null || typeof value === "string";

/** PAP-1536 / PAP-2411. Consume only the existing scoped Core directory projection. */
export function decodeNativeStaffDirectory(value: unknown): BoRecord[] {
  if (!Array.isArray(value) || value.length > 10000) throw adapterError(502);
  const seen = new Set<string>();
  return value.map((raw: unknown) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw adapterError(502);
    const row = raw as Record<string, unknown>;
    if (Object.keys(row).sort().join(",") !== FIELDS || typeof row.id !== "string" || !UUID.test(row.id) ||
      seen.has(row.id) || typeof row.displayLabel !== "string" || !row.displayLabel.trim() ||
      (row.status !== "active" && row.status !== "inactive") || !optionalLabel(row.department) || !optionalLabel(row.roleLabel))
      throw adapterError(502);
    seen.add(row.id);
    return { id: row.id, name: row.displayLabel, status: row.status, department: row.department, role: row.roleLabel };
  });
}

export async function readNativeStaffDirectory(input: {
  session: SurfaceSession; actorId: string; centerId: string; signal: AbortSignal;
}): Promise<BoRecord[]> {
  const { session, actorId, centerId, signal } = input;
  const verify = async () => {
    signal.throwIfAborted();
    if (!actorId.trim() || !UUID.test(centerId) || session.origin !== "https://bo.staging.pinohouse.art" ||
      session.scope.surface !== "BO" || !("centerId" in session.scope) || session.scope.centerId !== centerId)
      throw adapterError(403);
    const actor = await session.refresh(signal);
    signal.throwIfAborted();
    if (actor.userId !== actorId || !session.context.authorize("team.bo.access") ||
      !session.context.authorize("staff.record.view")) throw adapterError(403);
  };
  await verify();
  const rows = decodeNativeStaffDirectory(await session.json("workforce/staff-records?centerId=" + encodeURIComponent(centerId), signal));
  await verify();
  return rows;
}

/** Exact same-origin read port for the future native Detail. No automatic detail fetch or fallback. */
export function readNativeStaffDossier(input: {
  session: SurfaceSession; actorId: string; selection: StaffEvidenceSelection;
  isCurrentSelection: (selection: StaffEvidenceSelection) => boolean; signal: AbortSignal;
}) {
  const { session } = input;
  return readSelectedRegistrationDossier({
    ...input,
    loadLink: (selected, signal) => session.json(
      "workforce/staff-records/" + encodeURIComponent(selected.staffMemberId) + "/private/registration-link?centerId=" +
      encodeURIComponent(selected.selectedCenterId), signal),
    loadEvidence: (selected, signal) => session.json(
      "workforce/staff-records/" + encodeURIComponent(selected.staffMemberId) + "/private/registrations/" +
      encodeURIComponent(selected.registrationId) + "?centerId=" + encodeURIComponent(selected.selectedCenterId), signal),
  });
}
