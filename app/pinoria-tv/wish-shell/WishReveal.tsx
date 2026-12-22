"use client"
import React,{useCallback,useEffect,useMemo,useState} from 'react'
import type {Scene} from './model'
import {SharedAvatarSprite} from '@/app/components/pinoria/SharedAvatarSprite'
import {AppButton as B} from '@/app/components/tos-ds/Primitives'
import {warm,type Presentation,type Item} from './media'
import './wish.css'
import './r5.css'
import './r51.css'
import {cue} from './tvAudio'

const colors=['#91eaff','#e5baff','#ffd778']
function Art({item}:{item?:Item}){
 const [bad,set]=useState(false)
 return item&&!bad?<img src={item.src} alt={item.name} onError={()=>set(true)}/>:<span>Chưa có hình</span>
}
function Fit({p,item}:{p:Presentation;item:Item}){
 const layers=p.layers.map(x=>x.slot===item.slot?item:x).map(i=>({...i,key:i.id+'@'+i.revision,itemId:i.id,x:135+i.x*270,y:249.6+i.y*480,imageX:-135,imageY:-144.6,width:270,height:270,opacity:1,rotation:i.rotation??0,preserveAspectRatio:'xMidYMid meet' as const}))
 return <div className="fit">{p.pina&&<img alt="Pina" src={p.pina}/>}<SharedAvatarSprite layers={layers} revisionKey={item.id+'@'+item.revision} mode="lean" houseSquare/></div>
}
type Props={receipt:Scene;p:Presentation;done?:()=>void;summaryOnly?:boolean}
export function WishReveal(props:Props){return <Sequence key={props.receipt.eventId} {...props}/>}
function Sequence({receipt:r,p,done,summaryOnly}:Props){
 const rows=useMemo(()=>r.outcomes.map(o=>({...o,item:p.catalog.find(a=>a.id===o.itemId&&a.revision===o.itemRevision),label:o.duplicate?'Trùng':'Mới'})),[r,p])
 const key=r.eventId
 const [mode,set]=useState(summaryOnly?'summary':'slide'),[i,index]=useState(0),[fit,tryOn]=useState(false)
 const row=rows[i],tone=colors[row.rarity-3]
 const summary=()=>{set('summary');tryOn(false)}
 const next=useCallback(()=>{if(i+1===rows.length){set('summary');tryOn(false)}else index(i+1)},[i,rows.length])
 useEffect(()=>warm([...rows.map(x=>x.item),...p.layers]),[rows,p])
 useEffect(()=>{
 if(mode==='summary'&&!summaryOnly)return cue(1)
 if(mode!=='slide')return
 const release=cue(row.rarity,[100,180,330][row.rarity-3])
 const t=setTimeout(next,[1150,1800,3000][row.rarity-3])
 const space=(e:KeyboardEvent)=>{if(e.code==='Space'&&!e.repeat&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();next()}}
 window.addEventListener('keydown',space)
 return ()=>{release?.();clearTimeout(t);window.removeEventListener('keydown',space)}
 },[mode,next,row.rarity,summaryOnly])
 const style={'--gold':tone,'--base':'#155d4c','--zoom':1,'--duration':([220,250,320][row.rarity-3])+'ms'} as React.CSSProperties
 return <section className="wish" data-mode={mode} data-key={key} style={style}>

 {mode==='slide'&&<div className="screen" onClick={next}>
 <aside>{i+1} / {rows.length}</aside><header>{p.region}</header>
 {i>0&&<div className="depart" key={'old'+i}><Art item={rows[i-1].item}/></div>}
 <div className="arrival" key={i} data-rank={row.rarity} data-pos={row.ordinal} style={{'--accent':colors[row.rarity-3],'--beat':[230,370,580][row.rarity-3]+'ms'} as React.CSSProperties}>
 <div className="burst5" aria-hidden="true"><span/>{Array.from({length:row.rarity===3?8:18},(_,n)=><em key={n} style={{transform:'rotate('+n*137.5+'deg)','--reach':(9+n%6*2)+'cqw'} as React.CSSProperties}/> )}</div><Art item={row.item}/><h2>{row.item?.name??row.itemId}</h2>
 <div className="stars">{Array.from({length:row.rarity},(_,j)=><i key={j} style={{animationDelay:([230,370,580][row.rarity-3]+90+50*j)+'ms'}}>★</i>)}</div>
 <small>{row.label}{row.copyId&&row.duplicate?' · +1 bản':''}</small></div></div>}
 {mode==='slide'&&<B className="skip" onClick={summary}>Bỏ qua ›</B>}
 {mode==='summary'&&<div className="sum"><h2>{rows.length} Wish · {rows.filter(x=>!x.duplicate).length} mới · {rows.filter(x=>x.duplicate).length} trùng</h2>
 <div className="deck">{rows.map((x,j)=><button data-pos={x.ordinal} data-rank={x.rarity} key={j} style={{borderColor:colors[x.rarity-3],animationDelay:j*45+'ms'}} onClick={()=>{index(j);set('detail')}}><b style={{color:colors[x.rarity-3]}}>{x.ordinal}　{'★'.repeat(x.rarity)}</b><Art item={x.item}/>{x.item?.name??x.itemId}<small>{x.label}{x.copyId&&x.duplicate?' · +1':''}</small></button>)}</div>
 <footer>{summaryOnly&&done&&<B onClick={done}>Hoàn tất</B>}</footer></div>}
 {mode==='detail'&&<div className="inspect"><h2>{row.item?.name??row.itemId} · {row.rarity}★</h2>
 {fit&&row.item?<Fit item={row.item} p={p}/>:<Art item={row.item}/>}
 <p>{row.label} · {fit?'Không lưu trang bị':row.duplicate?(row.copyId?'Đã nhận thêm 1 bản':'Trùng'):'Vật phẩm mới'}</p>
 <footer><B variant="secondary" onClick={summary}>Tổng kết</B>{row.item&&p.layers.some(x=>x.slot===row.item?.slot)&&<B onClick={()=>tryOn(!fit)}>{fit?'Xem vật phẩm':'Thử trên Avatar'}</B>}</footer></div>}
 </section>
}
