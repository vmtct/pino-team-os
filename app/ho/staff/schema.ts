import { TddRegistry, type ModuleRow, type TableQuery } from "@/lib/workspace-schema";
import type { SurfaceProvider } from "@/lib/workspace-adapters/contracts";

import { staffFields, staffDefinition } from "@/app/shared/staff/schema";
export * from "@/app/shared/staff/schema";
type F = typeof staffFields;
type StaffRow = ModuleRow<F>;
type StaffRecord = { id: string; displayLabel: string; status: "active" | "inactive"; roleLabel: string | null };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function loadStaff(fetcher: typeof fetch, signal: AbortSignal): Promise<readonly StaffRow[]> {
  const response = await fetcher("/api/bo/workforce/staff-records", { method: "GET", signal });
  signal.throwIfAborted();
  if (!response.ok) throw Error("Staff directory denied");
  const raw: unknown = await response.json(); signal.throwIfAborted();
  if (!raw || typeof raw !== "object" || !("data" in raw) || !Array.isArray(raw.data)) throw Error("Invalid Staff directory");
  const staff = raw.data as StaffRecord[];
  if (staff.some(row => !row || !uuid.test(row.id) || typeof row.displayLabel !== "string" || !["active","inactive"].includes(row.status) ||
    (row.roleLabel !== null && typeof row.roleLabel !== "string"))) throw Error("Invalid Staff record");
  return staff.map(row => ({ id: row.id, name: row.displayLabel, status: row.status === "active" ? "Đang làm" : "Ngưng", role: row.roleLabel ?? "—" }));
}
export const staffProvider: SurfaceProvider<F> = {
  pagination: "local-ui",
  async list(_query, scope, fetcher, signal) {
    if (scope.surface !== "HO") throw Error("HO only");
    const rows = await loadStaff(fetcher, signal);
    return { records: rows.map(row => ({ row })), total: rows.length };
  },
  async detail(id, scope, fetcher, signal) {
    if (scope.surface !== "HO") throw Error("HO only");
    const rows = await loadStaff(fetcher, signal);
    const row = rows.find(row => row.id === id);
    return row ? { row } : null;
  },
};
/** Local registration validates the authoritative Salary metadata before runtime admission. */
const registry = new TddRegistry();
export const staffSchema = registry.register({
  ...staffDefinition,
  data: {
    id: "salary-ho-staff-read",
    list: async (_query: TableQuery<F>, _context, signal) => { const rows = await loadStaff(fetch, signal); return { rows, total: rows.length }; },
    detail: async (id: string, _context, signal) => (await loadStaff(fetch, signal)).find(row => row.id === id) ?? null,
  },
});
