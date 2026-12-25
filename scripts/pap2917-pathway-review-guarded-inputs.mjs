/** PAP-2917: protected Staging-only review bindings. Never tracked or copied to Production. */
import assert from "node:assert/strict";
export const pathwayReviewFlag="PATHWAY_M1_REVIEW";
export const pathwayReviewIds=Object.freeze(["PATHWAY_M1_REVIEW_CENTER_ID","TOS_PATHWAY_M1_REVIEW_ACTOR_ID","PATHWAY_M1_REVIEW_CLASS_ID"]);
export const pathwayReviewDate="PATHWAY_M1_REVIEW_LOCAL_DATE";
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
export function resolvePathwayReviewBindings(config,inputs){
 assert.ok(config?.name==="pino-team-os-staging"&&config.main==="worker.team-staging.mjs"&&config.keep_vars===false&&config.vars?.APP_ENV==="staging","Pathway review requires guarded Team Staging");
 const keys=[pathwayReviewFlag,...pathwayReviewIds,pathwayReviewDate];assert.ok(keys.every(k=>!Object.hasOwn(config.vars,k)),"Review scope must come from protected inputs");
 const flag=inputs[pathwayReviewFlag]??"";assert.ok(["","enabled"].includes(flag),"Invalid Pathway review activation");
 const ids=pathwayReviewIds.map(k=>inputs[k]??"");const day=inputs[pathwayReviewDate]??"";
 if(flag==="enabled"||ids.some(Boolean)||day)assert.ok(ids.every(v=>typeof v==="string"&&uuid7.test(v)&&!v.startsWith("00000000-0000-7000-8000-000000000"))&&new Set(ids).size===ids.length&&date(day),"Invalid Pathway QA fixture scope");
 if(!flag)return config;
 return {...config,vars:{...config.vars,[pathwayReviewFlag]:flag,...Object.fromEntries(pathwayReviewIds.map((k,i)=>[k,ids[i]])),[pathwayReviewDate]:day}};
}

export function verifyPathwayReviewDeployment(config,response){
 const keys=[pathwayReviewFlag,...pathwayReviewIds,pathwayReviewDate],rows=response?.result?.resources?.bindings;
 assert.ok(response?.success===true&&Array.isArray(rows),"Pathway Worker metadata unavailable");
 const base={...config,vars:Object.fromEntries(Object.entries(config.vars).filter(([k])=>!keys.includes(k)))};
 const input=Object.fromEntries(keys.filter(k=>Object.hasOwn(config.vars,k)).map(k=>[k,config.vars[k]]));
 assert.deepEqual(resolvePathwayReviewBindings(base,input).vars,config.vars,"Invalid Pathway guarded config");
 for(const k of keys){
  const matches=rows.filter(b=>b.name===k);
  if(!Object.hasOwn(config.vars,k))assert.equal(matches.length,0,"Unexpected dormant Pathway review binding");
  else assert.ok(matches.length===1&&matches[0].type==="plain_text"&&matches[0].text===config.vars[k],"Pathway review binding mismatch");
 }
}
