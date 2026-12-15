/** PAP-2186: atomic variant of the canonical Self renderer. No URLs, ACL or persistence. */
export const ATOMIC_SELF_STACK=["AURA_GROUND","AURA_BACK","BACK","CHAR_BASE","OUTFIT","HAIR","FACE","HEADWEAR","PATH_MARK"] as const;
type Slot=Exclude<typeof ATOMIC_SELF_STACK[number],"CHAR_BASE">;
export type AtomicSelfLayer=Readonly<{slot:Slot;itemId:string;displayName:string;positionX:number;positionY:number;scale:number;rotationDegrees:number|null;index:number|null;blob:Blob}>;
export type AtomicSelfFrame=Readonly<{mode:"loadout"|"set";renderStack:readonly string[];layers:readonly AtomicSelfLayer[]}>;
export type AtomicSelfStep=Readonly<{kind:"base"}|{kind:"item";layer:AtomicSelfLayer;checkAlpha:boolean}>;
function fail():never{throw Error("WORLD_ATOMIC_FRAME_INVALID")}
export function planAtomicSelfFrame(frame:AtomicSelfFrame):readonly AtomicSelfStep[]{
 if(frame.mode!=="loadout"&&frame.mode!=="set")fail();
 if(frame.renderStack.length!==ATOMIC_SELF_STACK.length||frame.renderStack.some((v,i)=>v!==ATOMIC_SELF_STACK[i])||frame.layers.length>8)fail();
 const slots=new Set<string>(),items=new Set<string>(),indices=new Set<number>();
 for(const l of frame.layers){
  if((l.slot as string)==="CHAR_BASE"||!ATOMIC_SELF_STACK.includes(l.slot)||slots.has(l.slot)||items.has(l.itemId)||!l.itemId||
   !Number.isFinite(l.positionX)||Math.abs(l.positionX)>1||!Number.isFinite(l.positionY)||Math.abs(l.positionY)>1||
   !Number.isFinite(l.scale)||l.scale<=0||l.scale>10||(l.rotationDegrees!==null&&(!Number.isFinite(l.rotationDegrees)||Math.abs(l.rotationDegrees)>360))||
   !["image/png","image/webp"].includes(l.blob.type)||l.blob.size<1||l.blob.size>10*1024*1024)fail();
  slots.add(l.slot);items.add(l.itemId);
  if(frame.mode==="set"){
   if(l.index===null||!Number.isInteger(l.index)||l.index<0||l.index>=frame.layers.length||indices.has(l.index))fail();
   indices.add(l.index);
  }else if(l.index!==null)fail();
 }
 if(!["OUTFIT","HAIR","FACE"].every(s=>slots.has(s)))fail();
 if(frame.mode==="set")return [{kind:"base"},...([...frame.layers].sort((a,b)=>a.index!-b.index!).map(layer=>({kind:"item" as const,layer,checkAlpha:true})))];
 const ordered:AtomicSelfStep[]=[];let afterBase=false;
 for(const slot of ATOMIC_SELF_STACK){
  if(slot==="CHAR_BASE"){ordered.push({kind:"base"});afterBase=true;continue}
  const layer=frame.layers.find(l=>l.slot===slot);
  if(layer)ordered.push({kind:"item",layer,checkAlpha:afterBase&&slot!=="AURA_BACK"&&slot!=="AURA_GROUND"});
 }
 return ordered;
}
/** The painter receives only private backing work. A successful result is the
 * sole permission to commit it to the visible canvas; cancellation, invalid
 * media and failed reattestation must never call the visible commit. */
export async function finishAtomicSelfFrame(frame:AtomicSelfFrame,signal:AbortSignal,
 paint:(step:AtomicSelfStep)=>Promise<void>,reattest:()=>Promise<void>):Promise<void>{
 signal.throwIfAborted();
 const plan=planAtomicSelfFrame(frame);
 for(const step of plan){signal.throwIfAborted();await paint(step);signal.throwIfAborted()}
 await reattest();signal.throwIfAborted();
}
