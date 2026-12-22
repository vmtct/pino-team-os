"use client"
import {useEffect,useState} from 'react'
import {cue} from './tvAudio'


import './arrival.css'
const anchors:Record<string,number[]>={Verdantia:[1380,372]}
export function Arrival({job}:{job:{start:number;region:string}}){
 const [x,y]=anchors[job.region]??[960,540]
 const [delay]=useState(()=>Math.max(-420,job.start+480-Date.now()))
 useEffect(()=>cue(0,delay),[delay])
 return <>
 <div className="arrival36 flight" style={{'--dx':(x-960)+'px','--dy':(y-540)+'px','--lag':delay+'ms'} as React.CSSProperties}>
 <div className="path36"><div className="comet36"/><div className="ring36"/><div className="ring36 echo36"/>
 {Array.from({length:36},(_,i)=><i key={i} style={{transform:'rotate('+i*137.5+'deg)','--rad':(175+((i*73)%285))+'px'} as React.CSSProperties}><b/></i>)}
 <svg aria-hidden="true" viewBox="0 0 180 180" width="168">
<defs><linearGradient id="ice" x2=".25" y2="1"><stop stopColor="#c8fffc"/><stop offset="1" stopColor="#13ebec"/></linearGradient>
<linearGradient id="ocean" x2="0" y2="1"><stop stopColor="#00a5b5"/><stop offset="1" stopColor="#0bffff"/></linearGradient>
<clipPath id="cut"><path d="M97 18 157 96 88 163 23 84Z"/></clipPath></defs>
<g className="jewel">
<path fill="url(#ice)" d="M97 18 116 87 23 84Z"/><path fill="#2cd6db" d="M97 18 157 96 116 87Z"/>
<path fill="url(#ocean)" d="M23 84 116 87 88 163Z"/><path fill="#02bfcf" d="M116 87 157 96 88 163Z"/>
<path fill="#adfffd" opacity=".35" d="M23 84 88 163 98 136Z"/>
<g clipPath="url(#cut)"><path className="gleam" fill="#fff" opacity=".42" d="M-12 0H12L-48 180H-72Z"/></g>
<path stroke="#e2ffff" strokeWidth="5" strokeLinejoin="round" fill="none" d="M97 18 157 96 88 163 23 84Z M23 84 116 87 157 96 M97 18 116 87 88 163"/>
<path className="glint" fill="white" d="M116 68 Q118 85 135 87 Q118 89 116 106 Q114 89 97 87 Q114 85 116 68"/>
</g></svg>
 </div><div className="bloom36"/></div>
 </>
}
