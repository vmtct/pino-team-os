"use client"
import {useCallback,useEffect,useState} from 'react'
import {Cinema} from './Cinema'
import {AudioGate} from './tvAudio'
import {WishReveal} from './WishReveal'
import {movie,type Scene} from './model'
import {warm} from './media'
export function Runtime({scene}:{scene:Scene}){
 const [job,set]=useState(()=>{const f=movie(scene);return f?{...f,id:scene.eventId,region:scene.region,start:Date.now()}:null})
 const finish=useCallback(()=>set(null),[])
 const [skip,show]=useState(false)
 useEffect(()=>{warm([...scene.catalog,...scene.layers])},[scene])
 useEffect(()=>{if(job){const timer=setTimeout(finish,22000);return ()=>clearTimeout(timer)}},[job,finish])
 return <div className="tvWish" style={{position:'absolute',inset:0,zIndex:90,display:'grid',alignItems:'center',overflow:'hidden'}}>
 <AudioGate/>
 {job?<><Cinema job={job} finish={finish}/><button style={{position:'absolute',right:'4%',top:'4%',zIndex:99}} onClick={()=>{show(true);finish()}}>Bỏ qua</button></>:<WishReveal receipt={scene} p={scene} summaryOnly={skip}/>}
 </div>
}
