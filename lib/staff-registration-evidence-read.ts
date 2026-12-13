import { adapterError, type SurfaceSession } from "./workspace-adapters/session";
import { isStaffGender, type StaffGender } from "./staff-registration-gender";

/** PAP-2488/PAP-2444. Exact Core original-evidence contract. No route or fixture admission. */
export type RegistrationEvidenceSelection = Readonly<{
  staffMemberId: string;
  registrationId: string;
  selectedCenterId: string;
}>;
type OriginalEvidence = {
  legalName: string; email: string; mobile: string | null;
  dateOfBirth: string | null; gender: StaffGender; currentAddress: string | null;
  governmentIdNumber: string | null; bankName: string | null;
  bankAccountNumber: string | null; bankAccountHolder: string | null; bankBranch: string | null;
};
type DocumentMetadata = {
  id: string; side: "front" | "back"; mimeType: string; byteSize: number; createdAt: string;
};
export type ApprovedRegistrationEvidence = RegistrationEvidenceSelection & {
  submittedAt: string; registrationVersion: number; consentAccepted: true | null;
  original: OriginalEvidence; documents: DocumentMetadata[];
  /** Absent only on the legacy Core contract, which required the document grant. */
  documentMetadataAuthorized?: boolean;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const REQUIRED = ["team.bo.access", "staff.record.view"] as const;
function fenceDocumentMetadata(evidence: ApprovedRegistrationEvidence, allowed: boolean): ApprovedRegistrationEvidence {
  return allowed ? evidence : { ...evidence, documents: [], documentMetadataAuthorized: false };
}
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
function originalGender(value: unknown): StaffGender {
  if (!isStaffGender(value)) fail();
  return value;
}
function affirmativeConsent(value: unknown): true | null {
  if (value === true || value === null) return value;
  return fail();
}
export function decodeApprovedRegistrationEvidence(value: unknown, selection: RegistrationEvidenceSelection): ApprovedRegistrationEvidence {
  const hasDocumentAuthority = value !== null && typeof value === "object" && Object.hasOwn(value, "documentMetadataAuthorized");
  const row = exact(value, ["registrationId", "staffMemberId", "selectedCenterId", "submittedAt",
    "registrationVersion", "consentAccepted", "original", "documents", ...(hasDocumentAuthority ? ["documentMetadataAuthorized"] : [])]);
  const staffMemberId = id(row.staffMemberId), registrationId = id(row.registrationId), selectedCenterId = id(row.selectedCenterId);
  if (staffMemberId !== selection.staffMemberId || registrationId !== selection.registrationId || selectedCenterId !== selection.selectedCenterId) throw adapterError(403);
  const original = exact(row.original, ["legalName", "email", "mobile", "dateOfBirth", "gender", "currentAddress",
    "governmentIdNumber", "bankName", "bankAccountNumber", "bankAccountHolder", "bankBranch"]);
  if (!Array.isArray(row.documents) || row.documents.length > 2) fail();
  if (hasDocumentAuthority && (typeof row.documentMetadataAuthorized !== "boolean" ||
      row.documentMetadataAuthorized === false && row.documents.length !== 0)) fail();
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
    registrationVersion: integer(row.registrationVersion, 1), consentAccepted: affirmativeConsent(row.consentAccepted),
    original: {
      legalName: requiredText(original.legalName), email: requiredText(original.email),
      mobile: optionalText(original.mobile), dateOfBirth: optionalText(original.dateOfBirth),
      gender: originalGender(original.gender), currentAddress: optionalText(original.currentAddress),
      governmentIdNumber: optionalText(original.governmentIdNumber), bankName: optionalText(original.bankName),
      bankAccountNumber: optionalText(original.bankAccountNumber), bankAccountHolder: optionalText(original.bankAccountHolder),
      bankBranch: optionalText(original.bankBranch),
    },
    documents,
    ...(hasDocumentAuthority ? { documentMetadataAuthorized: row.documentMetadataAuthorized === true } : {}),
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
  const documentAuthorityBefore = session.context.authorize("staff.record.private.view");
  const raw = await load(selection, signal);
  fence();
  const evidence = decodeApprovedRegistrationEvidence(raw, selection);
  await verify();
  return fenceDocumentMetadata(evidence, documentAuthorityBefore && session.context.authorize("staff.record.private.view"));
}

/** Selected Staff link; no implicit latest-registration fallback. */
export type StaffEvidenceSelection = Readonly<Pick<RegistrationEvidenceSelection, "staffMemberId" | "selectedCenterId">>;
export type RegistrationEvidenceLink = StaffEvidenceSelection & (
  { status: "AVAILABLE"; registrationId: string; registrationVersion: number } |
  { status: "UNAVAILABLE" | "AMBIGUOUS"; registrationId: null; registrationVersion: null }
);
export function decodeRegistrationEvidenceLink(value: unknown, selection: StaffEvidenceSelection): RegistrationEvidenceLink {
  const row = exact(value, ["staffMemberId", "selectedCenterId", "status", "registrationId", "registrationVersion"]);
  const staffMemberId = id(row.staffMemberId), selectedCenterId = id(row.selectedCenterId);
  if (staffMemberId !== selection.staffMemberId || selectedCenterId !== selection.selectedCenterId) throw adapterError(403);
  const identity = { staffMemberId, selectedCenterId };
  if (row.status === "AVAILABLE") return {
    ...identity, status: "AVAILABLE", registrationId: id(row.registrationId),
    registrationVersion: integer(row.registrationVersion, 1),
  };
  if ((row.status === "UNAVAILABLE" || row.status === "AMBIGUOUS") && row.registrationId === null && row.registrationVersion === null)
    return { ...identity, status: row.status, registrationId: null, registrationVersion: null };
  return fail();
}
export type SelectedRegistrationDossier =
  { status: "AVAILABLE"; evidence: ApprovedRegistrationEvidence } |
  { status: "UNAVAILABLE" | "AMBIGUOUS"; evidence: null };

/** Both ports remain injected until separately admitted BFF routes exist. */
export async function readSelectedRegistrationDossier(input: {
  session: SurfaceSession; actorId: string; selection: StaffEvidenceSelection;
  isCurrentSelection: (selection: StaffEvidenceSelection) => boolean; signal: AbortSignal;
  loadLink: (selection: StaffEvidenceSelection, signal: AbortSignal) => Promise<unknown>;
  loadEvidence: (selection: RegistrationEvidenceSelection, signal: AbortSignal) => Promise<unknown>;
}): Promise<SelectedRegistrationDossier> {
  const { session, actorId, signal, isCurrentSelection, loadLink, loadEvidence } = input;
  const selection = Object.freeze({ staffMemberId: input.selection.staffMemberId, selectedCenterId: input.selection.selectedCenterId });
  const fence = () => {
    signal.throwIfAborted();
    if (!actorId.trim() || !Object.values(selection).every(value => UUID.test(value)) ||
      session.origin !== "https://bo.staging.pinohouse.art" || session.scope.surface !== "BO" ||
      !("centerId" in session.scope) || session.scope.centerId !== selection.selectedCenterId ||
      !isCurrentSelection(selection)) throw adapterError(403);
  };
  const verify = async () => {
    fence();
    const actor = await session.refresh(signal);
    fence();
    if (actor.userId !== actorId || !REQUIRED.every(key => session.context.authorize(key))) throw adapterError(403);
  };
  const readLink = async () => {
    await verify();
    const raw = await loadLink(selection, signal);
    fence();
    const link = decodeRegistrationEvidenceLink(raw, selection);
    await verify();
    return link;
  };
  const link = await readLink();
  if (link.status !== "AVAILABLE") return { status: link.status, evidence: null };
  const target = { ...selection, registrationId: link.registrationId };
  const evidence = await readApprovedRegistrationEvidence({
    session, actorId, signal, selection: target,
    isCurrentSelection: selected => selected.staffMemberId === target.staffMemberId &&
      selected.selectedCenterId === target.selectedCenterId && selected.registrationId === target.registrationId &&
      isCurrentSelection(selection),
    load: loadEvidence,
  });
  if (evidence.registrationVersion !== link.registrationVersion) throw adapterError(409);
  const confirmed = await readLink();
  if (confirmed.status !== "AVAILABLE" || confirmed.registrationId !== link.registrationId ||
    confirmed.registrationVersion !== link.registrationVersion) throw adapterError(409);
  return { status: "AVAILABLE", evidence: fenceDocumentMetadata(evidence, session.context.authorize("staff.record.private.view")) };
}
