/** Exact ordinary staging paths; no query opt-in and no real Bill record in fixture mode. */
import {BILL_PII_MOCK_ID} from "./bill-pii-m1-fixture";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function billPiiStageLocation(surface:"BO"|"HO",origin:string,path:string,search:string,hash:string,selectedCenter?:string){
 if(hash||origin!==(surface==="BO"?"https://bo.staging.pinohouse.art":"https://ho.staging.pinohouse.art")||path!==(surface==="BO"?"/bo/bills":"/ho/billing/bills"))return false;
 const q=new URLSearchParams(search);
 for(const k of q.keys()){if(q.getAll(k).length!==1||!(k==="record"?q.get(k)===BILL_PII_MOCK_ID:k==="centerId"&&surface==="BO"&&uuid.test(q.get(k)??"")&&(!selectedCenter||q.get(k)===selectedCenter)))return false;}
 return !selectedCenter||surface==="BO"&&uuid.test(selectedCenter);
}
export function billPiiStageQuery(query:Readonly<Record<string,string|string[]|undefined>>){
 const q=new URLSearchParams();for(const [k,v] of Object.entries(query)){if(v===undefined)continue;if(typeof v!=="string")return null;q.set(k,v);}return q.toString();
}
