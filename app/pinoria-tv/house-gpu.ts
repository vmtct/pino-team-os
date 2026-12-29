import type { AmbientAgent } from "./ambient-house-motion";
import type { AvatarFrameV2 } from "../../lib/pap2936-avatar-frame-v2";
import { nextBlinkCycle, blinkTimerDelay } from "../../lib/pap2936-avatar-presentation";

type Frame = Pick<AvatarFrameV2,"fingerprint"|"layers">;
export type HouseLook = {id:string;frame:Frame};
type Tile = HTMLCanvasElement;
export type TileCache = Map<string,Tile>;
export const MAX_HOUSE_TILES = 128;
const maxTiles = MAX_HOUSE_TILES;

// Keep Wing, Aura and animated media on the shared SVG renderer.
export function eligible(frame:Frame) {
 const layers=frame.layers.filter(l=>l.slot!=="CHAR_BASE");
 return layers.length>0 && layers.every(l=>l.slot!=="BACK" && !l.slot.startsWith("AURA") &&
    [l.src,l.rearHeadwearSrc,l.closeEyeSrc].every(src=>!src||/^data:image\/(png|webp);base64,/.test(src)));
}
export function houseKeys(looks:HouseLook[]){
 return looks.map(({frame})=>({
  open:frame.fingerprint+":open",
  closed:frame.layers.some(l=>l.slot==="FACE"&&l.closeEyeSrc)?frame.fingerprint+":closed":undefined,
 }));
}
export function houseTileCount(looks:HouseLook[]){
 const unique=new Set<string>();
 for(const {open,closed} of houseKeys(looks)){
  unique.add(open);
  if(closed)unique.add(closed);
 }
 return unique.size;
}
export function buildPrevAgentMap(prev:readonly AmbientAgent[]){
 const map=new Map<string,AmbientAgent>();
 for(const agent of prev)map.set(agent.id,agent);
 return map;
}
export function pruneTiles(cache:TileCache,keep:Set<string>){
 for(const [key,tile] of cache)if(!keep.has(key)){
  tile.width=tile.height=0;
  cache.delete(key);
 }
}

async function bake(frame:Frame,closed:boolean,signal:AbortSignal) {
 const tile=document.createElement("canvas");
 tile.width=tile.height=254;
 const ctx=tile.getContext("2d");
 if(!ctx)throw Error("2D surface unavailable");
 ctx.scale(254/270,254/270);ctx.translate(0,-105);
 const layers=frame.layers.filter(l=>l.slot!=="CHAR_BASE");
 const hat=layers.find(l=>l.slot==="HEADWEAR"&&l.rearHeadwearSrc);
 if(hat?.rearHeadwearSrc)layers.unshift({...hat,src:hat.rearHeadwearSrc});
 for(const l of layers){
  signal.throwIfAborted();
  const img=new Image();
  img.src=closed&&l.slot==="FACE"&&l.closeEyeSrc?l.closeEyeSrc:l.src;
  await img.decode();
  signal.throwIfAborted();
  const ratio=Math.min(l.width/img.naturalWidth,l.height/img.naturalHeight);
  const w=img.naturalWidth*ratio,h=img.naturalHeight*ratio;
  ctx.save();ctx.translate(l.x,l.y);ctx.rotate(l.rotation*Math.PI/180);ctx.scale(l.scale,l.scale);
  ctx.globalAlpha=l.opacity;
  ctx.drawImage(img,l.imageX+(l.width-w)/2,l.imageY+(l.height-h)/2,w,h);
  ctx.restore();
 }
 return tile;
}

export async function prepareAtlas(looks:HouseLook[],cache:TileCache,signal:AbortSignal){
 const keys=houseKeys(looks);
 const jobs=new Map<string,()=>Promise<Tile>>();
 keys.forEach(({open,closed},i)=>{
  jobs.set(open,()=>bake(looks[i].frame,false,signal));
  if(closed)jobs.set(closed,()=>bake(looks[i].frame,true,signal));
 });
 if(!jobs.size||jobs.size>maxTiles)throw Error("texture budget");
 pruneTiles(cache,new Set(jobs.keys()));
 const queue=Array.from(jobs).filter(([key])=>!cache.has(key));
 async function load(){
  while(queue.length){
   const [key,decode]=queue.shift()!;
   const tile=await decode();signal.throwIfAborted();cache.set(key,tile);
  }
 }
 await Promise.all([load(),load()]);
 const atlas=document.createElement("canvas"),cols=Math.ceil(Math.sqrt(jobs.size));
 atlas.width=atlas.height=cols*256;
 const ctx=atlas.getContext("2d")!,indexes=new Map<string,number>();
 Array.from(jobs.keys()).forEach((k,i)=>{
  indexes.set(k,i);ctx.drawImage(cache.get(k)!,i%cols*256+1,Math.floor(i/cols)*256+1);
 });
 const slots=new Map<string,number>();
 const clocks=looks.map(({id},i)=>{
  const {open,closed}=keys[i];
  slots.set(id,indexes.get(open)!);
  if(!closed)return;
  let cycle=nextBlinkCycle(),step=0,at=0;
  return (now:number)=>{
   if(now<at)return;
   if(step===cycle.length){step=0;cycle=nextBlinkCycle()}
   const state=cycle[step++];
   slots.set(id,indexes.get(state.closed?closed:open)!);
   at=now+blinkTimerDelay(state);
  };
 });
 return {atlas,slots,cols,blink(now:number){for(const clock of clocks)clock?.(now)}};
}
export function plane(canvas:HTMLCanvasElement,pack:Awaited<ReturnType<typeof prepareAtlas>>,depth:AmbientAgent['depth']){
 const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false})
 if(!gl)throw Error('WebGL2 unavailable')
 const p=gl.createProgram()!
 for(const [type,source] of [[gl.VERTEX_SHADER,'in vec4 v; out vec2 uv; void main(){gl_Position=vec4(v.x*2.-1.,1.-v.y*2.,0.,1.);uv=v.zw;}'],[gl.FRAGMENT_SHADER,'precision highp float; in vec2 uv; uniform sampler2D tex; out vec4 color; void main(){color=texture(tex,uv);}']] as const){
  const shader=gl.createShader(type)!;gl.shaderSource(shader,'#version 300 es\n'+source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){const info=gl.getShaderInfoLog(shader)||'compile failed';gl.deleteShader(shader);throw Error('shader:'+info)}
  gl.attachShader(p,shader);gl.deleteShader(shader)
 }
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error('shader')
 gl.useProgram(p)
 const buf=gl.createBuffer(),texture=gl.createTexture()
 gl.bindBuffer(gl.ARRAY_BUFFER,buf)
 const v=gl.getAttribLocation(p,'v');gl.enableVertexAttribArray(v);gl.vertexAttribPointer(v,4,gl.FLOAT,false,0,0)
 gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,1)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,pack.atlas)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
 if(gl.getError()!==gl.NO_ERROR)throw Error('texture')
 const data=new Float32Array(pack.slots.size*24),corners=[0,1,2,2,1,3]
 return {dispose(){gl.deleteProgram(p);gl.deleteBuffer(buf);gl.deleteTexture(texture)},
 draw(prev:AmbientAgent[],next:AmbientAgent[],t:number,slots:Map<string,number>){
  const prevById=buildPrevAgentMap(prev)
  let written=0
  for(let i=0;i<next.length;i++){
   const b=next[i],a=prevById.get(b.id)??b
   if(!slots.has(b.id))continue
   if((t<.5?a:b).depth!==depth)continue
   const x=(a.x+(b.x-a.x)*t)/1920,y=(a.y+(b.y-a.y)*t)/1080
   const h=.0855*1920*115/164,s=.72+.28*y,size=h*s*1.4
   const cy=y+(h*.5*(1-s)+s*.4*h*37/540)/1080,slot=slots.get(b.id)!
   for(const c of corners){
    const u=c&1,w=c>>1
    data[written++]=x+(u-.5)*size/1920;data[written++]=cy+(w-.5)*size/1080
    data[written++]=((slot%pack.cols)*256+1+254*u)/pack.atlas.width
    data[written++]=(Math.floor(slot/pack.cols)*256+1+254*w)/pack.atlas.height
   }
  }
  gl.clear(gl.COLOR_BUFFER_BIT)
  if(written){gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLES,0,written/4)}
  return written/24
 }}
}