"use client";
import {useEffect,useState} from "react";
import {nextBlinkCycle,blinkTimerDelay} from "@/lib/pap2936-avatar-presentation";

/** One clock per mounted avatar. The alternate is decoded before the first blink. */
export function useAvatarBlink(closeEyeSrc:string|undefined, enabled=true, revisionKey?:string){
  const [frame,setFrame]=useState<{src:string;revisionKey?:string;closed:boolean}|null>(null);
  useEffect(()=>{
    if(!enabled||!closeEyeSrc)return;
    const src=closeEyeSrc;
    let active=true,timer:number|undefined;
    let cycle=nextBlinkCycle(),index=0;
    const advance=()=>{
      if(!active)return;
      if(index===cycle.length){cycle=nextBlinkCycle();index=0;}
      const step=cycle[index++];
      setFrame({src,revisionKey,closed:step.closed});
      timer=window.setTimeout(advance,blinkTimerDelay(step));
    };
    const image=new Image();
    image.src=src;
    void image.decode().then(()=>{if(active)advance()},()=>{if(active)setFrame(null)});
    return ()=>{active=false;if(timer!==undefined)window.clearTimeout(timer);};
  },[closeEyeSrc,enabled,revisionKey]);
  const current=enabled&&frame&&frame.src===closeEyeSrc&&frame.revisionKey===revisionKey?frame:null;
  return {closed:current?.closed===true,decodedCloseEye:current?.src};
}
