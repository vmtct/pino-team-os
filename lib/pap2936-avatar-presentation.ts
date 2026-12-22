/** PAP-2936: shared presentation policy. No transport, ownership or geometry changes. */
export type AvatarRenderMode = "lean" | "aura";
export type AvatarImageLayer = Readonly<{slot:string;src:string;closeEyeSrc?:string}>;

/** Future SET media is supplied only after authorized published revision resolution. */
export type SetWebMState=Readonly<{setId:string;revision:string;src:string;ready:boolean;supportsLean:boolean}>;
export type AvatarMediaPath=Readonly<{kind:"layers"}>|Readonly<{kind:"set-webm";src:string;revision:string}>;
export function selectAvatarMediaPath(mode:AvatarRenderMode,set:SetWebMState|null|undefined):AvatarMediaPath{
  return set?.ready&&set.src&&set.setId&&set.revision&&(mode==="aura"||set.supportsLean)
    ? {kind:"set-webm",src:set.src,revision:set.revision} : {kind:"layers"};
}

export function selectAvatarLayers<T extends AvatarImageLayer>(layers:readonly T[],mode:AvatarRenderMode):readonly T[]{
  return mode==="aura"?layers:layers.filter(layer=>layer.slot!=="AURA_BACK"&&layer.slot!=="AURA_GROUND");
}

/** The consumer supplies a successfully decoded alternate belonging to the current FACE. */
export function avatarLayerSource(layer:AvatarImageLayer,closed:boolean,decodedCloseEye:string|undefined):string{
  return layer.slot==="FACE"&&closed&&layer.closeEyeSrc&&decodedCloseEye===layer.closeEyeSrc
    ? layer.closeEyeSrc : layer.src;
}

export type BlinkStep=Readonly<{closed:boolean;durationMs:number}>;
export function nextBlinkCycle(random:()=>number=Math.random):readonly BlinkStep[]{
  const wait=3000+Math.floor(random()*2001);
  const duration=()=>150+Math.floor(random()*151);
  const result:BlinkStep[]=[{closed:false,durationMs:wait},{closed:true,durationMs:duration()}];
  if(random()<.5)result.push({closed:false,durationMs:130},{closed:true,durationMs:duration()});
  return result;
}

// Reserve one 60 Hz paint interval at each edge of the approved closed-eye window.
export function blinkTimerDelay(step:BlinkStep):number{
  return step.closed?Math.min(283,Math.max(167,step.durationMs)):step.durationMs;
}
