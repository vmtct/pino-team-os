// PAP-2706: shared pure Product Plans navigation grammar; no runtime authority.
import {isPlanId} from "./product-plan-native-contract";
export const nativePath="/ho/billing/product-plans";
export const planTabs=["overview","subscriptions","history"] as const;
export type PlanTab=typeof planTabs[number];
export function parseNativePlanQuery(query:URLSearchParams){
 if([...query.keys()].some(k=>!["record","tab"].includes(k)||query.getAll(k).length!==1))return null;
 const record=query.get("record"),tab=query.get("tab");
 if(record!==null&&!isPlanId(record)||tab!==null&&(!record||!planTabs.includes(tab as PlanTab)))return null;
 return {record,tab:(tab??"overview") as PlanTab};
}
export function nativePlanUrl(record:string|null,tab:PlanTab="overview"){
 if(record!==null&&!isPlanId(record)||!planTabs.includes(tab)||record===null&&tab!=="overview")throw Error("Invalid Product Plan navigation");
 const q=new URLSearchParams();if(record)q.set("record",record);if(tab!=="overview")q.set("tab",tab);
 return nativePath+(q.size?"?"+q:"");
}
