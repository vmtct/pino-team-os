import { adapterError, type SurfaceSession } from "./workspace-adapters/session";

/** PAP-2488/PAP-2444. Exact Core original-evidence contract. No route or fixture admission. */
export type RegistrationEvidenceSelection = Readonly<{
  staffMemberId: string;
  registrationId: string;
  selectedCenterId: string;
}>;
type OriginalEvidence = {
  legalName: string; email: string; mobile: string | null;
  dateOfBirth: string | null; gender: null; currentAddress: string | null;
  governmentIdNumber: string | null; bankName: string | null;
  bankAccountNumber: string | null; bankAccountHolder: string | null; bankBranch: string | null;
};
type DocumentMetadata = {
  id: string; side: "front" | "back"; mimeType: string; byteSize: number; createdAt: string;
};
export type ApprovedRegistrationEvidence = RegistrationEvidenceSelection & {
  submittedAt: string; registrationVersion: number; consentAccepted: null;
  original: OriginalEvidence; documents: DocumentMetadata[];
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const REQUIRED = ["team.bo.access", "staff.record.private.view"] as const;
function fail(): never { throw adapterError(502); }
function exact(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail();
  const row = value as Record<string, unknown>;
  if (Object.keys(row).length !== keys.length || keys.some(key => !Object.hasOwn(row, key))) fail();
  return row;
}
function id(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value)) fail();
  return value;
}
function requiredText(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) fail();
  return value;
}
function optionalText(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== "string") fail();
  return value;
}
function timestamp(value: unknown): string {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) fail();
  return value;
}
function integer(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) fail();
  return value;
}
function unknownEvidence(value: unknown): null {
  if (value !== null) fail();
  return null;
}
export function decodeApprovedRegistrationEvidence(value: unknown, selection: RegistrationEvidenceSelection): ApprovedRegistrationEvidence {
  const row = exact(value, ["registrationId", "staffMemberId", "selectedCenterId", "submittedAt",
    "registrationVersion", "consentAccepted", "original", "documents"]);
  const staffMemberId = id(row.staffMemberId), registrationId = id(row.registrationId), selectedCenterId = id(row.selectedCenterId);
  if (staffMemberId !== selection.staffMemberId || registrationId !== selection.registrationId || selectedCenterId !== selection.selectedCenterId) throw adapterError(403);
  const original = exact(row.original, ["legalName", "email", "mobile", "dateOfBirth", "gender", "currentAddress",
    "governmentIdNumber", "bankName", "bankAccountNumber", "bankAccountHolder", "bankBranch"]);
  if (!Array.isArray(row.documents) || row.documents.length > 2) fail();
  const sides = new Set<string>(), ids = new Set<string>();
  const documents = row.documents.map((raw): DocumentMetadata => {
    const doc = exact(raw, ["id", "side", "mimeType", "byteSize", "createdAt"]);
    const docId = id(doc.id), side = doc.side, mime = doc.mimeType;
    if ((side !== "front" && side !== "back") || sides.has(side) || ids.has(docId) ||
      typeof mime !== "string" || !["image/jpeg", "image/png", "image/webp"].includes(mime)) fail();
    sides.add(side); ids.add(docId);
    return { id: docId, side, mimeType: mime, byteSize: integer(doc.byteSize, 1, 5242880), createdAt: timestamp(doc.createdAt) };
  });
  return {
    staffMemberId, registrationId, selectedCenterId, submittedAt: timestamp(row.submittedAt),
    registrationVersion: integer(row.registrationVersion, 1), consentAccepted: unknownEvidence(row.consentAccepted),
    original: {
      legalName: requiredText(original.legalName), email: requiredText(original.email),
      mobile: optionalText(original.mobile), dateOfBirth: optionalText(original.dateOfBirth),
      gender: unknownEvidence(original.gender), currentAddress: optionalText(original.currentAddress),
      governmentIdNumber: optionalText(original.governmentIdNumber), bankName: optionalText(original.bankName),
      bankAccountNumber: optionalText(original.bankAccountNumber), bankAccountHolder: optionalText(original.bankAccountHolder),
      bankBranch: optionalText(original.bankBranch),
    },
    documents,
  };
}
/** Local integration port only; actual server transport must separately enforce exact record authority. */
export async function readApprovedRegistrationEvidence(input: {
  session: SurfaceSession;
  actorId: string;
  selection: RegistrationEvidenceSelection;
  isCurrentSelection: (selection: RegistrationEvidenceSelection) => boolean;
  signal: AbortSignal;
  load: (selection: RegistrationEvidenceSelection, signal: AbortSignal) => Promise<unknown>;
}): Promise<ApprovedRegistrationEvidence> {
  const { session, actorId, signal, isCurrentSelection, load } = input;
  const selection = Object.freeze({ ...input.selection });
  const fence = () => {
    signal.throwIfAborted();
    if (!actorId.trim() || !Object.values(selection).every(value => UUID.test(value)) ||
      session.origin !== "https://bo.staging.pinohouse.art" ||
      session.scope.surface !== "BO" || !("centerId" in session.scope) || session.scope.centerId !== selection.selectedCenterId ||
      !isCurrentSelection(selection)) throw adapterError(403);
  };
  const verify = async () => {
    fence();
    const actor = await session.refresh(signal);
    fence();
    if (actor.userId !== actorId || !REQUIRED.every(key => session.context.authorize(key))) throw adapterError(403);
  };
  await verify();
  const raw = await load(selection, signal);
  fence();
  const evidence = decodeApprovedRegistrationEvidence(raw, selection);
  await verify();
  return evidence;
}
