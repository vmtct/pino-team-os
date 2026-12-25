/** PAP-2524 M2 source-only DTO adapter for the approved M1 native Reader.
 * Not mounted; UI media policy must explicitly adopt the authenticated route at M2 integration. */
import {contextualLessonMediaEndpoint,missionLessonEndpoint} from "./tos-mission-lesson-bridge-candidate";
import type {TosMissionAssignmentScope,TosMissionAssignmentRecord} from "./tos-mission-assignment-api";
type Run={text:string;bold?:boolean;italic?:boolean;underline?:boolean;strike?:boolean;code?:boolean};
type TextBlock={kind:"paragraph"|"heading"|"quote"|"callout"|"unsupported";content:string;runs?:readonly Run[]};
type Block=TextBlock|{kind:"bullet"|"number";items:readonly string[]}|{kind:"toggle";content:string;children:readonly Block[]}|{kind:"checklist";items:readonly {text:string;checked:boolean}[]}|{kind:"divider"}|{kind:"columns";columns:readonly (readonly Block[])[];weights?:readonly number[]}|{kind:"table";headers:readonly string[];rows:readonly (readonly string[])[]}|{kind:"image";src:string;alt:string;caption?:string};
type Tab="objective"|"guide"|"visual"|"acceptance";
export type LessonReaderCandidateDoc={title:string;sections:Partial<Record<Tab,readonly Block[]>>};
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:null;
const string=(x:unknown,max=4000)=>typeof x==="string"?x.slice(0,max):"";
const rich=(x:unknown):Run[]=>Array.isArray(x)?x.slice(0,100).flatMap(v=>{const r=obj(v);if(!r||typeof r.text!=="string")return [];return [{text:string(r.text),...(r.bold===true?{bold:true}:{}),...(r.italic===true?{italic:true}:{}),...(r.underline===true?{underline:true}:{}),...(r.strike===true?{strike:true}:{}),...(r.code===true?{code:true}:{})}]}):[];
const plain=(x:unknown)=>rich(x).map(x=>x.text).join("");
const unsupported=(content:string):TextBlock=>({kind:"unsupported",content});
const tabs:Record<string,Tab>={"mục tiêu":"objective","hướng dẫn":"guide","minh họa":"visual","nghiệm thu":"acceptance"};
function section(x:unknown):Tab|undefined{const b=obj(x);if(b?.type!=="heading")return;return tabs[plain(b.text).normalize("NFC").trim().toLocaleLowerCase("vi")];}
/** Only an actual selected Assignment may obtain contextual media paths. */
export function toLessonReaderCandidate(value:unknown,scope:TosMissionAssignmentScope,assignment:Pick<TosMissionAssignmentRecord,"id"|"missionId"|"centerId"|"studentId"|"contextKey"|"status">):LessonReaderCandidateDoc|null{
 if(!missionLessonEndpoint(scope,assignment))return null;
 const d=obj(value),title=string(d?.title,200).trim();
 if(!d||!title||!Array.isArray(d.blocks)||d.blocks.length>500)return null;
 let count=0;
 function convert(input:unknown,depth:number):Block[]{
  if(++count>500||depth>8)throw Error("LESSON_DTO_COMPLEXITY");
  const b=obj(input);if(!b)return [unsupported("Định dạng không hợp lệ")];
  const t=b.type,r=rich(b.text),content=r.map(x=>x.text).join("");
  const kids=()=>Array.isArray(b.children)?b.children.flatMap(x=>convert(x,depth+1)):[];
  switch(t){
   case "paragraph":case "heading":case "quote":case "callout":return [{kind:t,content,runs:r},...kids()];
   case "bullet":case "numbered":return [{kind:t==="bullet"?"bullet":"number",items:[content]},...kids()];
   case "todo":return [{kind:"checklist",items:[{text:content,checked:b.checked===true}]},...kids()];
   case "toggle":return [{kind:"toggle",content,children:kids()}];
   case "divider":return [{kind:"divider"}];
   case "columns":{if(!Array.isArray(b.columns)||b.columns.length>16)return [unsupported("Cột nội dung")];const columns=b.columns.map(c=>{const x=obj(c);return Array.isArray(x?.children)?x.children.flatMap(y=>convert(y,depth+1)):[]});const weights=b.columns.map(c=>obj(c)?.widthRatio);return [{kind:"columns",columns,...(weights.length>0&&weights.every((w):w is number=>typeof w==="number"&&Number.isFinite(w)&&w>0&&w<=1)?{weights}: {})}]}
   case "table":{if(!Array.isArray(b.rows)||b.rows.length>500)throw Error("LESSON_DTO_COMPLEXITY");const rows=b.rows.map(row=>{if(!Array.isArray(row)||row.length>30)throw Error("LESSON_DTO_TABLE");return row.map(plain)});return [{kind:"table",headers:b.columnHeader===true?rows[0]??[]:[],rows:b.columnHeader===true?rows.slice(1):rows}]}
   case "image":{const path=typeof b.mediaPath==="string"?contextualLessonMediaEndpoint(scope,assignment,b.mediaPath):undefined;const caption=string(b.caption);return path?[{kind:"image",src:path,alt:caption||"Minh họa giáo án",...(caption?{caption}:{})}]:[unsupported("Ảnh chưa khả dụng")]}
   case "file":return [unsupported("Tệp đính kèm chưa hỗ trợ hiển thị")];
   case "embed":return [unsupported("Nội dung nhúng chưa hỗ trợ")];
   case "page":return [unsupported("Trang con chưa được cấp quyền đọc")];
   case "toc":return [unsupported("Mục lục nguồn chưa hỗ trợ")];
   default:return [unsupported("Kiểu nội dung chưa hỗ trợ")];
  }
 }
 try{
  const sections:Record<Tab,Block[]>={objective:[],guide:[],visual:[],acceptance:[]};let current:Tab="guide";
  for(const b of d.blocks){const target=section(b);if(target){current=target;}sections[current].push(...convert(b,0))}
  return {title,sections};
 }catch{return null}
}
