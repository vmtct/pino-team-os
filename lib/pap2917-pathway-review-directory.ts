/** PAP-2917 M1B synthetic directory only. Never substitute for Core identity. */
import {reviewCases,type ReviewCase} from "./pap2917-pathway-review-fixture";
export type DirectoryProfile={id:string;name:string;age:number|null;gender:"Nam"|"Nữ"|null;kind:"Học viên"|"Lead"|"MyTime";caseIndex?:ReviewCase};
export const directory:DirectoryProfile[]=[
 ...reviewCases.map((name,i)=>({id:"case-"+i,name,age:[12,10,13,null][i],gender:(["Nam","Nữ","Nam",null] as const)[i],kind:"Học viên" as const,caseIndex:i as ReviewCase})),
 {id:"global-1",name:"Bảo An",age:11,gender:"Nam",kind:"Học viên"},
 {id:"global-2",name:"Khánh Linh",age:9,gender:"Nữ",kind:"Lead"},
 {id:"global-3",name:"Ngọc Vy",age:null,gender:"Nữ",kind:"MyTime"},
 {id:"ph-1",name:"Minh Anh",age:13,gender:"Nữ",kind:"Học viên"},
 {id:"global-5",name:"An Nhiên",age:null,gender:null,kind:"Lead"},
 {id:"global-6",name:"Gia Bảo",age:8,gender:"Nam",kind:"MyTime"},
 {id:"global-7",name:"Tuấn Kiệt",age:15,gender:"Nam",kind:"Học viên"}
];
export const normalized=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").trim();
export function searchReviewDirectory(query:string){const q=normalized(query);return q?directory.filter(p=>q.split(/\s+/).every(w=>normalized(p.name).includes(w))):[];}
export function addReviewMember(members:string[],id:string){return !directory.some(p=>p.id===id)||members.includes(id)?members:[...members,id];}
