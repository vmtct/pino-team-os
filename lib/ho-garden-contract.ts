// PAP-2904 Sky Garden, PAP-8 Pinoria World. Staging HO only.
export const gardenPath = "/api/ho/pinoria/garden/";
const id = "[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const detail = new RegExp("^(items|roots)/"+id+"$");
const transition = new RegExp("^(items|roots)/"+id+"/(publish|retire)$");
const template = new RegExp("^templates/"+id+"$");

export function gardenRoute(path:string, method:string) {
  if (!path.startsWith(gardenPath)) return null;
  const target = path.slice(gardenPath.length);
  const collection = target==="items" || target==="roots";
  if (method==="GET" && (collection || detail.test(target) || template.test(target))) return "read";
  if (method==="POST" && collection) return "collection";
  if (method==="PATCH" && detail.test(target)) return "update";
  if (method==="POST" && transition.test(target)) return "transition";
  if (method==="POST" && template.test(target)) return "activate";
  return null;
}
