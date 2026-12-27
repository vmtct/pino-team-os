// Only spend spare width above the readable minimum. Identity remains pinned by DSA.
export function fitColumns(fields:readonly {key:string;w:number}[],identity:string,available:number){
 const widths=new Map<string,number>();
 if(available<=0)return widths;
 const base=fields.map(f=>f.key===identity?225:f.w);
 const min=base.map((w,i)=>fields[i]?.key===identity?w:Math.min(w,148));
 const total=base.reduce((a,b)=>a+b,0);
 if(total<=available)return widths;
 const spare=total-min.reduce((a,b)=>a+b,0);
 if(spare<=0)return widths;
 const ratio=Math.min(1,(total-available)/spare);
 fields.forEach((f,i)=>{
  if(f.key!==identity)widths.set(f.key,Math.max(min[i]!,Math.floor(f.w-ratio*(f.w-min[i]!))));
 });
 return widths;
}
