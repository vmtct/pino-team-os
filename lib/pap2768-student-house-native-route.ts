/** Exact local-only review destinations; never a real policy or runtime authority. */
export const PAP2768_RECEPTION_ROUTE="/tos/reception/overview";
export const PAP2768_STATION_ROUTE="/tos/station/overview";
export const PAP2768_TV_ROUTE="/tv/house-ambient/tvp2-house-ambient-pap2768-mock-001";
export function isStudentHouseLocalReview(origin:string,opaqueOrigin:string,path:string,search:string,hash:string){
 return ["http://desktop-isrdren:8800","http://desktop-isrdren.tail3ee007.ts.net:8800","http://192.168.1.6:8800"].includes(origin)&&opaqueOrigin==="null"&&!search&&!hash&&(path===PAP2768_STATION_ROUTE||path===PAP2768_TV_ROUTE||path===PAP2768_RECEPTION_ROUTE);
}
