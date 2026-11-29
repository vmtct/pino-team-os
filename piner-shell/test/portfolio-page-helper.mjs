import {projectPortfolioPage} from "../src/portfolio-read-model.mjs";
export const id=n=>"018f0000-0000-7000-8000-"+String(n).padStart(12,"0");
export const mediaLink=m=>"/api/piner/portfolio/media/"+(m.space==="house"?"AFTERSCHOOL/"+m.studentId:"MYTIME")+"/"+m.postId+"/"+m.editorialVersion+"/"+m.attachmentId;
export function page(space,profileKey,n=30,more=false,photos=1){
 const item={postId:id(n),editorialVersion:2,occurredAt:"2026-11-26T12:00:00.000Z",caption:profileKey===id(1)?"first learner":"second learner",media:Array.from({length:photos},(_,i)=>({attachmentId:id(n+100+i),position:i+1}))};
 const nextCursor=more?{postId:item.postId,occurredAt:item.occurredAt,editorialVersion:2}:null;
 return projectPortfolioPage(space,{items:[item],nextCursor},mediaLink,{space,studentId:profileKey,memberChrome:{runtime:true,selectedId:profileKey,students:[{id:profileKey}]}});
}
export const statePage=(space,profileKey,state)=>({model:{space,profileKey,state,posts:[]},nextCursor:null});
