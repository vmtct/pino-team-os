/** M1A fixture presentation/draft only. No access policy or runtime transport. */
export type Surface="HO"|"BO"|"TOS";
export type Center={id:string;label:string;active:boolean};
export type Draft={boCenters:string[];tosEntry:boolean;tosCenters:string[]};
export type Fixture={mode:"M1A_SYNTHETIC";subjectId:string;actorId:string;revision:number;actorProtectedFounder:boolean;targetProtectedFounder:boolean;activeAccount:boolean;activeStaff:boolean;label:string;legacyRoles:readonly string[];centers:readonly Center[];current:Draft};
export type Projection={mode:"M1A_SYNTHETIC_CORE_PROJECTION";subjectId:string;revision:number;expiresAt:string;ho:boolean;bo:boolean;boCenters:readonly string[];tos:boolean;selfService:boolean;duty:readonly {centerId:string;label:string}[]};
export type Proposal={mode:"LOCAL_PROPOSAL_ONLY";subjectId:string;baseRevision:number;before:Draft;proposed:Draft;legacyRetained:true;runtimeAuthority:false};
const synthetic=(v:string)=>/^M1-[A-Z0-9-]+$/.test(v);
const unique=(xs:readonly string[])=>new Set(xs).size===xs.length;
const canon=(xs:readonly string[])=>[...xs].sort();
export function canDraft(f:Fixture){
 return f.mode==="M1A_SYNTHETIC"&&synthetic(f.actorId)&&synthetic(f.subjectId)&&
  f.actorProtectedFounder&&!f.targetProtectedFounder&&f.actorId!==f.subjectId&&f.activeAccount&&
  Number.isSafeInteger(f.revision)&&f.revision>0;
}
export function propose(f:Fixture,d:Draft):Proposal|null{
 const active=new Set(f.centers.filter(c=>c.active&&synthetic(c.id)).map(c=>c.id));
 if(!canDraft(f)||!unique(d.boCenters)||!unique(d.tosCenters)||!unique(f.centers.map(c=>c.id))||
    [...d.boCenters,...d.tosCenters].some(c=>!active.has(c))||
    (d.tosEntry&&!f.activeStaff)||(!d.tosEntry&&d.tosCenters.length>0))return null;
 return {mode:"LOCAL_PROPOSAL_ONLY",subjectId:f.subjectId,baseRevision:f.revision,before:structuredClone(f.current),
  proposed:{boCenters:canon(d.boCenters),tosEntry:d.tosEntry,tosCenters:canon(d.tosCenters)},legacyRetained:true,runtimeAuthority:false};
}
export function proposalReadback(f:Fixture,p:Proposal,read:Proposal|null){
 if(!read||!canDraft(f)||f.subjectId!==p.subjectId||f.revision!==p.baseRevision)return false;
 const current=propose(f,p.proposed);
 return current!==null&&JSON.stringify(current)===JSON.stringify(p)&&JSON.stringify(read)===JSON.stringify(p);
}
const hidden={known:false,ho:false,boCenters:[] as string[],tos:false,selfService:false,duty:[] as Projection["duty"],runtimeAuthority:false as const};
export function presentProjection(f:Fixture,p:Projection|null,at:string){
 if(f.mode!=="M1A_SYNTHETIC"||!synthetic(f.subjectId)||!f.activeAccount||!p||
   p.mode!=="M1A_SYNTHETIC_CORE_PROJECTION"||p.subjectId!==f.subjectId||p.revision!==f.revision||
   !Number.isFinite(Date.parse(at))||!Number.isFinite(Date.parse(p.expiresAt))||Date.parse(p.expiresAt)<=Date.parse(at)||
   !unique(p.boCenters)||p.boCenters.some(id=>!f.centers.some(c=>c.id===id&&c.active))||
   p.duty.some(d=>!f.centers.some(c=>c.id===d.centerId&&c.active)))return {...hidden};
 // Render only supplied projection facts. No draft or legacy-role inference.
 // This cannot grant or reject a request: Core remains authoritative.
 return {known:true,ho:p.ho&&f.targetProtectedFounder,boCenters:p.bo?canon(p.boCenters):[],
   tos:p.tos,selfService:p.tos&&p.selfService,duty:p.tos?p.duty:[],runtimeAuthority:false as const};
}
export const sample:Fixture={mode:"M1A_SYNTHETIC",subjectId:"M1-MANAGER",actorId:"M1-FOUNDER",revision:1,
 actorProtectedFounder:true,targetProtectedFounder:false,activeAccount:true,activeStaff:true,label:"Nhân sự mẫu",
 legacyRoles:["Manager · Cơ sở A (V1)"],centers:[{id:"M1-A",label:"Cơ sở A",active:true},{id:"M1-B",label:"Cơ sở B",active:true},{id:"M1-C",label:"Cơ sở C (ngừng hoạt động)",active:false}],
 current:{boCenters:["M1-A"],tosEntry:true,tosCenters:["M1-A"]}};
export const sampleProjection:Projection={mode:"M1A_SYNTHETIC_CORE_PROJECTION",subjectId:sample.subjectId,revision:1,expiresAt:"2030-01-01T00:00:00.000Z",ho:false,bo:true,boCenters:["M1-A"],tos:true,selfService:true,duty:[]};
