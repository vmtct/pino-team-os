/** PAP-767 / PAP-759: exact staging-only admission contract.
 * Shared host-boundary keeper must consume this before enabling the feature.
 * Return null outside the namespace so existing routes retain their policies.
 */
const uuid="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
// PAP-1999: lowercase canonical UI paths; existing exact uppercase links still resolve.
const boPage=new RegExp("^/bo/opening-evidence/(?:class|reception|CLASS|RECEPTION)/"+uuid+"$");
const boDetail=new RegExp("^/api/bo/opening-evidence/(?:CLASS|RECEPTION)/"+uuid+"$");
const boReview=new RegExp("^/api/bo/opening-evidence/(?:CLASS|RECEPTION)/"+uuid+"/review$");
const boPhoto=new RegExp("^/api/bo/opening-evidence/(?:CLASS|RECEPTION)/"+uuid+"/photo/"+uuid+"$");
const inside=(path:string,root:string)=>path===root||path.startsWith(root+"/");
const boRoots=["/bo/opening-evidence","/api/bo/opening-evidence"];
const closing=new RegExp("^/api/bo/opening-evidence/CLASS/"+uuid+"/closing(?:/photo/"+uuid+")?$");
const closingReview=new RegExp("^/api/bo/opening-evidence/CLASS/"+uuid+"/closing/review$");
const tosRoots=["/api/workforce/class-closing","/api/workforce/class-opening","/api/workforce/reception/ready"];
export function openingEvidenceHostDecision(host:string,path:string,method:string):"next"|"not_found"|null{
 const hostname=host.toLowerCase().split(":")[0],verb=method.toUpperCase();
 if(boRoots.some(root=>inside(path,root))){
  if(hostname!=="bo.staging.pinohouse.art")return "not_found";
  if(path==="/bo/opening-evidence"||boPage.test(path))return verb==="GET"||verb==="HEAD"?"next":"not_found";
  if(path==="/api/bo/opening-evidence"||boDetail.test(path)||boPhoto.test(path)||closing.test(path))return verb==="GET"?"next":"not_found";
  return (boReview.test(path)||closingReview.test(path))&&verb==="POST"?"next":"not_found";
 }
 const root=tosRoots.find(root=>inside(path,root));
 if(!root)return null;
 if(hostname!=="tos.staging.pinohouse.art")return "not_found";
 if(path===root)return verb==="GET"||verb==="POST"?"next":"not_found";
 if(!root.endsWith("class-closing")&&path===root+"/append")return verb==="POST"?"next":"not_found";
 if(path===root+"/photo")return verb==="GET"?"next":"not_found";
 return "not_found";
}

/** One module key for the canonical native list and exact typed detail. */
export function openingEvidenceBoModule(path:string):"opening-evidence"|null{
 return path==="/bo/opening-evidence"||boPage.test(path)?"opening-evidence":null;
}
