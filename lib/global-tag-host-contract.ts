/** PAP-2863: exact HO Staging Global Tag management ingress, never a generic facade grant. */
export const GLOBAL_TAG_MANAGEMENT_ROOT = "/api/founder/global-tags/definitions";
export const GLOBAL_TAG_HO_HOST = "ho.staging.pinohouse.art";
const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const detail = new RegExp("^" + GLOBAL_TAG_MANAGEMENT_ROOT + "/" + uuid + "$");
const archive = new RegExp("^" + GLOBAL_TAG_MANAGEMENT_ROOT + "/" + uuid + "/archive$");
const associationRoot = "/api/founder/global-tags/associations";
const associationDetail = new RegExp("^" + associationRoot + "/(?:learning_mission|learning_specialty_v2|mytime_workshop_event|learning_syllabus|learning_syllabus_version|pinoria_item)/" + uuid + "$");
const family = /^\/api\/founder\/global-tags\/(?:definitions|associations)(?:\/|$)/i;
export function isGlobalTagAssociationCommand(pathname: string): boolean {
  return pathname === associationRoot;
}

export function isGlobalTagManagementNamespace(pathname: string): boolean {
  if (family.test(pathname)) return true;
  try { return family.test(decodeURIComponent(pathname)); }
  catch { return false; }
}

export function globalTagDefinitionHostDecision(host: string, pathname: string, method: string): "next" | "not_found" | null {
  if (!isGlobalTagManagementNamespace(pathname)) return null;
  if (host.toLowerCase() !== GLOBAL_TAG_HO_HOST) return "not_found";
  if (pathname === associationRoot) return method === "POST" ? "next" : "not_found";
  if (associationDetail.test(pathname)) return method === "GET" ? "next" : "not_found";
  const allowed = pathname === GLOBAL_TAG_MANAGEMENT_ROOT
    ? method === "GET" || method === "POST"
    : detail.test(pathname) ? method === "GET" || method === "PATCH"
    : archive.test(pathname) && method === "POST";
  return allowed ? "next" : "not_found";
}
