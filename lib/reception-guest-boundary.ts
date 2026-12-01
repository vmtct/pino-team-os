/** PAP-1568: preserve Guest request grammar before generic BFF query/body normalization.
 * Core still owns identity, Center authorization, operation validation and receipts.
 */
const prefix="pinoria/house/guests";
const canonicalId=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export function receptionGuestBoundary(method:string,path:string,query:URLSearchParams):400|405|null{
 if(path!==prefix&&!path.startsWith(prefix+"/"))return null;
 const action=path.slice(prefix.length+1);
 if(action==="search"||action==="recent"){
  if(method!=="GET")return 405;
  const required=action==="search"?["centerId","query"]:["centerId"];
  const allowed=action==="search"?[...required,"limit"]:required;
  for(const name of query.keys())if(!allowed.includes(name)||query.getAll(name).length!==1)return 400;
  if(required.some(name=>query.getAll(name).length!==1))return 400;
  if(!canonicalId.test(query.get("centerId")??""))return 400;
  if(action==="search"){
   const term=query.get("query")?.trim()??"";
   if(term.length<2||term.length>120)return 400;
   const limit=query.get("limit");
   if(limit!==null&&(!/^[1-9]\d?$/.test(limit)||Number(limit)>50))return 400;
  }
  return null;
 }
 if(action==="check-in"||action==="check-out"){
  if(method!=="POST")return 405;
  return Array.from(query.keys()).length===0?null:400;
 }
 return 400;
}
