// PAP-2904: isolated first-week arrival receipt. No persisted learner or World IDs.
type Plant = {days:number; cycle:number; cap:number; units:number};
export function arrivalSnapshot(plants:readonly Plant[]){
 const inventory=plants.map(()=>0);
 const slots=Array.from({length:20},(_,i)=>{
  const plant=i%plants.length, item=plants[plant], open=i!==19;
  const paid=open&&item.cycle&&item.days<=7?Math.min(item.cap,1+Math.floor((7-item.days)/item.cycle)):0;
  inventory[plant]+=paid*item.units;
  return {plant:open?plant:-1,pot:i%5,phase:paid?5:4,locked:false,open,paid,start:0};
 });
 return {slots,inventory};
}
