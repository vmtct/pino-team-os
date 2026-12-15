import {academyModules} from "./content";
/** Accent-insensitive catalogue search; display only stable module codes in the menu. */
const fold=(s:string)=>s.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{M}/gu,"").replace(/đ/g,"d").trim();
export function searchAcademy(query:string){
 const q=fold(query);
 if(!q)return academyModules;
 const compact=(s:string)=>s.replace(/[^a-z0-9]/g,"");
 const qc=compact(q);
 return academyModules.filter(m=>{const code=fold(m.code),title=fold(m.title);return q.split(/\s+/).every(word=>(code+" "+title).includes(word))||(!!qc&&compact(code).includes(qc))});
}
