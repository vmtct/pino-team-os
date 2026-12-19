// PAP-2454: offline custom-domain metadata review, not runtime admission.
// A match is necessary but cannot establish access, route or browser isolation.
type Surface="BO"|"TOS"|"PINER";
type Expected=Readonly<{origin:string;service:string}>;
export type StagingPersonViewDomain=Readonly<{hostname:string;service:string;enabled:boolean}>;
export type StagingPersonViewTopology=Readonly<Record<Surface,Expected>>;
type Result=Readonly<{status:"METADATA_MATCH_ONLY"|"NOT_VERIFIED";reason?:string}>;
const surfaces:readonly Surface[]=["BO","TOS","PINER"];
const ordinary=new Set(["ho.staging.pinohouse.art","bo.staging.pinohouse.art","tos.staging.pinohouse.art","app.staging.pinohouse.art","piner.staging.pinohouse.art","staging.pinohouse.art"]);
const fail=(reason:string):Result=>Object.freeze({status:"NOT_VERIFIED",reason});
function hostname(origin:string):string|null{
  try{
    const u=new URL(origin);
    return u.protocol==="https:"&&u.origin===origin&&/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.staging\.pinohouse\.art$/.test(u.hostname)?u.hostname:null;
  }catch{return null;}
}
export function reviewStagingPersonViewTopology(environment:string,expected:StagingPersonViewTopology,domains:readonly StagingPersonViewDomain[]):Result{
  if(environment!=="staging")return fail("ENVIRONMENT");
  if(!expected||Object.keys(expected).length!==surfaces.length||!Array.isArray(domains))return fail("MANIFEST");
  if(domains.some(d=>!d||typeof d.hostname!=="string"||typeof d.service!=="string"||typeof d.enabled!=="boolean"))return fail("DOMAIN_METADATA");
  const exact=(host:string,service:string)=>{
    const found=domains.filter(d=>d&&d.hostname.toLowerCase().replace(/\.$/,"")===host);
    return found.length===1&&found[0].hostname===host&&found[0].service===service&&found[0].enabled===true;
  };
  if(!exact("ho.staging.pinohouse.art","pino-team-os-staging"))return fail("HO_METADATA");
  const seen=new Set<string>();
  for(const surface of surfaces){
    const item=expected[surface];
    const host=item&&hostname(item.origin);
    if(!host||ordinary.has(host)||seen.has(host)||!item||!/^[a-z0-9][a-z0-9-]*-staging$/.test(item.service))return fail("TARGET_MANIFEST");
    seen.add(host);
    if(!exact(host,item.service))return fail("TARGET_METADATA");
  }
  return Object.freeze({status:"METADATA_MATCH_ONLY"});
}
