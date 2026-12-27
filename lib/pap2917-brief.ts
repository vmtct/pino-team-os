import type {LessonDocument,LessonBlock} from "../app/components/tos-vnext/LessonReader";
export function brief(doc:LessonDocument){
 const items=new Set<string>();
 let goal="";
 function visit(blocks:readonly LessonBlock[],objective:boolean){
  for(const b of blocks){
   if(b.kind==="toggle")visit(b.children,objective);
   if(b.kind==="columns")for(const col of b.columns)visit(col,objective);
   if(b.kind==="checklist")for(const x of b.items)if(x.text.trim())items.add(x.text.trim());
   if(!goal&&objective){
    if(b.kind==="paragraph"||b.kind==="callout")goal=b.content.trim();
    if(b.kind==="bullet"||b.kind==="number")goal=b.items.join(" · ");
   }
  }
 }
 for(const [section,blocks] of Object.entries(doc.sections))visit(blocks??[],section==="objective");
 return {goal,items:[...items]};
}
