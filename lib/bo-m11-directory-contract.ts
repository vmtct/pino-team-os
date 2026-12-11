/** PAP-2706: BO Afterschool and Workshop exact private read apertures. */
export const M11_ACCOUNTS_PAGE="/bo/afterschool-accounts",M11_WORKSHOP_PAGE="/bo/mytime-workshops";
const accounts="/api/bo/identity/afterschool-users",workshop="/api/bo/learning/mytime-workshops";
const UUID="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const id=(v:string|null)=>v!==null&&new RegExp("^"+UUID+"$").test(v);
export function m11DirectoryModule(p:string){return p===M11_ACCOUNTS_PAGE?"afterschool-accounts":p===M11_WORKSHOP_PAGE?"mytime-workshops":null;}
export function targetsM11Directory(p:string){return [M11_ACCOUNTS_PAGE,M11_WORKSHOP_PAGE,accounts,workshop].some(base=>p===base||p.startsWith(base+"/"));}
export function m11DirectoryPage(p:string,q:URLSearchParams){
 if(!m11DirectoryModule(p))return null;
 for(const k of q.keys())if(!(p===M11_WORKSHOP_PAGE?["centerId","record"]:["centerId"]).includes(k)||q.getAll(k).length!==1||!id(q.get(k)))return null;
 return {path:p,centerId:q.get("centerId")};
}
export function m11DirectoryReadApi(url:URL,method:string,expectedCenter?:string){
 const p=url.pathname,q=url.searchParams,center=q.get("centerId");
 if(method!=="GET"||!id(center)||expectedCenter!==undefined&&center!==expectedCenter)return null;
 const accountList=p===accounts,accountHistory=new RegExp("^"+accounts+"/"+UUID+"/history$").test(p);
 const workshopList=p===workshop,workshopHistory=new RegExp("^"+workshop+"/"+UUID+"/history$").test(p),workshopDetail=new RegExp("^"+workshop+"/"+UUID+"$").test(p);
 if(!accountList&&!accountHistory&&!workshopList&&!workshopHistory&&!workshopDetail)return null;
 const allowed=accountList?["centerId","limit","afterParentId"]:accountHistory?["centerId","limit","cursor"]:workshopDetail?["centerId"]:["centerId","limit","beforeId"];
 for(const k of q.keys())if(!allowed.includes(k)||q.getAll(k).length!==1)return null;
 const limit=q.get("limit"),cursor=q.get("cursor");
 if(limit!==null&&(!/^[1-9][0-9]*$/.test(limit)||Number(limit)>(accountList||accountHistory?50:100)))return null;
 for(const k of ["afterParentId","beforeId"])if(q.has(k)&&!id(q.get(k)))return null;
 if(cursor!==null&&!/^[A-Za-z0-9_-]{1,2048}$/.test(cursor))return null;
 return {path:accountList||accountHistory?M11_ACCOUNTS_PAGE:M11_WORKSHOP_PAGE,centerId:center!,permission:accountList||accountHistory?"identity.parent_directory.view":"learning.mytime_workshop.bo_view"};
}
