import {createM11ReceptionFetch} from "./tos-m11-native-reception";
import type {M11TosShiftScope} from "./tos-m11-native-shift";
import {createReceptionHouseApi} from "./tos-reception-house-api";
import {createWalkinPassTosApi} from "./open-studio-walkin-tos-api";
import {readReceptionDay} from "./tos-reception-day-api";
export function createM11ReceptionPorts(scope:M11TosShiftScope,passWrites:boolean,fetcher?:typeof fetch){
 const transport=createM11ReceptionFetch(scope,passWrites,fetcher);
 return {house:createReceptionHouseApi(transport),pass:createWalkinPassTosApi(transport),passWrites,
  day:(c:string,d:string,s?:AbortSignal)=>readReceptionDay(c,d,s,transport)};
}
export type M11ReceptionPorts=ReturnType<typeof createM11ReceptionPorts>;
