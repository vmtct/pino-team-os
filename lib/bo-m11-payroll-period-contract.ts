/** PAP-2706 / PAP-1985: Phase R only; reuse existing authenticated Core readers. */
export const M11_PAYROLL_PERIOD_PAGE="/bo/payroll-periods";
const ROOT="/api/bo/workforce/payroll/periods";
const UUID="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const id=(v:string|null)=>v!==null&&new RegExp("^"+UUID+"$").test(v);
const day=(v:string)=>{if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v))return false;const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v;};
export function targetsM11PayrollPeriodRead(path:string){return path.startsWith(ROOT+"/")&&path.slice(ROOT.length).split("/").some(p=>p==="history"||p==="income-history");}
export function m11PayrollPeriodPage(q:URLSearchParams){
 const allowed=["centerId","record","tab","incomeDrawer","incomeStaff","incomeDay","incomeException","fromSettlement"];
 for(const k of q.keys())if(!allowed.includes(k)||q.getAll(k).length!==1)return null;
 const center=q.get("centerId"),record=q.get("record"),tab=q.get("tab"),drawer=q.get("incomeDrawer"),staff=q.get("incomeStaff"),date=q.get("incomeDay"),exception=q.get("incomeException"),from=q.get("fromSettlement");
 for(const v of [center,record,drawer,staff,exception])if(v!==null&&!id(v))return null;
 if(!record&&(tab!==null||drawer!==null||staff!==null||date!==null||exception!==null||from!==null))return null;
 if(drawer!==null&&(staff!==null||date!==null||exception!==null||from!==null||tab!=="settlements"))return null;
 if((date!==null||exception!==null||from!==null)&&staff===null)return null;
 if(exception!==null&&(date!==null||from!==null)||date!==null&&!day(date)||from!==null&&(from!=="1"||date===null))return null;
 if(tab!==null&&!(staff!==null?(date!==null?["overview","specialized","history"]:["overview","history"]):["overview","settlements","history"]).includes(tab))return null;
 return {path:M11_PAYROLL_PERIOD_PAGE,centerId:center};
}
export function m11PayrollPeriodReadApi(url:URL,method:string){
 const p=url.pathname,q=url.searchParams;
 const hist=new RegExp("^"+ROOT+"/"+UUID+"/history$").test(p),income=new RegExp("^"+ROOT+"/"+UUID+"/staff/"+UUID+"/income-history$").test(p);
 if(method!=="GET"||!hist&&!income||!id(q.get("centerId")))return null;
 for(const k of q.keys())if(!["centerId","limit","offset"].includes(k)||q.getAll(k).length!==1)return null;
 const limit=q.get("limit"),offset=q.get("offset");
 if(limit!==null&&(!/^[1-9][0-9]*$/.test(limit)||Number(limit)>(income?10:50)))return null;
 if(offset!==null&&(!/^(0|[1-9][0-9]*)$/.test(offset)||Number(offset)>10000))return null;
 return {path:M11_PAYROLL_PERIOD_PAGE,centerId:q.get("centerId")!,permission:"payroll.period.view"};
}
