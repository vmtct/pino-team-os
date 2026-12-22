"use client";
/* PAP-2904 Sky Garden. Isolated Staging presentation, no live commands. */
import {baseline,bindVisual,parseVisual} from "./visual";
import {useState} from "react";
import data from "./chromia.json";
import "./garden.css";

const plants=data.plants.filter(p=>p.art);
// Verified visually on i3. The two S9 binaries are mislabeled. Preserve original IDs and R2.
function cropIcon(id:string){
 const key=id==="B08"?"B23":id==="B23"?"B08":id;
 return plants.find(v=>v.id===key)?.art?.crop;
}
const phases=["Hạt giống","Cây mầm","Cây non","Đang lớn","Trưởng thành","Tái sinh"];
const experts=[data.art["expert.butterfly-girl"],data.art["expert.star-boy"]];
import {arrivalSnapshot} from "./snapshot";
const makeSlots=()=>arrivalSnapshot(plants).slots;
type Slot=ReturnType<typeof makeSlots>[number];
const pct=(n:number)=>n+"%";
type Bound=typeof baseline;
function Crop({slot,lane,visual,tv,n}:{slot:Slot;lane:number;visual:Bound;tv:boolean;n:number}){
 const {plant,pot,phase}=slot,t=visual.v.harvest,z=visual.v.calibrationLab.sproutFX;
 const art=plants[plant]?.art,o={...visual.pots[pot],src:data.pots[pot].src},u=lane/240;
 const w=lane*o.scale*(tv?t.pot/100:1),h=w*16/9,x=-o.gx*w,y=-o.gy*h;
 const style={width:pct(w),left:pct(x),top:pct(y*9/16),aspectRatio:"9/16"};
 const f=visual.crops[plant]?.[phase],size=f?lane*f.scale*(tv?t.plant/92:1):0;
 const mx=x+o.mx*w+(f?.x||0)*u,my=y+o.my*h+(o.depth+(f?.y||0))*u;
 const motion={"--sg-x":1-z.squash/100,"--sg-y":1+z.stretch/100,animationDuration:z.period+"s",
 animationDelay:-z.period*(z.offset/100+(z.auto?n*.381966:0))+"s",animationTimingFunction:z.ease?"cubic-bezier(.33,0,.67,1)":"ease-in-out"};
 const shadow=visual.v.potShadow;
 if(!slot.open)return null;
 return <><img alt="" src={o.src} style={{...style,filter:shadow.enabled?`drop-shadow(${o.sx*u}cqw ${o.sy*u}cqw ${o.blur*u}cqw ${shadow.color}${Math.round(Math.min(100,Math.max(0,o.alpha))*2.55).toString(16).padStart(2,"0")})`:undefined}}/>
 {art&&f&&art.urls[phase]&&<img alt={plants[plant].name} src={art.urls[phase]} className={phase===1&&z.on?"sg-sprout":""} style={{width:pct(size),left:pct(mx-size*f.ax),top:pct(my*9/16),transform:"translateY("+pct(-100*f.ay)+")",transformOrigin:pct(100*f.ax)+" "+pct(100*f.ay),filter:"brightness("+f.light+"%) saturate("+f.sat+"%)",...motion}}/>}
 <img alt="" src={o.src} style={{...style,clipPath:"inset("+pct(o.rim*100)+" 0 0)"}}/></>
}
function Scene({slots,tv,selected,onPick,visual}:{visual:Bound;slots:Slot[];tv:boolean;selected:number;onPick:(i:number)=>void}){
 const {v,lanes,rows}=visual,t=v.harvest,c=v.characterConfig;
 return <div className={"sg-scene"+(tv?" sg-wide":"")}>
 <div style={{position:"absolute",inset:0,backgroundImage:"url("+data.art[tv?"scene.chromia":"region.chromia.still"]+")",backgroundSize:"cover",backgroundPosition:"center",transform:tv?`translate(${t.bgX/19.2}%,${t.bgY/10.8}%) scale(${t.bgScale/100})`:undefined,filter:tv?`brightness(${t.brightness}%) saturate(${t.saturation}%) contrast(${t.contrast}%) hue-rotate(${t.hue}deg) blur(${t.blur}px)`:undefined}}/>
 {lanes.map((l,i)=>{
 const r=rows[i],left=tv?r.x/19.2:l.x,top=tv?r.ground/10.8:l.y;
 const space=tv?r.spacing/19.2:l.spacing*l.scale;
 const width=tv?r.width/19.2:l.artSize*l.scale;
 const size=tv?r.size/19.2:l.plantSize*l.scale;
 const e=l.expert,b=l.base,baseX=left+c.x*l.scale,cs=v.characterShadow;
 return <div key={i} className="sg-row" style={{top:pct(top),opacity:l.opacity/100,filter:`brightness(${l.brightness}%) saturate(${l.saturation}%) blur(${l.blur}px)`}}>
 <img className="sg-lane" src={data.art["region.chromia.lane"]} alt="" style={{width:pct(width),left:pct(tv?left:left+l.visual.x),top:pct(tv?(r.y-r.ground)/10.8:l.visual.y),opacity:l.visual.opacity/100}}/>
 {!tv&&<><img className="sg-base" src={data.art["region.chromia.base"]} alt="" style={{left:pct(baseX+b.x),top:pct(b.y),width:pct(19*l.scale*b.scale)}}/>
 <img className="sg-expert" alt="" src={experts[i%2]} style={{left:pct(baseX+e.x),top:pct((c.y+e.y)*l.scale),width:pct(c.size*l.scale*e.scale),opacity:e.opacity*c.opacity/10000,transform:`translate(${-100*e.anchorX}%,${-100*e.anchorY}%)`,filter:cs.enabled?`drop-shadow(${cs.x}cqw ${cs.y}cqw ${cs.blur}cqw ${cs.color})`:"none"}}/></>}
 {slots.slice(i*5,i*5+5).map((s,j)=>{
 const n=i*5+j;
 return <button key={n} className="sg-slot" data-slot={n} aria-label={"Tầng "+(i+1)+" ô "+(j+1)} aria-pressed={selected===n} onClick={()=>onPick(n)} style={{left:pct(left+(j-2)*space),aspectRatio:"9/16",width:"100%"}}>
 <Crop visual={visual} tv={tv} n={n} slot={s} lane={size}/><span style={{width:pct(space*.93),height:pct(space*.93*9/16)}}>{selected<0?"":s.locked?"◆":!s.open?"+":""}</span>
 </button>})}</div>})}
 </div>
}
export function Garden({surface}:{surface:"ho"|"bo"|"tos"}){
 const [slots,setSlots]=useState(makeSlots),[idx,pick]=useState(0),[mode,setMode]=useState("desk");
 const [query,search]=useState(""),[id,choose]=useState("B01"),[candidate,select]=useState(1);
 const [bag,store]=useState<number[]>(()=>arrivalSnapshot(plants).inventory),[pending,confirm]=useState(false),[notice,tell]=useState("");
 const [swap,move]=useState<number|null>(null),[weather,rain]=useState(false),[glow,shine]=useState(false);
 const [gift,welcome]=useState(true);
 const day=7;
 const ho=surface==="ho",bo=surface==="bo",tv=mode==="tv",monitor=mode==="monitor",wide=tv||monitor;
 const s=slots[idx],p=plants[s.plant],def=data.plants.find(x=>x.id===id)!;
 const patch=(changes:Partial<Slot>)=>setSlots(slots.map((v,i)=>i===idx?{...v,...changes}:v));
 function focus(i:number){
  if(swap!==null){
   const from=slots[swap],to=slots[i];
   if(!to.open||to.locked||from.locked){tell("Chọn ô đã mở và không khóa");return}
   setSlots(slots.map((v,n)=>n===i?from:n===swap?to:v));move(null);
  }
  pick(i);confirm(false);tell("")
 }
 function due(v:Slot){
  const item=plants[v.plant],age=day-v.start;
  return item?.cycle&&age>=item.days?Math.min(item.cap,1+Math.floor((age-item.days)/item.cycle)):0;
 }
 function replace(){
  const credit=p?.cycle?Math.max(0,due(s)-s.paid)*p.units:0;
  if(credit)store(bag.map((n,i)=>i===s.plant?n+credit:n));
  patch({plant:candidate,phase:0,paid:0,start:day});confirm(false);tell("Đã trồng cây"+(credit?" · Thu thêm "+credit+" sản phẩm":""))
 }
 function harvest(){
  if(!p||p.cycle||s.locked||!s.open||day-s.start<p.days)return;
  store(bag.map((n,i)=>i===s.plant?n+p.units:n));
  patch({plant:-1,phase:0,paid:0});confirm(false);
  tell("Đã chuyển "+p.units+" sản phẩm vào kho");
 }
 const [visual,show]=useState(baseline);
 const [feedback,report]=useState("");
 const h=visual.v.harvest;
 const unit=(x:number)=>x/19.2+"cqw";
 const panel=(x:number)=>({
  left:pct((x-h.panelW/2)/19.2),top:pct((h.panelY-h.panelH/2)/10.8),
  width:pct(h.panelW/19.2),height:pct(h.panelH/10.8),borderRadius:unit(h.radius),
  background:h.panelColor+Math.round(h.opacity*2.55).toString(16).padStart(2,"0"),
  borderWidth:unit(h.border),borderColor:"#f8dda4bd",fontSize:unit(h.labelSize)
 });
 const scene=<div className={"sg-sky"+(weather?" rain":"")+(glow?" glow":"")}><Scene visual={visual} slots={slots} tv={tv} selected={wide?-1:idx} onPick={wide?()=>{}:focus}/></div>;
 const view=(value:string,label:string)=><button aria-pressed={mode===value} onClick={()=>{if(tv&&value!=="tv")welcome(false);setMode(value);confirm(false);move(null)}}>{label}</button>;
 const phaseControls=<div className="sg-buttons">{phases.map((name,i)=><button key={name} disabled={!p||!s.open||s.locked||i===5&&!p.cycle} aria-pressed={s.phase===i} onClick={()=>patch({phase:i})}>{name}</button>)}</div>;
 return <section className={"sg "+(wide?"sg-full":"")} aria-label="Sky Garden" onKeyDown={e=>{if(e.key==="Escape")setMode("desk")}}>
 <header><div><small>PINORIA　 /　 CHROMIA　 ·　 DỮ LIỆU THỬ · KHÔNG LƯU</small><h2>{ho?"Thư viện cây":bo?"Vườn Mây":"Chăm vườn"}</h2></div>
 <nav>{view("desk",ho?"Danh mục":"Quản lý")}{view("monitor","Monitor")}{view("tv","Harvest TV")}</nav></header>
 {wide?<div className={tv?"sg-tv":"sg-monitor"}>{scene}
 {tv&&<><h1 style={{left:pct(visual.v.harvest.titleX/19.2),top:pct(visual.v.harvest.titleY/10.8),width:pct(visual.v.harvest.titleWidth/19.2),transform:"translateX(-50%)",fontSize:visual.v.harvest.titleSize/19.2+"cqw",fontFamily:visual.v.harvest.font,color:visual.v.harvest.titleColor}}>{visual.v.harvest.title||"Vườn Mây"}</h1><div className="sg-welcome">✦　Chào mừng đến Chromia　✦</div>{bag.map((n,i)=>n>0&&<img className="sg-flight" key={i} alt="" src={cropIcon(plants[i].id)} style={{animationDelay:((gift?2.3:0)+h.start+i*h.stagger/1000)+"s",animationDuration:h.flight+"ms",width:unit(h.icon),top:pct(29+i*6)}}/>)}<aside style={panel(h.leftX)}><strong>Đội hình</strong>
 {visual.lanes.map((l,i)=>{
  const n=i as 0|1|2|3;
  return <div key={i} style={{maxHeight:unit(h.rowGap)}}>
   <img src={experts[i%2]} alt="" style={{transform:`translate(${unit(h.expertX)},${unit(h.expertY)}) scale(${h.expertScale/100})`,filter:`drop-shadow(0 0 ${unit(h.aura*(l.auraCalibration?.scale??1)*.15)} #ffe69e)`}}/>
   <span>{h[`name${n}`]}<small>★ {h[`rank${n}`]} · Tầng {i+1}</small></span>
  </div>
 })}</aside>
 <aside className="sg-bag" style={panel(h.rightX)}><strong>Nhà kho</strong>
 <section className="sg-cells" style={{gridTemplateColumns:`repeat(${h.columns},minmax(0,1fr))`,gridAutoRows:unit(h.cell)}}>
 {Array.from({length:Math.max(plants.length,h.rows*h.columns)},(_,i)=>{
  const a=plants[i];
  return <div key={i}>{a&&<><img src={cropIcon(a.id)} alt={a.name}/><b>×{bag[i]}</b></>}</div>
 })}
 </section></aside>
 <div className="sg-gift" role="status">{notice||"Đã nhận sản phẩm khi check-in"}</div>{gift&&<div className="sg-welcome-gift">Quà chào mừng<img alt="" src={plants[0].art!.urls[0]}/>Hạt giống × 1</div>}</>}
 </div>:ho?<div className="sg-grid"><div>
 <details><summary>Cấu hình Chromia</summary>
 <label>Xem trước JSON Studio<input type="file" accept=".json,application/json" onChange={async e=>{
 const file=e.currentTarget.files?.[0];e.currentTarget.value="";
 if(!file)return;
 try{
 if(file.size>102400)throw Error("Tệp vượt 100 KB");
 const draft=bindVisual(parseVisual(await file.text()));
 show(draft);report("Đang xem bản nháp trên máy này. Mở Monitor hoặc Harvest TV để kiểm tra.")
 }catch(error){report(error instanceof SyntaxError?"JSON sai định dạng":error instanceof Error?error.message:"Không đọc được tệp")}
 }}/></label>
 <button onClick={()=>{show(baseline);report("Đã trở về bản gốc")}}>Trở về bản gốc</button>
 <p role="status">{feedback}</p></details>
 <label>Tìm trong 46 cây<input type="search" value={query} placeholder="Tên cây hoặc mã" onChange={e=>search(e.target.value)}/></label>
 <div className="sg-list">{data.plants.filter(v=>(v.id+" "+v.name).toLowerCase().includes(query.trim().toLowerCase())).map(v=><button key={v.id} aria-pressed={v.id===id} onClick={()=>{choose(v.id);pick(Math.max(0,plants.findIndex(a=>a.id===v.id)));setSlots(makeSlots())}}><small>{v.id}</small><b>{v.name}</b><span>{v.rarity}</span></button>)}</div></div>
 <article><small>{def.group} · {def.rarity}</small><h2>{def.name}</h2><p>{def.days} ngày trưởng thành · {def.units} sản phẩm/lượt</p>
 <p>{def.cycle?"Mỗi "+def.cycle+" ngày · tối đa "+def.cap+" lượt":"Thu thủ công một lần"} · {def.end}</p>
 <p>{def.price} PLS dự kiến / đơn vị</p>
 {def.art?<><div className="sg-preview"><img src={def.art.urls[s.phase]} alt={def.name} style={{transform:s.phase===3?"scale(.9)":"none"}}/></div>{s.phase===2&&<small>Cây non · căn chỉnh tạm</small>}{phaseControls}</>:<p>Chờ ảnh trưởng thành và sản phẩm</p>}
 </article></div>:<div className="sg-grid">
 <div className="sg-portrait">{scene}</div><article>
 <small>CHROMIA　 /　 TẦNG {Math.floor(idx/5)+1}　 /　 Ô {idx%5+1}</small>
 <h2>{s.open?p?.name||"Ô trống":"Chưa mở ô"}</h2>
 <div className="sg-picker">{slots.map((v,i)=><button key={i} aria-pressed={i===idx} onClick={()=>focus(i)}>{v.locked?"◆":v.open?i+1:"+"}</button>)}</div>
 {bo&&<div className="sg-buttons"><button disabled={s.locked||!s.open} aria-pressed={swap!==null} onClick={()=>{move(swap===null?idx:null);confirm(false)}}>{swap===null?"Đổi vị trí":"Hủy đổi"}</button><button aria-pressed={weather} onClick={()=>rain(!weather)}>Mưa</button><button aria-pressed={glow} onClick={()=>shine(!glow)}>Ánh sao</button></div>}
 {swap!==null?<p>Chọn ô đích để hoán đổi.</p>:s.open?<><p>{p&&s.paid===p.cap?p.end:!p?"Có thể trồng cây":s.phase===2?"Cây non · căn chỉnh tạm":phases[s.phase]}</p>
 <div className="sg-buttons">{bo&&<button onClick={()=>patch({locked:!s.locked})}>{s.locked?"Mở khóa":"Khóa ô"}</button>}
 <button disabled={s.locked} onClick={()=>patch({pot:(s.pot+1)%5})}>Đổi chậu</button>
 <select aria-label="Chọn giống" disabled={s.locked} value={candidate} onChange={e=>{select(+e.target.value);confirm(false)}}>{plants.map((a,i)=><option key={a.id} value={i}>{a.name}</option>)}</select>
 <button disabled={s.locked||candidate===s.plant} onClick={()=>confirm(true)}>{p?"Thay cây":"Trồng"}</button></div>
 {pending&&<div role="alert"><p>{p?"Cây hiện tại sẽ mất khi thay. ":""}Trồng {plants[candidate].name}?</p><button disabled={s.locked} onClick={replace}>Xác nhận</button> <button onClick={()=>confirm(false)}>Hủy</button></div>}</>:bo&&<button onClick={()=>patch({open:true,plant:-1})}>Mở ô</button>}
 <hr/>
 <div className="sg-buttons"><button disabled={!p||!!p.cycle||day-s.start<p.days||s.locked||!s.open} onClick={harvest}>Thu thủ công</button></div>
 <p role="status">{notice}</p><b>Nhà kho · {bag.reduce((a,b)=>a+b,0)} sản phẩm</b></article></div>}
 </section>
}
