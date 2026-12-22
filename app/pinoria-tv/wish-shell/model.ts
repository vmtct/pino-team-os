import type {Presentation,Item} from './media'
export type Scene=Presentation & {
 schemaVersion:2;centerId:string;eventId:string
 outcomes:{itemId:string;itemRevision:number;ordinal:number;rarity:3|4|5;duplicate:boolean;copyId?:string}[]
 film?:{base:string;endings:Partial<Record<3|4|5,string>>}
}
function asset(x:unknown){return typeof x==='string'&&/^https:\/\/assets\.pinohouse\.art\/[a-zA-Z0-9_/-]+\.(mp4|webm|png|webp|jpg|avif)$/i.test(x)}
function id(x:unknown){return typeof x==='string'&&x.length>0&&x.length<=180}
function item(a:Item){return a&&id(a.id)&&id(a.slot)&&id(a.name)&&Number.isSafeInteger(a.revision)&&a.revision>0&&asset(a.src)&&[a.x,a.y,a.scale,a.rotation??0].every(Number.isFinite)}
export function valid(r:Scene,center=r.centerId){
 const copies=new Set<string>()
 return r.schemaVersion===2&&id(r.eventId)&&id(center)&&center===r.centerId&&['Verdantia','Chromia','Aetheria','Terravia'].includes(r.region)
 &&Array.isArray(r.catalog)&&r.catalog.length<=80&&r.catalog.every(item)&&Array.isArray(r.layers)&&r.layers.length<=40&&r.layers.every(item)&&(!r.pina||asset(r.pina))
 &&Array.isArray(r.outcomes)&&r.outcomes.length>0&&r.outcomes.length<=10&&r.outcomes.every((o,i)=>{
 if(!o||o.ordinal!==i+1||!id(o.itemId)||!Number.isSafeInteger(o.itemRevision)||o.itemRevision<1||![3,4,5].includes(o.rarity)||typeof o.duplicate!=='boolean')return false
 if(o.copyId!==undefined){if(!id(o.copyId)||copies.has(o.copyId))return false;copies.add(o.copyId)}
 return true})
}
export function movie(r:Scene){
 const star=Math.max(...r.outcomes.map(x=>x.rarity)) as 3|4|5
 const base=r.film?.base,ending=r.film?.endings?.[star]
 return base&&ending&&asset(base)&&asset(ending)&&[base,ending].every(v=>/\.(mp4|webm)$/i.test(v))?{base,ending}:null
}
export function duration(r:Scene){return (movie(r)?26000:0)+6000+r.outcomes.reduce((t,x)=>t+[1150,1800,3000][x.rarity-3],0)}
