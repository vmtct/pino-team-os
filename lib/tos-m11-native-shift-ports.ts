import {createWorkforceApi,workforceApi} from "./workforce-api";
import {ownIncome,ownDailyIncome} from "./tos-own-income-api";
import {createM11TosShiftFetch,m11TosShiftScopeMatches,type M11TosShiftScope} from "./tos-m11-native-shift";
export type ShiftReadPorts={workforce:typeof workforceApi;ownIncome:typeof ownIncome;ownDailyIncome:typeof ownDailyIncome;scope?:M11TosShiftScope};
export const defaultShiftReadPorts:ShiftReadPorts={workforce:workforceApi,ownIncome,ownDailyIncome};
export function m11NativeShiftPorts(scope:M11TosShiftScope,fetcher?:typeof fetch):ShiftReadPorts{
 const transport=createM11TosShiftFetch(scope,fetcher),workforce=createWorkforceApi(transport);
 const context=workforce.context;
 workforce.context=async()=>{const value=await context();if(!m11TosShiftScopeMatches(value.data,scope))throw Error("NATIVE_SHIFT_SCOPE_CHANGED");return value;};
 return {workforce,scope,ownIncome:(c,l,o)=>ownIncome(c,l,o,transport),ownDailyIncome:(c,s,e)=>ownDailyIncome(c,s,e,transport)};
}
