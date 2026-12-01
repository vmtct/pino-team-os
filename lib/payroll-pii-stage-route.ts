/** PAP-2493: exact, default-off synthetic Payroll review route.
 * This parser is not authorization. Server actor proof and current Center
 * read proof remain mandatory, and the existing live route is unchanged.
 */
export const PAYROLL_PII_STAGE_HOST="bo.staging.pinohouse.art";
export const PAYROLL_PII_STAGE_PATH="/bo/payroll-periods";
export const PAYROLL_PII_STAGE_PERIOD="00000000-0000-7000-8000-000000248102";
export const PAYROLL_PII_STAGE_STAFF="00000000-0000-7000-8000-000000248103";
export const PAYROLL_PII_STAGE_DAY="2026-11-20";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KEYS=new Set(["centerId","record","tab","incomeStaff","incomeDrawer","incomeDay","fromSettlement"]);
type Env={APP_ENV?:string;BO_UI_ONLY?:string;PAP2487_PAYROLL_PII_M1_FIXTURE?:string};
export type PayrollPiiStageRoute=Readonly<{centerId:string|null;record:string|null;tab:string|null;incomeStaff:string|null;incomeDrawer:string|null;incomeDay:string|null;fromSettlement:boolean}>;
export function parsePayrollPiiStageLocation(url:URL,selectedCenter?:string):PayrollPiiStageRoute|null {
 if(url.origin!=="https://"+PAYROLL_PII_STAGE_HOST||url.username||url.password||url.pathname!==PAYROLL_PII_STAGE_PATH||url.hash||(selectedCenter!==undefined&&!UUID.test(selectedCenter)))return null;
 const q=url.searchParams;
 if([...q.keys()].some(k=>!KEYS.has(k)||q.getAll(k).length!==1))return null;
 const centerId=q.get("centerId"),record=q.get("record"),tab=q.get("tab"),incomeStaff=q.get("incomeStaff"),incomeDrawer=q.get("incomeDrawer"),incomeDay=q.get("incomeDay"),fromSettlement=q.get("fromSettlement");
 if(centerId!==null&&(!UUID.test(centerId)||(selectedCenter!==undefined&&centerId!==selectedCenter)))return null;
 if(record!==null&&record!==PAYROLL_PII_STAGE_PERIOD)return null;
 if((incomeStaff!==null&&incomeStaff!==PAYROLL_PII_STAGE_STAFF)||(incomeDrawer!==null&&incomeDrawer!==PAYROLL_PII_STAGE_STAFF))return null;
 if((incomeDay!==null&&incomeDay!==PAYROLL_PII_STAGE_DAY)||(fromSettlement!==null&&fromSettlement!=="1"))return null;
 if(record===null&&[...q.keys()].some(k=>k!=="centerId"))return null;
 if(incomeStaff!==null&&incomeDrawer!==null)return null;
 if(incomeDrawer!==null&&(tab!=="settlements"||incomeDay!==null||fromSettlement!==null))return null;
 if((incomeDay!==null&&incomeStaff===null)||(fromSettlement!==null&&incomeDay===null))return null;
 if(tab!==null&&!(incomeStaff!==null?["overview","specialized","history"]:["overview","settlements","history"]).includes(tab))return null;
 return Object.freeze({centerId,record,tab,incomeStaff,incomeDrawer,incomeDay,fromSettlement:fromSettlement==="1"});
}
export function parsePayrollPiiStageRoute(url:URL,requestHost:string|null,env:Env,selectedCenter?:string):PayrollPiiStageRoute|null{
 if(env.APP_ENV!=="staging"||env.BO_UI_ONLY!=="enabled"||env.PAP2487_PAYROLL_PII_M1_FIXTURE!=="1"||requestHost!==PAYROLL_PII_STAGE_HOST)return null;
 return parsePayrollPiiStageLocation(url,selectedCenter);
}
