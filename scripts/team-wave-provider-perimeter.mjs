/** PAP-2643: provider inventory ordering is not security identity.
 * Keep every field and nested array value; only normalize object keys and
 * the top-level unordered inventories. No filtering of routes or bindings. */
import {createHash} from 'node:crypto';
export function canonicalProviderValue(v){
 if(Array.isArray(v))return v.map(canonicalProviderValue);
 if(v!==null&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonicalProviderValue(v[k])]));
 return v;
}
export function sortProviderRecords(records){
 return records.map(canonicalProviderValue).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'en'));
}
export function providerPerimeterSha256({domains,routes,preview}){
 return createHash('sha256').update(JSON.stringify(canonicalProviderValue({domains:sortProviderRecords(domains),routes:sortProviderRecords(routes),preview}))).digest('hex');
}
