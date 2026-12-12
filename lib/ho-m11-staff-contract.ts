/** PAP-2706 / PAP-2715: exact private record-only HO Staff scope. */
import {staffExpectedPrincipalHeader} from "./ho-manual-staff-create-client";
export const M11_HO_STAFF_PAGE="/ho/staff",M11_HO_STAFF_DIRECTORY="/api/ho/staff/directory",M11_HO_STAFF_CREATE="/api/ho/staff/create";
const id=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
export function m11HoStaffPage(q:URLSearchParams){for(const k of q.keys())if(k!=="record"||q.getAll(k).length!==1||!id(q.get(k)))return null;return {record:q.get("record")};}
export function m11HoStaffApi(p:string,m:string):"directory"|"create"|"receipt"|null{
 if(m==="GET"&&(p===M11_HO_STAFF_DIRECTORY||p.startsWith(M11_HO_STAFF_DIRECTORY+"/")&&id(p.slice(M11_HO_STAFF_DIRECTORY.length+1))))return "directory";
 if(m==="POST"&&p===M11_HO_STAFF_CREATE)return "create";
 if(m==="POST"&&p===M11_HO_STAFF_CREATE+"/receipt")return "receipt";
 return null;
}
export function targetsM11HoStaffApi(p:string){try{p=decodeURIComponent(p)}catch{}p=p.toLowerCase();return p==="/api/ho/staff"||p.startsWith("/api/ho/staff/");}
export function m11HoStaffRequest(r:Request,founder:string){
 const u=new URL(r.url),h=r.headers,op=m11HoStaffApi(u.pathname,r.method);
 return !!op&&u.origin==="https://ho.pinohouse.art"&&h.get("host")==="ho.pinohouse.art"&&!u.username&&!u.password&&!u.hash&&!u.search&&!h.has("next-action")&&!h.has("x-pino-staging-core-version")&&id(founder)&&h.get(staffExpectedPrincipalHeader)===founder&&(!h.has("sec-fetch-site")||h.get("sec-fetch-site")==="same-origin")&&(!h.has("origin")||h.get("origin")===u.origin)&&(op==="directory"?!r.body&&!h.has("idempotency-key"):h.get("origin")===u.origin&&h.get("content-type")?.split(";")[0]?.trim().toLowerCase()==="application/json"&&/^[a-zA-Z0-9:_-]{8,120}$/.test(h.get("idempotency-key")??""));
}
