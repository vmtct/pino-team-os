"use client"
import {useEffect,useState} from 'react'
let ctx:AudioContext|undefined
export function AudioGate(){
 const [locked,set]=useState(false)
 useEffect(()=>{
 const sync=()=>set(ctx?.state!=='running'||!!document.querySelector('.cinema4 video[data-blocked]'))
 try{ctx??=new AudioContext();ctx.onstatechange=sync;sync()}catch{}
 window.addEventListener('wish-blocked',sync)
 return()=>{window.removeEventListener('wish-blocked',sync);if(ctx)ctx.onstatechange=null}
 },[])
 function enable(){
 const v=document.querySelector<HTMLVideoElement>('.cinema4 video[data-blocked]')
 if(v){delete v.dataset.blocked;v.muted=false}
 void ctx?.resume().then(()=>set(ctx?.state!=='running')).catch(()=>set(true))
 }
 return locked?<button onClick={enable} style={{position:'fixed',zIndex:999,right:24,bottom:24,color:'#ffefbc',background:'#092a2ed9',border:'1px solid #e9d291',borderRadius:24,padding:'12px 22px',font:'600 17px system-ui',cursor:'pointer'}}>Bật âm thanh TV</button>:null
}
export function cue(kind:number,delay=0){
 const a=ctx
 if(!a||a.state!=='running')return
 const out=a.createGain(),t=a.currentTime+Math.max(0,delay/1000)
 out.connect(a.destination)
 function bell(offset:number,f:number,d:number,level:number,to=f){
 const o=a!.createOscillator(),env=a!.createGain(),s=t+offset
 o.frequency.setValueAtTime(f,s);o.frequency.exponentialRampToValueAtTime(to,s+d*.66)
 env.gain.setValueAtTime(.0001,s);env.gain.exponentialRampToValueAtTime(level,s+(to===f ? .014:d*.42));env.gain.exponentialRampToValueAtTime(.0001,s+d)
 o.connect(env).connect(out);o.start(s);o.stop(s+d+.02)
 }
 if(kind===2){bell(0,880,.64,.038,523);bell(.13,1318,.55,.023)}else if(kind>10){bell(0,523,.68,.054);if(kind>=14)bell(.07,784,.78,.04);if(kind===15){bell(0,196,1.1,.09);bell(.16,1568,1,.045)}}else if(kind===0){
 bell(.31,310,.79,.09,988);bell(.52,620,.65,.026,1976)
 ;[659,988,1318,1480,1976].forEach((v,i)=>bell(.95+i*.215,v,.68,.048))
 bell(1.47,196,.79,.06,784);bell(2,523,.54,.082);bell(2.02,1568,.44,.04)
 }else{
 const notes=kind===3?[659,988]:kind===4?[659,831,988,1318]:kind===5?[523,659,784,988,1318,1568]:[784,659,523]
 notes.forEach((v,i)=>{bell(i*.078,v,kind===5?1.45:.8,.068);bell(i*.078,v*2,.34,.012)})
 if(kind===5)bell(0,261.63,1.75,.088)
 }
 const stop=setTimeout(()=>out.disconnect(),Math.max(0,delay)+3000)
 return ()=>{clearTimeout(stop);out.gain.setTargetAtTime(0,a.currentTime,.024);setTimeout(()=>out.disconnect(),170)}
}
