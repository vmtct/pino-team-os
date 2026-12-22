"use client"
import {useRef,useState,useEffect} from 'react'
import {Arrival} from './Arrival'
import {cue} from './tvAudio'
import './cinema.css'
export function Cinema({job,finish}:{job:{id:string;start:number;region:string;base:string;ending:string};finish:(id:string)=>void}){
 const base=useRef<HTMLVideoElement>(null),end=useRef<HTMLVideoElement>(null),box=useRef<HTMLDivElement>(null)
 const [phase,set]=useState('mask')
 useEffect(()=>{
 const a=base.current!,e=end.current!

 let live=true,joined=false,finished=false,timer=0,raf=0,watch=0
 const sounds:Array<()=>void>=[]
 function sound(n:number){const stop=cue(n);if(stop)sounds.push(stop)}
 function complete(){
 if(!live||finished)return
 finished=true;set('idle');finish(job.id)
 }
 async function play(v:HTMLVideoElement){
 try{v.muted=false;await v.play()}catch(err){
 if(!live)return
 if(!(err instanceof DOMException)||err.name!=='NotAllowedError'){complete();return}
 v.muted=true;v.dataset.blocked='true';window.dispatchEvent(new Event('wish-blocked'))
 await v.play().catch(complete)
 }}
 function join(){
 if(!live||joined||finished)return
 joined=true;set('join');sound(2)
 e.volume=0;void play(e)
 const start=performance.now()
 function cross(now:number){
 if(!live||finished)return
 const t=Math.min(1,(now-start)/180)
 a.volume=1-t;e.volume=t
 if(t<1)raf=requestAnimationFrame(cross)
 }
 raf=requestAnimationFrame(cross)
 timer=window.setTimeout(()=>{if(live&&!finished)set('end')},650)
 }
 function frame(){
 if(!live||finished||joined)return
 if(a.duration-a.currentTime<=.18&&e.readyState>=2)join()
 else raf=requestAnimationFrame(frame)
 }
 const start=()=>{
 if(!live||finished)return
 set('base');a.volume=1;void play(a);frame()
 }

 const begin=()=>{if(!live)return
 if(a.readyState>=2)start()
 else {a.onloadeddata=start;timer=window.setTimeout(()=>{if(a.readyState<2)complete()},4000)}
 }
 timer=window.setTimeout(begin,Math.max(0,job.start+2680-Date.now()))
 a.onended=join;e.onended=complete;e.onerror=complete;a.onerror=complete
 let last=-1,stale=0
 watch=window.setInterval(()=>{const pos=a.currentTime+e.currentTime;if(pos===last)stale++;else stale=0;last=pos;if(stale>=9)complete()},1000)
 return()=>{live=false;clearTimeout(timer);clearInterval(watch);cancelAnimationFrame(raf);sounds.forEach(s=>s())
 a.onended=e.onended=e.onerror=a.onerror=a.onloadeddata=null
 for(const v of [a,e]){v.pause();v.currentTime=0;delete v.dataset.blocked}}
 },[job,finish])
 return <div className="cinema4" ref={box} data-step={phase}>
 <video ref={base} playsInline preload="auto" src={job.base}/>
 <video ref={end} playsInline preload="auto" src={job.ending}/>
 {job&&phase==='mask'&&<div className="fx4"><Arrival job={job}/></div>}
 <div className="wave41"/><div className="flash4"/>
 </div>
}
