/** PAP-2488: exact current operational Staff projection, separate from original evidence. */
const UUID_V7 = "[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const PATH = new RegExp("^workforce/staff-records/(" + UUID_V7 + ")/current-profile$");
export const isStaffProfileId = (value: unknown): value is string => typeof value === "string" && new RegExp("^" + UUID_V7 + "$").test(value);
export function matchStaffCurrentProfilePath(path: string): string | null {
  return PATH.exec(path)?.[1] ?? null;
}
export function staffCurrentProfileCenter(query: URLSearchParams): string {
  const ids = query.getAll("centerId");
  if (query.size !== 1 || ids.length !== 1 || !isStaffProfileId(ids[0])) throw new RangeError("One canonical selected Center is required");
  return ids[0];
}
