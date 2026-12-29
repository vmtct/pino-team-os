const root = "/api/founder/pinoria/companions/v2";
export function companionPath(path:string) {
  return /^\/api\/founder\/+pinoria\/companions\/v2(?:\/|$)/i.test(path);
}

export function companionAllowed(host:string, path:string, method:string) {
  if(host.toLowerCase()!=="ho.staging.pinohouse.art")return false;
  if(method==="GET")return path===root+"/catalog";
  return method==="POST" && ["preview","drafts","publish","grants","owned","hatch"].some(op=>path===root+"/"+op);
}
