// PAP-2904 Sky Garden. Canvas drawing routines from frozen Studio S8.1 C17C2BE0.
// Only authored media keys; no Studio storage, editor, session or network API.
export const referenceRows=[{"hero":null,"ids":[["plant.2515bbe16edbc69f","pot.8c4df8cf8a2e9f2e"],["plant.6f3c847148058168","pot.40e9dd37205fa1dd"],["plant.4fbdd4a878f87c92","pot.480b173f2ff622c6"],["plant.60ffa4af8e620c67","pot.c13bd39e39693cd3"],["plant.0184390842d2e379","pot.40593174abb3301f"]]},{"hero":"expert.d59d7c8e6e1038b4","ids":[["plant.5239db7d3d61e1c1","pot.8c4df8cf8a2e9f2e"],["plant.75a998083bce9a00","pot.40e9dd37205fa1dd"],["plant.2515bbe16edbc69f","pot.480b173f2ff622c6"],["plant.6f3c847148058168","pot.c13bd39e39693cd3"],["plant.4fbdd4a878f87c92","pot.40593174abb3301f"]]},{"hero":null,"ids":[["plant.60ffa4af8e620c67","pot.8c4df8cf8a2e9f2e"],["plant.0184390842d2e379","pot.40e9dd37205fa1dd"],["plant.27065e8a430d74b6","pot.480b173f2ff622c6"],["plant.5239db7d3d61e1c1","pot.c13bd39e39693cd3"],["plant.75a998083bce9a00","pot.40593174abb3301f"]]},{"hero":"expert.e9ae13fab2600c8c","ids":[["plant.6f3c847148058168","pot.8c4df8cf8a2e9f2e"],["plant.4fbdd4a878f87c92","pot.40e9dd37205fa1dd"],["plant.60ffa4af8e620c67","pot.480b173f2ff622c6"],["plant.0184390842d2e379","pot.c13bd39e39693cd3"],["plant.27065e8a430d74b6","pot.40593174abb3301f"]]}];
export const paths={"region.chromia.lane":"garden/regions/chromia/lane-v1.png","region.chromia.base":"garden/regions/chromia/base-v1.png","plant.6f3c847148058168":"garden/plants/B01-apple/mature-v1.gif","plant.4fbdd4a878f87c92":"garden/plants/B07-cabbage/mature-v1.gif","plant.60ffa4af8e620c67":"garden/plants/B09-carrot/mature-v1.gif","plant.0184390842d2e379":"garden/plants/B08-corn/mature-v1.gif","plant.27065e8a430d74b6":"garden/plants/B18-jasmine/mature-v1.gif","plant.5239db7d3d61e1c1":"garden/plants/B23-banana/mature-v1.gif","plant.75a998083bce9a00":"garden/plants/B02-orange/mature-v1.gif","plant.2515bbe16edbc69f":"garden/plants/B03-strawberry/mature-v1.gif","pot.8c4df8cf8a2e9f2e":"garden/pots/shell-v1.png","pot.40e9dd37205fa1dd":"garden/pots/mushroom-v1.png","pot.480b173f2ff622c6":"garden/pots/bunny-v1.png","pot.c13bd39e39693cd3":"garden/pots/rainbow-v1.png","pot.40593174abb3301f":"garden/pots/gem-v1.png","expert.e9ae13fab2600c8c":"garden/experts/star-boy-v1.gif","expert.d59d7c8e6e1038b4":"garden/experts/butterfly-girl-v1.gif","crop.B01":"garden/plants/B01-apple/crop-v1.webp","crop.B07":"garden/plants/B07-cabbage/crop-v1.webp","crop.B09":"garden/plants/B09-carrot/crop-v1.webp","crop.B08":"garden/plants/B08-corn/crop-v1.webp","crop.B18":"garden/plants/B18-jasmine/crop-v1.webp","crop.B23":"garden/plants/B23-banana/crop-v1.webp","crop.B02":"garden/plants/B02-orange/crop-v1.webp","crop.B03":"garden/plants/B03-strawberry/crop-v1.webp","element.fire":"garden/elements/fire-v1.webp","element.water":"garden/elements/water-v1.webp","element.wind":"garden/elements/wind-v1.webp","element.lightning":"garden/elements/lightning-v1.webp","element.nature":"garden/elements/nature-v1.webp","element.ice":"garden/elements/ice-v1.webp","element.earth":"garden/elements/earth-v1.webp","element.metal":"garden/elements/metal-v1.webp","ui.badge":"garden/regions/chromia/harvest/badge-v1.webp","ui.crown":"garden/regions/chromia/harvest/crown-v1.webp","ui.top":"garden/regions/chromia/harvest/top-v1.webp","ui.bottom":"garden/regions/chromia/harvest/bottom-v1.webp","ui.divider":"garden/regions/chromia/harvest/divider-v1.webp","ui.footer":"garden/regions/chromia/harvest/footer-v1.webp","ui.reward":"garden/regions/chromia/harvest/reward-v1.webp","fx.star":"garden/effects/star-v1.webp","fx.dust":"garden/effects/dust-v1.webp","fx.glow":"garden/effects/glow-v1.webp","fx.trail":"garden/effects/trail-v1.webp","fx.burst":"garden/effects/burst-v1.webp","fx.ring":"garden/effects/ring-v1.webp","fx.shaft":"garden/effects/shaft-v1.webp","fx.sweep":"garden/effects/sweep-v1.webp","scene.chromia":"garden/regions/chromia/harvest/background-v1.webp","region.chromia.still":"garden/regions/chromia/portrait-v1.webp"};
const keys=Object.keys(paths), starts=s=>keys.filter(k=>k.startsWith(s));
const pk=starts('plant.'),crops=starts('crop.'),elements=starts('element.'),experts=starts('expert.');
 const regrow={ [pk[0]]:'garden/plants/shared/regrowing-flower-11fb6d6c.webp',[pk[5]]:'garden/plants/B23-banana/regrowing-a584e23c.webp',[pk[6]]:'garden/plants/shared/regrowing-flower-11fb6d6c.webp',[pk[7]]:'garden/plants/shared/regrowing-flower-11fb6d6c.webp'};
 const early={seed:'garden/plants/shared/seed-ef9f9be8.png',seedling:'garden/plants/shared/sprout-157cc329.png'};
 function layout(data,k,p,phase,x,y,u,pm=1,om=1,giant=false){
 const t=data.plants[k],o=data.pots[p],base=t?.phases[phase],f=base?.mode==='inherit'&&regrow[k]?{...t.phases.mature,mode:'custom',media:regrow[k],scale:t.phases.mature.scale*(phase==='growing'?.9:1)}:base;let ow=(o?.scale||0)*240*u*om,oh=ow*16/9,ox=x-ow*(o?.gx||0),oy=y-oh*(o?.gy||0),mx=o?ox+ow*o.mx:x,my=o?oy+oh*o.my:y;
 const w=(f?.scale||0)*240*u*pm*(giant?t.max:1),h=w*(f?.media===early.seed?733/1072:f?.media===early.seedling?1154/1080:16/9),px=mx+(f?.x||0)*u-w*(f?.ax||0),py=my+((f?.y||0)+(o?.depth||0))*u-h*(f?.ay||0);
 return {o,t,f,ow,oh,ox,oy,mx,my,w,h,px,py,x,y,u,k,p,asset:f?.mode==='custom'?f.media:k,originX:px+w*t?.originX,originY:py+h*t?.originY,fxX:px+w*t?.fxX,fxY:py+h*t?.fxY}}
 function style(f){return 'brightness('+f.light+'%) saturate('+f.sat+'%)'+(f.shadow?' drop-shadow(0 3px '+f.shadow+'px #04153488)':'')}
const CL={layout,style};
export function makeScene(v,slots,bag,previewGarden,weather,gift=false){
 const c=v.harvest;
 const team=[],entries=[];
 const lanes=v.lanes.slice().sort((a,b)=>a.y-b.y);
 for(let r=0;r<4;r++){
 const l=lanes[r],x=c.gardenX+c['dx'+r],y=c.firstY+r*c.gap+c['dy'+r],scale=c['scale'+r]/100,hero=c['hero'+r];
 team.push({x,y,scale,l,art:c.lane,hero:hero==='Trống'?null:hero==='Tự động'?referenceRows[r].hero||(c.fill?experts[(r+1)%2]:null):hero});
 for(let j=0;j<5;j++){
 const slot=slots[r*5+j];
 if(!previewGarden&&!slot?.key)continue;
 const [k,pot]=previewGarden?referenceRows[r].ids[j]:[slot.key,slot.pot];
 const crop=crops[pk.indexOf(k)];
 entries.push({x:x+(j-2)*c.spacing*scale,y,scale,r,j,k,crop,pot,mutation:previewGarden?'':slot.mutation,phase:previewGarden?'mature':slot.phase});
 }}
 // The receipt already contains the new inventory. Animate it without crediting twice.
 const credits=previewGarden?[]:entries.filter(e=>e.phase==='regrowing'&&bag[e.crop]>0)
   .filter((e,i,all)=>all.findIndex(a=>a.crop===e.crop)===i);
 const paid=credits.map(e=>e.crop);
 const order=c.mode==='Harvest Only'?paid:c.mode==='Inventory'?crops.slice():[...paid,...crops.filter(k=>!paid.includes(k))];
 const inventory=order.map((k,i)=>previewGarden?[6,3,4,2,2,1,8,5][i]:paid.includes(k)?0:bag[k]??0);
 const duration=c.flight/1000,step=Math.max(c.stagger/1000,duration/Math.max(1,c.parallel));
 const flights=credits.map((e,i)=>{
  const start=(gift?2.3:0)+c.start+i*step;
  return {e,start,end:start+duration,target:order.indexOf(e.crop),n:bag[e.crop]}
 });
 return {team,entries,order,inventory,weather,flights};
}
export function painter(canvas,v,scene,imgs,anim){
 const g=canvas.getContext('2d'),c=v.harvest,tune=v.calibrationLab,cache=new Map();
 const {team,entries,order,inventory,flights}=scene;
 const state={garden:{name:'Vườn Mây'},director:{weather:scene.weather?2:0}};
 const off=document.createElement('canvas'),oc=off.getContext('2d');
 const ref=k=>k,external=k=>imgs[k],scenario='Vườn',duration=(flights.at(-1)?.end??3)+c.hold+c.fade;
 let motionClock=0,time=0;
 function frameAt(k,clock){
 let a=anim.get(k);if(!a?.frames.length)return imgs[k];
 let t=clock*1000%a.length,idx=a.ends.findIndex(x=>x>t);return a.frames[idx<0?0:idx]
}
 function media(k){return frameAt(c['asset:'+k]||k,motionClock)}
 function renderCal(r,empty=false,filter=''){
 const {o,f,ox,oy,ow,oh,px,py,w,h,u}=r,pm=media(r.p),im=r.asset?.startsWith('garden/')?(external(r.asset)||media(r.k)):media(r.asset);
 g.save();if(o&&pm){g.save();g.shadowColor='rgba(0,6,28,'+o.alpha/100+')';g.shadowOffsetX=o.sx*u;g.shadowOffsetY=o.sy*u;g.shadowBlur=o.blur*u;g.drawImage(pm,ox,oy,ow,oh);g.restore()}
 if(im&&f&&!empty){g.save();let css=CL.style(f);if(filter||f.light!==100||f.sat!==100||f.shadow)g.filter=css+' '+filter;
 if(f.mode==='mask'&&f.mask.length){if(off.width!==324){off.width=324;off.height=576}oc.clearRect(0,0,324,576);oc.drawImage(im,0,0,324,576);oc.globalCompositeOperation='destination-out';for(let [x,y,b] of f.mask){oc.beginPath();oc.arc(x*324,y*576,b*324,0,tau);oc.fill()}oc.globalCompositeOperation='source-over';g.drawImage(off,px,py,w,h)}
 else g.drawImage(im,px,py,w,h);g.restore()}
 if(o?.rim&&pm){g.beginPath();g.rect(ox,oy+o.rim*oh,ow,oh*(1-o.rim));g.clip();g.drawImage(pm,ox,oy,ow,oh)}g.restore()
}
function slotCal(e,phase='mature',big=false){
 let ground=e.y-17+(tune.surface-.5)*c.laneWidth*e.scale*.25;
 return CL.layout(tune,e.k,ref(e.pot),phase,e.x,ground,e.scale,c.plant/92,c.pot/100,big)
}
function origin(f){if(!tune?.plants[f.e.k])return [f.e.x,f.e.y-135];let r=slotCal(f.e,'mature',f.e.mutation.toLowerCase().includes('giant'));return [r.originX+Math.sin(f.start*16)*r.t.spread*r.w,r.originY]}
function showSlot(e,done,ready,rare,m,z){
 let r=slotCal(e,done?'regrowing':ready?'mature':e.phase,m.includes('giant')),empty=done&&['crop.B07','crop.B09','crop.B08','crop.B18'].includes(e.crop);
 if(ready||rare)effect('glow',r.fxX,r.fxY,205,187,.54,rare?'#ed99ff':c.tint);
 let filter=rare?(m.includes('rainbow')?'hue-rotate('+z*85+'deg) ':'')+(m.includes('gold')?'sepia(.6) saturate(2) ':'')+(m.includes('frozen')?'hue-rotate(130deg) ':'')+'drop-shadow(0 0 6px #ffdf7e)':'';
 renderCal(r,empty,filter);
 if((rare||ready)&&!empty){effect('star',r.fxX,r.fxY,55,55,.7+.3*Math.sin(z*3),white,z*.45);if(rare)effect('dust',r.fxX,r.fxY,160,160,.9)}
}
 const gold='#ffdfa0',mint='#80fff0',white='#fff',clamp=(x,m=1)=>Math.min(m,Math.max(0,x)),tau=2*Math.PI;
function text(s,x,y,size,color=white,max=390,font='Segoe UI',stroke=4){g.save();g.fillStyle=color;g.strokeStyle='#082044';g.lineWidth=stroke;g.lineJoin='round';g.font='bold '+size+'px '+font;g.textAlign='center';g.textBaseline='middle';if(stroke)g.strokeText(s,x,y,max);g.fillText(s,x,y,max);g.restore()}
function box(x,y,w,h,r,fill,line='',b=2){g.beginPath();g.roundRect(x-w/2,y-h/2,w,h,r);g.fillStyle=fill;g.fill();if(line){g.strokeStyle=line;g.lineWidth=b;g.stroke()}}
function pic(k,x,y,w,h,alpha=1,angle=0){let a=media(k);if(!a||!a.width||alpha<=0)return;g.save();g.translate(x,y);g.rotate(angle);g.globalAlpha*=clamp(alpha);g.drawImage(a,-w/2,-h/2,w,h);g.restore()}
function ui(k,x,y,w,h,mirror=false){k='ui.'+k;let q=c[k+'Size']/100;g.save();g.translate(x+(mirror?-1:1)*c[k+'X'],y+c[k+'Y']);if(mirror)g.scale(-1,1);pic(c[k],0,0,w*q,h*q,c[k+'Alpha']/100);g.restore()}
function effect(k,x,y,w,h,a=1,tint=c.tint,rot=0){k='fx.'+k;if(a<=0||!media(c[k]))return;let color=c[k+'Tint']==='#ffffff'?tint:c[k+'Tint'],id=c['asset:'+c[k]]+color,tex=cache.get(id);if(!tex){let im=media(c[k]);tex=document.createElement('canvas');tex.width=im.width;tex.height=im.height;let ctx=tex.getContext('2d');ctx.drawImage(im,0,0);ctx.globalCompositeOperation='source-in';ctx.fillStyle=color;ctx.fillRect(0,0,tex.width,tex.height);if(cache.size>64)cache.clear();cache.set(id,tex)}
let s=c[k+'Size']/100;g.save();g.globalCompositeOperation=c[k+'Blend'];g.globalAlpha*=clamp(a*c.intensity*c[k+'Alpha']/10000);g.translate(x+c[k+'X'],y+c[k+'Y']);if(k==='fx.shaft'&&c['fx.shaftCropY']){
let cut=c['fx.shaftCropY']/100;
g.beginPath();g.rect(-w*s/2,(-.5+Math.max(0,-cut))*h*s,w*s,h*s*(1-Math.abs(cut)));g.clip();g.beginPath()}
g.rotate(rot);g.drawImage(tex,-w*s/2,-h*s/2,w*s,h*s);g.restore()}
function panel(x,title){let w=c.panelW,h=c.panelH,y=c.panelY,top=y-h/2;g.save();g.globalAlpha*=c.opacity/100;let gradient=g.createLinearGradient(x,top,x,y+h/2);gradient.addColorStop(0,'#0b5c76');gradient.addColorStop(.4,c.panelColor);gradient.addColorStop(1,'#062339');box(x,y,w,h,c.radius,gradient);g.restore();box(x,y,w,h,c.radius,'transparent',gold,c.border);box(x,y,w-14,h-14,c.radius-4,'transparent','#69dedb88',1.5);
for(let m of [false,true]){let side=x+(m?1:-1)*(w/2-42);ui('top',side,top+44,112,112,m);ui('bottom',side,top+h-44,112,108,m)}
ui('crown',x,top-9,226,55);ui('footer',x,top+h,210,46);text(title,x,top+55,40,'#fff4d5',w-85,'Georgia');ui('divider',x,top+91,w-68,25)}
function cell(i){let col=i%c.columns,row=Math.floor(i/c.columns),size=Math.min(c.cell,(c.panelW-42)/c.columns,(c.panelH-277)/c.rows);return i>=c.columns*c.rows?[c.rightX,c.panelY+c.panelH/2-81,66]:[c.rightX+(col-(c.columns-1)/2)*size,c.panelY-c.panelH/2+134+(row+.5)*size,size]}
 function gardenLabel(){return scenario==='Tên dài'?'Vườn San Hô Dưới Ánh Trăng':c.title.trim()||state.garden.name||'Vườn Mây'}
 function draw(t,clock=t){motionClock=clock;
 canvas.dataset.clock=String(clock);time=clamp(t,duration);let local=time,z=local*c.fxSpeed,rain=scene.weather||/rain|mưa/i.test(c.weather);
 g.fillStyle='#032947';g.fillRect(0,0,1920,1080);g.save();if(c.brightness!==100||c.saturation!==100||rain||c.contrast!==100||c.hue||c.blur)g.filter='brightness('+c.brightness*(rain?.68:1)+'%) saturate('+c.saturation*(rain?.6:1)+'%) contrast('+c.contrast+'%) hue-rotate('+c.hue+'deg) blur('+c.blur+'px)';pic(c.bg,960+c.bgX,540+c.bgY,19.2*c.bgScale,10.8*c.bgScale);g.restore();g.fillStyle='rgba(1,22,61,'+c.wash/100+')';g.fillRect(0,0,1920,1080);
for(let i=0;i<c.bubbles;i++){let x=(i*397+50*Math.sin(z+i)+50)%1920,y=1120-((i*179+time*(25+i%5*10))%1150);g.beginPath();g.strokeStyle='#bcfaff57';if(rain){g.moveTo(x,1080-y);g.lineTo(x-8,1110-y)}else g.arc(x,y,4+i%10,0,tau);g.stroke()}
effect('shaft',960,228,1500,750,c.rays/100,'#93efff',Math.PI);
 g.save();
let top=c.panelY-c.panelH/2;panel(c.leftX,'Đội hình');panel(c.rightX,'Nhà Kho');
ui('badge',c.titleX,c.titleY,c.titleWidth,c.titleWidth*.32);text(gardenLabel(),c.titleX,c.titleY+37,c.titleSize,c.titleColor,c.titleWidth*.50,c.font,c.stroke);
let active=flights.filter(f=>local>=f.start&&local<f.end);
team.forEach(({x,y,art:lane,hero,scale},i)=>{let ax=c.leftX,ay=top+194+i*c.rowGap,lit=active.some(f=>f.e.r===i),ec=['#ff603d','#42caff','#51ffdc','#c07aff','#acff50','#adfaff','#ffae3b','#f4efff'][elements.indexOf(c['el'+i])];if(lit)box(ax,ay,c.panelW-32,c.rowGap-8,28,'#8fffee30',ec);
if(i)ui('divider',ax,ay-c.rowGap/2,c.panelW-66,19);
if(hero){let hx=ax-82+c.expertX,hy=ay+c.expertY,s=c.expertScale/100,u=z/c['fx.shaftTime'];effect('shaft',hx,hy,190*s,203*s,c.aura/100*(lit?1:.48+.2*Math.sin(u*3+i)),ec);effect('glow',hx,hy+55,152*s,54*s,.86,ec);pic(hero,hx,hy-4+3*Math.sin(z*2+i),147*s,261*s);pic(c['el'+i],ax-150,ay+32,c.badgeSize,c.badgeSize);
text(c['name'+i],ax+83,ay-23,c.labelSize,white,162);box(ax+83,ay+28,85,39,20,'#062442',ec);text('C'+c['rank'+i],ax+83,ay+28,23,ec)}else text('Chưa trang bị',ax,ay,25,'#afd2de');
g.save();if(rain)g.filter='brightness(75%) saturate(65%)';pic(lane,x,y-17,c.laneWidth*scale,c.laneWidth*scale*.25);g.restore()});
entries.forEach(e=>{let {k}=e,ready=flights.some(f=>f.e===e&&local<f.end),done=!ready&&flights.some(f=>f.e===e),m=e.mutation.toLowerCase(),rare=/gold|rainbow|frozen|giant|celestial|charged|ember|wind|bloom|moon|earth|water/.test(m);
 if(tune.plants[k])showSlot(e,done,ready,rare,m,z);
 });
let collected=flights.filter(f=>local>=f.end),total=collected.reduce((a,f)=>a+f.n,0),cap=c.columns*c.rows;
for(let i=0;i<cap;i++){let [x,y,size]=cell(i),k=order[i],hits=collected.filter(f=>f.target===i),dt=local-(hits.at(-1)?.end??-10),hot=dt<.6,q=size-9;
box(x,y,q,q,18,hot?'#9d672f':'#082943ce',hot?'#fff283':hits.length?gold:'#68b7c5',hot?4:2);
if(k){let n=inventory[i]+hits.reduce((s,f)=>s+f.n,0),d=q*c.icon/100*(1+(hot?c.bounce/100*Math.sin(dt*5.2):0));pic(c[k]||k,x,y-5,d,d,n?1:.28);if(n)text('×'+n,x+q*.22,y+q*.31,c.count,white,q*.60);
if(hot){effect('burst',x,y,180,180,(1-dt/.6)*c.impact/100);effect('ring',x,y,70+dt*190,70+dt*190,1-dt/.6);g.save();g.beginPath();g.rect(x-q/2,y-q/2,q,q);g.clip();effect('sweep',x-q+dt*q*3.5,y,q*1.6,q*1.4,.75,white);g.restore()}}}
let fy=top+c.panelH-87;if(order.length>cap)text('+'+(order.length-cap)+' loại khác',c.rightX,fy-79,22,mint);
ui('reward',c.rightX,fy,c.panelW-24,117);text('+'+total+' nông sản',c.rightX,fy-15,33,gold,c.panelW-87);text(!flights.length?(scenario==='Vườn'?'Vườn của bạn':'Chưa đến kỳ'):collected.length===flights.length?'Đã vào kho':'Đang thu hoạch',c.rightX,fy+21,23,white,c.panelW-96);
for(let f of active){let u=(local-f.start)/(f.end-f.start),[tx,ty]=cell(f.target),[a,b]=origin(f),x=a+(tx-a)*u,y=b+(ty-b)*u-4*Math.min(c.arc,Math.max(0,b-235))*u*(1-u),rot=Math.atan2(ty-b-4*Math.min(c.arc,Math.max(0,b-235))*(1-2*u),tx-a),d=(74+38*Math.sin(Math.PI*u))*c.fruit/100;
effect('trail',x-Math.cos(rot)*128,y-Math.sin(rot)*128,322,148,c.trail/100,c.tint,rot);effect('glow',x,y,d*2,d*2,.85);effect('dust',x,y,d*2.1,d*2,c.density/20);pic(c[f.e.crop],x,y,d,d);if(f.n>1)text('+'+f.n,x+41,y-31,27,gold)}
 g.restore();
 }
 return draw;
}


// Decode with the same 162x288 raster and source delays as S8.1.
async function track(bytes,signal) {
 const decoder=new ImageDecoder({type:"image/gif",data:bytes});
 const out={frames:[],ends:[],length:0};
 try {
  await decoder.tracks.ready;
  const count=decoder.tracks.selectedTrack.frameCount;
  if(!count||count>240)throw Error("Invalid animation length");
  const surface=new OffscreenCanvas(162,288),ctx=surface.getContext("2d");
  ctx.imageSmoothingQuality="medium";
  for(let i=0;i<count;i++){
   signal.throwIfAborted();
   const {image}=await decoder.decode({frameIndex:i});
   try{
    ctx.clearRect(0,0,162,288);ctx.drawImage(image,0,0,162,288);
    out.frames.push(surface.transferToImageBitmap());
    out.length+=(image.duration||50000)/1000;out.ends.push(out.length);
   }finally{image.close()}
  }
  return out
 }catch(e){for(const frame of out.frames)frame.close();throw e}
 finally{decoder.close()}
}

export function mountHarvest(canvas,v,scene,ready,failed){
 const controller=new AbortController(),{signal}=controller;
 const imgs=Object.create(null),anim=new Map();
 let frame;
 const stop=()=>{
  controller.abort();cancelAnimationFrame(frame);
  for(const t of anim.values())for(const f of t.frames)f.close();
  anim.clear()
 };
 const sources=Object.entries(paths).filter(([k])=>!k.endsWith('.still'));
 for(const e of scene.entries){
  if(e.phase==='mature')continue;
  const key=v.calibrationLab.plants[e.k].phases[e.phase]?.media;
  if(key&&[...Object.values(regrow),early.seed,early.seedling].includes(key)&&!sources.some(([id])=>id===key))sources.push([key,key]);
 }
 async function load(){
  while(sources.length){
   signal.throwIfAborted();
   const [key,path]=sources.shift();
   const url="https://garden-art-staging.pinohouse.art/"+path+"?s1011=1";
   const image=new Image();
   if(path.endsWith('.gif')&&globalThis.ImageDecoder&&globalThis.OffscreenCanvas){
    const res=await fetch(url,{credentials:"omit",signal});
    if(!res.ok)throw Error(key);
    const result=await track(await res.arrayBuffer(),signal);
    if(signal.aborted){result.frames.forEach(f=>f.close());return}
    anim.set(key,result);imgs[key]=result.frames[0]
   }else{
    image.crossOrigin="anonymous";image.src=url;await image.decode();imgs[key]=image;
   }
  }
 }
 Promise.all(Array.from({length:4},load)).then(()=>{
  if(signal.aborted)return;
  const draw=painter(canvas,v,scene,imgs,anim);
  const start=performance.now(),still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last=start;
  function tick(now){
   if(signal.aborted)return;
   if(now-last>=49&&!document.hidden){last=now;const elapsed=(now-start)/1000;draw(scene.flights.length?elapsed:0,elapsed)}
   frame=requestAnimationFrame(tick)
  }
  draw(still&&scene.flights.length?Infinity:0,0);ready();if(!still)frame=requestAnimationFrame(tick)
 }).catch(e=>{if(!signal.aborted){stop();failed(e)}});
 return stop
}
