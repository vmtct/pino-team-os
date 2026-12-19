/** PAP-2822 — Mission consumer: read-only, native HO Global Tag registry projection.
 * Existing Founder facade remains the authorization boundary (PAP-2863).
 * No definition mutations, record association writes, ACL changes or fallback classification.
 */
import { GLOBAL_TAG_MANAGEMENT_ROOT } from "./global-tag-host-contract";
import { BoApiError } from "./bo-api-error";

export const MISSION_TAG_REGISTRY_READ = "global_tag.definition.view";
export const MISSION_TAG_CATALOG_READ = "catalog.learning.view";
const colors = ["neutral", "accent", "info", "success", "warning", "danger"] as const;
type TagColor = typeof colors[number];
export type MissionRegistryTag = Readonly<{
  id: string;
  key: string;
  label: string;
  color: TagColor;
  status: "ACTIVE" | "ARCHIVED";
  version: number;
}>;
export type MissionRegistryScope = Readonly<{
  surface: "HO" | "BO" | "TOS";
  authorize: (permission: string) => boolean;
}>;
export type MissionRegistryPage = Readonly<{
  items: readonly MissionRegistryTag[];
  nextOffset: number | null;
  /** A full final permitted page is not proof that the registry is complete. */
  limitReached: boolean;
}>;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const validKey = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const maxOffset = 10000;
const invalid = () => new BoApiError(502, "Danh mục nhãn không đúng contract.", null);
function object(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw invalid();
  return raw as Record<string, unknown>;
}
function textLabel(raw: unknown): raw is string {
  return typeof raw === "string" && !!raw.trim() && raw === raw.trim().normalize("NFC") &&
    [...raw].length <= 80 && !/[\x00-\x1f\x7f]/.test(raw);
}
export function parseMissionRegistryTag(raw: unknown): MissionRegistryTag {
  const t = object(raw);
  if (typeof t.id !== "string" || !uuid.test(t.id) ||
      typeof t.key !== "string" || t.key.length > 64 || !validKey.test(t.key) ||
      !textLabel(t.label) || typeof t.color !== "string" ||
      !(colors as readonly string[]).includes(t.color) ||
      (t.status !== "ACTIVE" && t.status !== "ARCHIVED") ||
      typeof t.version !== "number" || !Number.isSafeInteger(t.version) || t.version < 1) throw invalid();
  // Strip management/audit metadata: consumer presents only the necessary projection.
  return Object.freeze({ id: t.id, key: t.key, label: t.label, color: t.color as TagColor, status: t.status, version: t.version });
}
function authorize(scope: MissionRegistryScope) {
  if (scope.surface !== "HO" || !scope.authorize(MISSION_TAG_CATALOG_READ) || !scope.authorize(MISSION_TAG_REGISTRY_READ))
    throw new BoApiError(403, "Không có quyền đọc danh mục nhãn trên HO.", null);
}
async function read(scope: MissionRegistryScope, path: string, fetcher: typeof fetch, signal: AbortSignal): Promise<unknown> {
  signal.throwIfAborted();
  authorize(scope);
  const res = await fetcher(path, { method: "GET", cache: "no-store", credentials: "same-origin", redirect: "error", signal });
  signal.throwIfAborted();
  authorize(scope);
  if (!res.ok) throw new BoApiError(res.status, "Không đọc được danh mục nhãn.", res.headers.get("x-request-id"));
  let raw: unknown;
  try { raw = await res.json(); } catch { throw invalid(); }
  signal.throwIfAborted();
  authorize(scope);
  return object(raw).data;
}
function orderOf(a: MissionRegistryTag, b: MissionRegistryTag) {
  return a.key < b.key ? -1 : a.key > b.key ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
/** Core lists ACTIVE definitions only; empty is an actual empty registry. */
export async function readMissionRegistryPage(scope: MissionRegistryScope, pagination: { limit: number; offset: number }, signal: AbortSignal, fetcher: typeof fetch = fetch): Promise<MissionRegistryPage> {
  const { limit, offset } = pagination;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100 ||
      !Number.isSafeInteger(offset) || offset < 0 || offset > maxOffset)
    throw new BoApiError(400, "Trang danh mục nhãn không hợp lệ.", null);
  const data = object(await read(scope, GLOBAL_TAG_MANAGEMENT_ROOT + "?limit=" + limit + "&offset=" + offset, fetcher, signal));
  if (!Array.isArray(data.items) || data.items.length > limit) throw invalid();
  const items = data.items.map(parseMissionRegistryTag);
  if (items.some((t, i) => t.status !== "ACTIVE" || (i > 0 && orderOf(items[i - 1]!, t) >= 0)) ||
      new Set(items.map(t => t.id)).size !== items.length ||
      new Set(items.map(t => t.key)).size !== items.length) throw invalid();
  const hasPossibleNext = items.length === limit;
  return Object.freeze({ items: Object.freeze(items), nextOffset: hasPossibleNext && offset + limit <= maxOffset ? offset + limit : null,
    limitReached: hasPossibleNext && offset + limit > maxOffset });
}
/** Fresh page reads; no static enum, cache or fallback when definitions change. */
export async function readMissionRegistry(scope: MissionRegistryScope, signal: AbortSignal, fetcher: typeof fetch = fetch): Promise<readonly MissionRegistryTag[]> {
  const all: MissionRegistryTag[] = [], ids = new Set<string>(), keys = new Set<string>();
  let offset = 0;
  for (;;) {
    const page = await readMissionRegistryPage(scope, { limit: 100, offset }, signal, fetcher);
    for (const tag of page.items) {
      if (ids.has(tag.id) || keys.has(tag.key) || (all.length && orderOf(all[all.length - 1]!, tag) >= 0)) throw invalid();
      ids.add(tag.id); keys.add(tag.key); all.push(tag);
    }
    if (page.limitReached) throw new BoApiError(409, "Danh mục nhãn vượt giới hạn phân trang; cần tải lại.", null);
    if (page.nextOffset === null) break;
    offset = page.nextOffset;
  }
  signal.throwIfAborted();
  authorize(scope);
  return Object.freeze(all);
}
/** Resolve an already-authorized association ID, including archived history.
 * Callers must supply only IDs from a record's authorized association projection.
 * This is not a discovery or association endpoint.
 */
export async function readMissionRegistryDefinition(scope: MissionRegistryScope, id: string, signal: AbortSignal, fetcher: typeof fetch = fetch): Promise<MissionRegistryTag> {
  if (!uuid.test(id)) throw new BoApiError(400, "ID nhãn không hợp lệ.", null);
  const tag = parseMissionRegistryTag(await read(scope, GLOBAL_TAG_MANAGEMENT_ROOT + "/" + id, fetcher, signal));
  if (tag.id !== id) throw invalid();
  return tag;
}
