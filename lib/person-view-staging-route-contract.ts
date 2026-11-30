// PAP-2454: offline route contract for future Staging integration.
// Classification is not authentication, authorization, or routing permission.
// Keep unmounted until the actual canonical provider and host gates are verified.
import {reviewStagingPersonViewTopology,type StagingPersonViewTopology,type StagingPersonViewDomain} from "./person-view-staging-topology-review";
type Surface="HO"|"BO"|"TOS"|"PINER";
const surfaces:readonly Surface[]=["HO","BO","TOS","PINER"];
const uuidV7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
type Candidate = Readonly<{surface:Surface; operation:"issue"|"launch"|"activate"|"exit"|"profile"|"directory"|"portfolio"; requiresCanonicalQueryValidation?:true}>;
export function describeStagingPersonViewRoute(environment:string, rawUrl:string, method:string,topology?:Readonly<{expected:StagingPersonViewTopology;domains:readonly StagingPersonViewDomain[]}>):Candidate|null {
  if(environment!=="staging" || typeof rawUrl!=="string" || rawUrl.length>2048) return null;
  if(!topology || reviewStagingPersonViewTopology(environment,topology.expected,topology.domains).status!=="METADATA_MATCH_ONLY")return null;
  const origins=Object.freeze({HO:"https://ho.staging.pinohouse.art",BO:topology.expected.BO.origin,TOS:topology.expected.TOS.origin,PINER:topology.expected.PINER.origin});
  let url:URL;
  try { url=new URL(rawUrl); } catch { return null; }
  if(url.href!==rawUrl || url.username || url.password || url.hash || rawUrl.endsWith("?") || rawUrl.endsWith("#")) return null;
  const surface=surfaces.find(s=>origins[s]===url.origin);
  if(!surface) return null;
  const path=url.pathname;
  // Only classify the exact query shape; Core remains the sole value/scope validator.
  if(surface==="PINER" && method==="GET" && path==="/support/view/portfolio"){
    if(!url.search || url.search.length>1024) return null;
    const q=url.searchParams;
    const exact=(names:string[])=>[...q.keys()].length===names.length&&names.every(k=>q.getAll(k).length===1);
    const kind=q.get("kind"),cursor=["cursorPostId","cursorOccurredAt","cursorEditorialVersion"];
    const validShape=kind==="detail"?exact(["kind","postId"])
      :kind==="media"?exact(["kind","postId","attachmentId","editorialVersion"])
      :kind==="list"?exact(["kind","limit",...(cursor.some(k=>q.has(k))?cursor:[])]):false;
    return validShape?Object.freeze({surface,operation:"portfolio",requiresCanonicalQueryValidation:true}):null;
  }
  if(url.search) return null;
  if(surface==="HO") {
    const id=/^\/support\/persons\/([^/]+)\/issue$/.exec(path)?.[1];
    return method==="POST"&&id&&uuidV7.test(id)?Object.freeze({surface,operation:"issue"}):null;
  }
  const operation=method==="GET"
    ? path==="/support/view/launch"?"launch"
    : surface==="TOS"&&path==="/support/view/profile"?"profile"
    : surface==="BO"&&path==="/support/view/directory"?"directory"
    : null
    : method==="POST"?path==="/support/view/activate"?"activate":path==="/support/view/exit"?"exit":null:null;
  return operation?Object.freeze({surface,operation}):null;
}
