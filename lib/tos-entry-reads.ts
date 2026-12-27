// Null is a confirmed unopened occurrence. Missing status still needs the legacy read.
export function needsOpeningDetail(row:{dayStatus?:unknown}){
 return row.dayStatus!==null;
}
// This hint only avoids a disabled endpoint. The server still admits every request.
export function guestSessionAvailable(env:{APP_ENV?:string;TOS_GUEST_HOUSE_MODE?:string}){
 return env.APP_ENV==="staging"&&env.TOS_GUEST_HOUSE_MODE==="GUEST_V1";
}
