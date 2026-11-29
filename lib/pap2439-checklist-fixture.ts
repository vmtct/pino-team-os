// PAP-2439 / PAP-759: isolated M1-A checklist fixture model, never a live command boundary.
export type ChecklistMode = "CHECK" | "CHECK_PHOTO";
export type ChecklistStatus = "DRAFT" | "PUBLISHED" | "RETIRED";
export type ChecklistItem = Readonly<{ id: string; label: string; mode: ChecklistMode; status: ChecklistStatus; version: number }>;
export type ChecklistAssignment = Readonly<{ classId: string; itemIds: readonly string[]; version: number }>;
export type OpeningContext = Readonly<{ classId: string; occurrenceId: string; centerId: string; openerId: string; diaryOnly: boolean }>;
export type ChecklistPhoto = Readonly<{ id: string; occurrenceId: string; centerId: string; actorId: string; itemId: string | null }>;
export type ChecklistAnswer = Readonly<{ itemId: string; checked: boolean; photo?: ChecklistPhoto }>;
export type ChecklistRequirement = Readonly<{ id: string; label: string; mode: ChecklistMode; version: number }>;
export type ChecklistReceipt = Readonly<{ context: OpeningContext; requirements: readonly ChecklistRequirement[]; answers: readonly ChecklistAnswer[]; setupPhoto?: ChecklistPhoto; fingerprint: string }>;
export type ChecklistFixture = Readonly<{ catalog: readonly ChecklistItem[]; assignment: ChecklistAssignment; receipts: readonly ChecklistReceipt[] }>;
export const checklistSeed: ChecklistFixture = {
  catalog: [
    { id: "checklist-01", label: "Kiểm tra bàn ghế", mode: "CHECK", status: "PUBLISHED", version: 1 },
    { id: "checklist-02", label: "Kiểm tra học cụ", mode: "CHECK_PHOTO", status: "PUBLISHED", version: 1 },
    { id: "checklist-03", label: "Kiểm tra ánh sáng", mode: "CHECK", status: "DRAFT", version: 1 },
  ],
  assignment: { classId: "RUNNING-CLASS-MOCK-001", itemIds: ["checklist-01", "checklist-02"], version: 1 },
  receipts: [],
};
function invariant(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(message); }
export function saveChecklistItem(catalog: readonly ChecklistItem[], input: Omit<ChecklistItem,"version">, expectedVersion?: number): readonly ChecklistItem[] {
  const prior = catalog.find(item => item.id === input.id);
  const label = input.label.trim();
  invariant(input.id && label && label.length <= 200, "INVALID_ITEM");
  invariant(input.mode === "CHECK" || input.mode === "CHECK_PHOTO", "INVALID_MODE");
  invariant(["DRAFT", "PUBLISHED", "RETIRED"].includes(input.status), "INVALID_STATUS");
  invariant(prior ? prior.version === expectedVersion : expectedVersion === undefined, "STALE_ITEM");
  const item = { ...input, label, version: (prior?.version ?? 0) + 1 };
  return prior ? catalog.map(row => row.id === input.id ? item : row) : [...catalog, item];
}
export function updateAssignment(catalog: readonly ChecklistItem[], assignment: ChecklistAssignment, itemIds: readonly string[], expectedVersion: number): ChecklistAssignment {
  invariant(assignment.version === expectedVersion, "STALE_ASSIGNMENT");
  invariant(new Set(itemIds).size === itemIds.length, "DUPLICATE_ITEM");
  invariant(itemIds.every(id => catalog.some(item => item.id === id && (item.status === "PUBLISHED" || assignment.itemIds.includes(id)))), "UNAVAILABLE_ITEM");
  return { ...assignment, itemIds: [...itemIds], version: assignment.version + 1 };
}
export function requirementsFor(fixture: ChecklistFixture, context: OpeningContext): readonly ChecklistRequirement[] {
  invariant(context.classId === fixture.assignment.classId, "WRONG_CLASS");
  if (context.diaryOnly) return [];
  return fixture.assignment.itemIds.flatMap(id => {
    const item = fixture.catalog.find(row => row.id === id && row.status === "PUBLISHED");
    return item ? [{ id: item.id, label: item.label, mode: item.mode, version: item.version }] : [];
  });
}
export function checklistFingerprint(requirements: readonly ChecklistRequirement[]): string {
  return JSON.stringify(requirements.map(({id,version}) => [id,version]));
}
function validatePhoto(photo: ChecklistPhoto | undefined, context: OpeningContext, itemId: string | null) {
  invariant(photo && photo.id && photo.occurrenceId === context.occurrenceId && photo.centerId === context.centerId && photo.actorId === context.openerId && photo.itemId === itemId, "INVALID_PHOTO");
  return photo;
}
export function openChecklistFixture(fixture: ChecklistFixture, context: OpeningContext, input: { fingerprint: string; answers: readonly ChecklistAnswer[]; setupPhoto?: ChecklistPhoto }, authorized: OpeningContext): ChecklistFixture {
  invariant(context.classId === authorized.classId && context.occurrenceId === authorized.occurrenceId && context.centerId === authorized.centerId && context.openerId === authorized.openerId && context.diaryOnly === authorized.diaryOnly, "WRONG_CONTEXT");
  invariant(context.classId === fixture.assignment.classId, "WRONG_CLASS");
  if (context.diaryOnly) return fixture;
  const prior = fixture.receipts.find(receipt => receipt.context.occurrenceId === context.occurrenceId);
  if (prior) {
    invariant(prior.context.centerId === context.centerId && prior.context.openerId === context.openerId && prior.context.classId === context.classId, "ALREADY_OPEN_OR_WRONG_OCCURRENCE");
    return fixture;
  }
  const requirements = requirementsFor(fixture, context);
  invariant(input.fingerprint === checklistFingerprint(requirements), "STALE_REQUIREMENTS");
  invariant(input.answers.length === requirements.length && new Set(input.answers.map(a=>a.itemId)).size === requirements.length, "INCOMPLETE_ANSWERS");
  const photos = new Set<string>();
  const answers = requirements.map(item => {
    const answer = input.answers.find(a=>a.itemId===item.id);
    invariant(answer?.checked, "UNCHECKED_ITEM");
    if (item.mode === "CHECK_PHOTO") {
      const photo = validatePhoto(answer.photo, context, item.id);
      invariant(!photos.has(photo.id), "DUPLICATE_PHOTO");
      photos.add(photo.id);
      return { itemId: item.id, checked: true, photo: {...photo} };
    }
    invariant(!answer.photo, "UNEXPECTED_PHOTO");
    return { itemId: item.id, checked: true };
  });
  const setup = photos.size === 0 ? validatePhoto(input.setupPhoto, context, null) : undefined;
  invariant(!photos.size || !input.setupPhoto, "UNEXPECTED_SETUP_PHOTO");
  return { ...fixture, receipts: [...fixture.receipts, { context: {...context}, requirements: requirements.map(item=>({...item})), answers, ...(setup ? {setupPhoto: {...setup}} : {}), fingerprint: input.fingerprint }] };
}
