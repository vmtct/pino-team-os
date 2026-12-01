/** PAP-2488 / PAP-2444: exact original registration read paths only. */
const UUID_V7 = "[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const PATH = new RegExp("^workforce/staff-records/(" + UUID_V7 + ")/private/(?:registration-link|registrations/(" + UUID_V7 + "))$");
const CENTER = new RegExp("^" + UUID_V7 + "$");
export function matchStaffRegistrationEvidencePath(path: string): { staffMemberId: string; registrationId: string | null } | null {
  const match = PATH.exec(path);
  return match ? { staffMemberId: match[1]!, registrationId: match[2] ?? null } : null;
}
export function staffRegistrationEvidenceCenter(query: URLSearchParams): string {
  const ids = query.getAll("centerId");
  if (query.size !== 1 || ids.length !== 1 || !CENTER.test(ids[0]!)) throw new RangeError("One canonical selected Center is required");
  return ids[0]!;
}
