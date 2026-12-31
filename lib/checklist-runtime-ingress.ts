/** PAP-2489 / SCH-OPENING-EVIDENCE: exact staging-only runtime ingress.
 * No URL flag or browser-supplied claim activates runtime. Fixture and real
 * providers are mutually exclusive; absent or invalid configuration is OFF. */
export type ChecklistRuntimeEnv={APP_ENV?:string;CHECKLIST_M3_RUNTIME?:string;CHECKLIST_M1_REVIEW?:string};
export function configuredChecklistRuntime(env:ChecklistRuntimeEnv):boolean{
 return env.APP_ENV==="staging"&&env.CHECKLIST_M3_RUNTIME==="enabled"&&
  (env.CHECKLIST_M1_REVIEW===undefined||env.CHECKLIST_M1_REVIEW==="disabled");
}
const ho="/api/ho/checklist",bo="/api/bo/delivery/running-classes";
const id="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const boNamespace=/^\/api\/bo\/delivery\/running-classes\/[^/]*\/checklist(?:\/|$)/i;
const boRoute=new RegExp("^"+bo+"/"+id+"/checklist(?:/(capabilities))?$");
const hoItem=new RegExp("^"+ho+"/"+id+"$");
export function checklistRuntimeHostDecision(hostname:string,pathname:string,method:string):"next"|"not_found"|null{
 const lower=pathname.toLowerCase();
 if(lower===ho||lower.startsWith(ho+"/")){
  const admitted=hostname==="ho.staging.pinohouse.art"&&
   ((pathname===ho||pathname===ho+"/shifts")&&(method==="GET"||method==="POST")||
    pathname===ho+"/capabilities"&&method==="GET"||
    hoItem.test(pathname)&&method==="PATCH");
  return admitted?"next":"not_found";
 }
 if(boNamespace.test(pathname)){
  const match=boRoute.exec(pathname);
  return hostname==="bo.staging.pinohouse.art"&&match&&(method==="GET"||(!match[1]&&method==="PATCH"))?"next":"not_found";
 }
 return null;
}

/** Runtime navigation syntax only. Neither a record link nor analytics
 * metadata grants access. The M1 mock identifier is deliberately invalid. */
export function parseHoChecklistRuntimeQuery(q:URLSearchParams):{record?:string}|null{
 const keys=[...q.keys()].filter(k=>!["utm_source","utm_medium","utm_campaign","utm_term","utm_content"].includes(k));
 if(!keys.length)return {};
 if(keys.length!==1||keys[0]!=="record")return null;
 const record=q.get("record");
 return record&&new RegExp("^"+id+"$").test(record)?{record}:null;
}
