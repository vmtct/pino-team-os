"use client";
import {useLayoutEffect,useMemo,useRef,useState} from "react";
import type {AmbientAgent} from "./ambient-house-motion";
import {eligible,houseTileCount,MAX_HOUSE_TILES,plane,prepareAtlas,pruneTiles,type HouseLook,type TileCache} from "./house-gpu";

const empty = new Set<string>();
export function useHousePlanes(scope:string,looks:HouseLook[],agents:AmbientAgent[]){
 const back=useRef<HTMLCanvasElement>(null),front=useRef<HTMLCanvasElement>(null);
 const cache=useRef<TileCache>(new Map());
 const selected=useMemo(()=>looks.filter(l=>eligible(l.frame)),[looks]);
 const tileCount=useMemo(()=>houseTileCount(selected),[selected]);
 const signature=useMemo(()=>JSON.stringify([scope,selected.map(l=>[l.id,l.frame.fingerprint])]),[scope,selected]);
 const [ready,setReady]=useState<{signature:string;ids:Set<string>}|null>(null);
 const motion=useRef({previous:agents,current:agents,at:0,intervalMs:50});
 useLayoutEffect(()=>{
  const now=performance.now();
  const prevAt=motion.current.at;
  const intervalMs=prevAt>0?Math.min(200,Math.max(40,now-prevAt)):50;
  motion.current={previous:motion.current.current,current:agents,at:now,intervalMs};
 },[agents]);
 useLayoutEffect(()=>{
  const tiles=cache.current;
  return ()=>pruneTiles(tiles,new Set());
 },[scope]);
 useLayoutEffect(()=>{
  const tiles=cache.current;
  if(!selected.length||!scope||tileCount>MAX_HOUSE_TILES||!back.current||!front.current){
   pruneTiles(tiles,new Set());setReady(null);return;
  }
  const ac=new AbortController(),planes:ReturnType<typeof plane>[]=[];
  let raf=0;
  function stop(){
   ac.abort();cancelAnimationFrame(raf);planes.splice(0).forEach(p=>p.dispose());
  }
  function fail(){
   if(ac.signal.aborted)return;
   stop();pruneTiles(tiles,new Set());setReady(null);
  }
  async function mount(){
   const pack=await prepareAtlas(selected,tiles,ac.signal);
   if(ac.signal.aborted)return;
   for(const el of [back.current!,front.current!]){
    el.addEventListener("webglcontextlost",fail,{signal:ac.signal});
    planes.push(plane(el,pack,el===back.current?"behind":"front"));
   }
   function draw(now:number){
    if(ac.signal.aborted)return;
    try{
     const {previous,current,at,intervalMs}=motion.current;
     pack.blink(now);
     const progress=Math.min(1,Math.max(0,(now-at)/intervalMs));
     for(const layer of planes)layer.draw(previous,current,progress,pack.slots);
     raf=requestAnimationFrame(draw);
    }catch{fail()}
   }
   draw(performance.now());
   if(!ac.signal.aborted)setReady({signature,ids:new Set(pack.slots.keys())});
  }
  void mount().catch(fail);
  return stop;
  // The viewer scope and published fingerprint bind all geometry and bytes.
  // The polling parent recreates arrays even when the projection is identical.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[signature,scope]);
 const ids=ready?.signature===signature?ready.ids:empty;
 return {back,front,ids};
}