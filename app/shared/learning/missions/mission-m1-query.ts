/** PAP-2394: canonical authenticated Mission admission. No fixture identity. */
export const MISSION_M1_READ = "catalog.learning.view";
export const MISSION_M1_EDIT = "learning.mission.manage";
export function hasMissionM1Permissions(keys:readonly string[]):boolean {
 return keys.includes(MISSION_M1_READ)&&keys.includes(MISSION_M1_EDIT);
}

/** PAP-2394 M3: live route accepts only actual Mission UUIDv7 records, never mock IDs. */
export function parseMissionIntegratedQuery(params:URLSearchParams):{record?:string}|null {
 const tracking=new Set(["utm_source","utm_medium","utm_campaign","utm_term","utm_content"]);
 if([...params.keys()].some(k=>k!=="record"&&!tracking.has(k))||params.getAll("record").length>1)return null;
 const record=params.get("record");
 return record===null?{}:/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(record)?{record}:null;
}

/** PAP-2532: navigation syntax only; real server authorization and staging flag remain mandatory. */
export function isMissionMediaReviewQuery(params:URLSearchParams):boolean {
 const tracking=new Set(["utm_source","utm_medium","utm_campaign","utm_term","utm_content"]);
 return [...params.keys()].every(k=>k==="mediaReview"||tracking.has(k))&&params.getAll("mediaReview").length===1&&params.get("mediaReview")==="1";
}
