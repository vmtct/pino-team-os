import {createWorkforceApi,workforceApi} from "./workforce-api";
import {ownIncome,ownDailyIncome} from "./tos-own-income-api";
import {createM11TosShiftFetch,m11TosShiftScopeMatches,type M11TosShiftScope} from "./tos-m11-native-shift";
import {readStaffStationTvs} from "./pnr-tv-station-read";
import {createWorkforceTraining,workforceTraining} from "./workforce-training-client";
export type ShiftReadPorts={workforce:typeof workforceApi;ownIncome:typeof ownIncome;ownDailyIncome:typeof ownDailyIncome;scope?:M11TosShiftScope;contextReads?:{training:Pick<typeof workforceTraining,"self">;duty:(centerId:string,workDate:string)=>ReturnType<typeof workforceApi.dutyBoard>};stationRead?:typeof readStaffStationTvs};
export const defaultShiftReadPorts:ShiftReadPorts={workforce:workforceApi,ownIncome,ownDailyIncome};
export function m11NativeShiftPorts(scope:M11TosShiftScope,fetcher?:typeof fetch,contextReads=false,stationReads=false):ShiftReadPorts{
 const transport=createM11TosShiftFetch(scope,fetcher,contextReads,stationReads),workforce=createWorkforceApi(transport);
 const context=workforce.context;
 workforce.context=async()=>{const value=await context();if(!m11TosShiftScopeMatches(value.data,scope))throw Error("NATIVE_SHIFT_SCOPE_CHANGED");return value;};
 return {workforce,scope,...(stationReads?{stationRead:async(centerId:string,centers:readonly string[],options:Parameters<typeof readStaffStationTvs>[2])=>{if(centerId!==scope.centerId)throw Error("STATION_SCOPE_INVALID");const rows=await readStaffStationTvs(centerId,centers,{signal:options?.signal,transport});options?.signal?.throwIfAborted();await workforce.context();options?.signal?.throwIfAborted();return rows;}}:{}),...(contextReads?{contextReads:{training:{self:createWorkforceTraining(transport).self},duty:(centerId:string,workDate:string)=>workforce.dutyBoard({centerId,workDate})}}:{}),ownIncome:(c,l,o)=>ownIncome(c,l,o,transport),ownDailyIncome:(c,s,e)=>ownDailyIncome(c,s,e,transport)};
}
