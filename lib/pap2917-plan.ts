export type Roadmap={
 schema:number;code:string;revision:number;specialty:string;title:string;notes:string;
 stages:{id:string;name:string;role:string;order:string;units:number;notes:string;
 lessons:{id:string;code:string|null;name:string;sessions:number}[]}[];
};
export function validPlan(plan:Roadmap|undefined):plan is Roadmap{
 if(!plan||plan.schema!==1||plan.code!=="J02-C1-R6"||plan.specialty!=="J02-C1"||
 !Array.isArray(plan.stages)||plan.stages.length!==5)return false;
 const label=(x:unknown)=>typeof x==="string"&&!!x.trim();
 if(!label(plan.notes)||!plan.stages.every(s=>s&&label(s.id)&&label(s.name)&&label(s.notes)&&s.order==="Free"&&
 Array.isArray(s.lessons)&&s.lessons.length&&s.lessons.every(l=>l&&label(l.id)&&label(l.name)&&Number.isSafeInteger(l.sessions)&&l.sessions>0)&&
 s.units===s.lessons.reduce((n,l)=>n+l.sessions,0)))return false;
 const lessons=plan.stages.flatMap(s=>s.lessons);
 const codes=lessons.map(l=>l.code).filter(Boolean);
 return new Set(plan.stages.map(s=>s.id)).size===5&&lessons.length===6&&new Set(lessons.map(l=>l.id)).size===6&&
 new Set(codes).size===codes.length&&lessons.reduce((n,l)=>n+l.sessions,0)===12&&
 ["AC-FIX-VER-CHR-M1-02","AC-FIX-VER-CHR-M1-03"].every(c=>plan.stages[0].lessons.some(l=>l.code===c));
}
