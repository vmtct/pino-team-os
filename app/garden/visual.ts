import reference from "./studio-v2.json";
export type Visual = typeof reference;
const banned = new Set(["__proto__","prototype","constructor","blob","data","student","plantId","potId","expertFX","level","nameOfStudent"]);
const immutable = /\.(schema|renderer|region|width|height|slotsPerLane|art|media|bg|lane|badge|version|surface)$|^config\.media\./;
function check(value:unknown, model:unknown,path:string):void {
 const bad=():never=>{throw Error("Cấu hình không hợp lệ tại "+path)};
 if(value===null||model===null){if(value!==model)bad();return}
 if(typeof value!==typeof model)bad();
 if(immutable.test(path)&&typeof model!=="object"&&value!==model)bad();
 if(Array.isArray(model)){
  if(!Array.isArray(value)||value.length!==model.length)return bad();
  value.forEach((x,i)=>check(x,model[i],path+"["+i+"]"));return
 }
 if(typeof model==="object"){
  if(!value||typeof value!=="object"||Array.isArray(value))return bad();
  const fields=Object.keys(model);
  if(fields.length!==Object.keys(value).length)bad();
  for(const k of fields){
   if(banned.has(k)||!Object.prototype.hasOwnProperty.call(value,k))bad();
   check(Reflect.get(value,k),Reflect.get(model,k),path+"."+k)
  }
 }else if(typeof value==="number"){
  if(!Number.isFinite(value)||Math.abs(value)>100000)bad();
  if(/\.(columns|rows)$/.test(path)&&(!Number.isInteger(value)||value<1||value>12))bad();
  if(/\.(scale|period|spacing|plantSize|artSize|panelW|panelH|laneWidth)$/.test(path)&&value<=0)bad();
  if(/\.opacity$/.test(path)&&(value<0||value>100))bad()
 }else if(typeof value==="string"){
  if(value.length>512||/data:|blob:|https?:|url\s*\(|[<>;]/i.test(value))bad();
  if(typeof model==="string"&&model.startsWith("#")&&!/^#[a-f0-9]{6}$/i.test(value))bad()
 }
}
// Only the reviewed Chromia asset set is admitted in this revision.
export function parseVisual(raw:string):Visual {
 if(new TextEncoder().encode(raw).length>102400)throw Error("Tệp vượt 100 KB");
 const config:unknown=JSON.parse(raw);
 if(JSON.stringify(config).length>65536)throw Error("Cấu hình vượt giới hạn Core");
 check(config,reference,"config");
 return config as Visual
}
export const plantKeys = ["plant.6f3c847148058168", "plant.75a998083bce9a00", "plant.2515bbe16edbc69f", "plant.4fbdd4a878f87c92", "plant.0184390842d2e379", "plant.60ffa4af8e620c67", "plant.27065e8a430d74b6", "plant.5239db7d3d61e1c1"] as const;
export const potKeys = ["pot.8c4df8cf8a2e9f2e", "pot.40e9dd37205fa1dd", "pot.480b173f2ff622c6", "pot.c13bd39e39693cd3", "pot.40593174abb3301f"] as const;
export function bindVisual(v:Visual){
 const lab=v.calibrationLab,t=v.harvest;
 const lanes=[...v.lanes].sort((a,b)=>a.y-b.y);
 const pots=potKeys.map(k=>lab.pots[k]);
 const crops=plantKeys.map(k=>{
  const p=lab.plants[k].phases;
  const grow=p.growing.mode==="inherit"?{...p.mature,scale:p.mature.scale*.9}:p.growing;
  return [p.seed,p.seedling,p.seedling,grow,p.mature,p.regrowing.mode==="inherit"?p.mature:p.regrowing];
 });
 const rows=lanes.map((l,i)=>{
  const n=i as 0|1|2|3;
  const scale=t[`scale${n}`]/100;
  const y=t.firstY+i*t.gap+t[`dy${n}`]-17;
  return {x:t.gardenX+t[`dx${n}`],y,ground:y+(lab.surface-.5)*t.laneWidth*scale*.25,
    width:t.laneWidth*scale,spacing:t.spacing*scale,size:240*scale};
 });
 return {v,lanes,pots,crops,rows}
}
export const baseline=bindVisual(reference);

// Portrait sprites have transparent padding. Align the visible feet with the
// upper face of the pedestal, retaining edits relative to each S8.1 lane.
export function portraitPlacement(v:Visual,lane:Visual["lanes"][number],feet:number){
 const c=v.characterConfig,b=lane.base,e=lane.expert;
 const original=reference.lanes[v.lanes.indexOf(lane)];
 const x=lane.x+(c.x+b.x)*lane.scale;
 const y=(b.y+c.y-reference.characterConfig.y)*lane.scale;
 const pedestalWidth=19*lane.scale*b.scale;
 const surface=y+(.45-.5)*pedestalWidth;
 return {
  base:{x,y,width:pedestalWidth},
  expert:{x:x+(e.x-original.expert.x)*lane.scale,
   y:surface+(e.y-original.expert.y)*lane.scale,
   anchorY:feet+(e.anchorY-original.expert.anchorY)}
 };
}
