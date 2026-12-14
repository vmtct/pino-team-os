/** PAP-2811: scoped live Student navigation hints, never authorization. */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function readScopedStudentRecordRoute(search:string,centerId:string){
 const p=new URLSearchParams(search),centers=p.getAll("centerId"),records=p.getAll("record"),surfaces=p.getAll("surface");
 const validCenter=uuid.test(centerId)&&(centers.length===0||(centers.length===1&&centers[0]===centerId));
 const validRecord=records.length===1&&uuid.test(records[0]!);
 const validSurface=surfaces.length===0||(surfaces.length===1&&surfaces[0]==="detail"&&validRecord);
 const invalid=!validCenter||records.length>1||(records.length===1&&!validRecord)||!validSurface;
 return {id:!invalid&&validRecord?records[0]!:null,detail:!invalid&&validRecord&&surfaces.length===1,invalid};
}
export function isLiveStudentQuery(url:URL){
 return url.pathname==="/bo"&&(url.searchParams.get("module")===null||url.searchParams.get("module")==="students");
}
