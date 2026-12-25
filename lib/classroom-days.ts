export function classDays(selected:string){
 const base=Date.parse(selected+"T12:00:00Z");
 if(!Number.isFinite(base)||new Date(base).toISOString().slice(0,10)!==selected)return [];
 return [-2,-1,0,1,2].map(offset=>{
  const d=new Date(base+offset*86400000),iso=d.toISOString().slice(0,10);
  return {iso,weekday:["CN","T2","T3","T4","T5","T6","T7"][d.getUTCDay()],label:iso.slice(8)+"/"+iso.slice(5,7)};
 });
}
