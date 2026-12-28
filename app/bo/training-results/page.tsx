"use client";
import {useState,useEffect,useContext,type ReactNode} from 'react';
import {useBoCenterSelection} from '../components/registration/BoCenterSelection';
import {BoDataTable} from '@/app/bo/components/registration/BoDataTable';
import {BoApplicationShellContext} from '@/app/bo/shell/BoApplicationShellContext';
import {DrawerFrame} from '@/app/components/workspace-renderer/DrawerFrame';
import {DetailFrame} from '@/app/components/workspace-renderer/DetailFrame';
import {defaultTable,type BoField,type BoRecord} from '@/lib/bo-registration';
import {project,type Data,definition,states,clean,field,type Course} from './model';
import layout from './academy.module.css';
const tone=(n:number)=>'status '+(n===4?'active':n===3?'inactive':'draft');
const date=(ms:number)=>new Date(ms).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
const noop=()=>{};
function Table({fields,rows,open,cell,title}:{fields:BoField[],rows:BoRecord[],open?:(r:BoRecord)=>void,cell:(r:BoRecord,f:BoField)=>ReactNode,title:string}){
 const [state,set]=useState(()=>defaultTable(fields)),[page,paginate]=useState(1);
 return <BoDataTable module={{...definition,label:title,fields}} rows={rows} loadState="ready" value={state} update={patch=>{set(s=>({...s,...patch}));paginate(1)}} page={page} setPage={paginate}
 onOpen={open??noop} openEnabled={!!open} onSettings={noop} filterOpen={false} setFilterOpen={noop} views={[]} changeViews={noop} activeView={null} applyView={noop} reset={()=>set(defaultTable(fields))} undo={noop} canUndo={false} showChrome={false}
 policy={{identity:'name',search:[],sort:fields.map(f=>f.key),edit:[],filter:[],group:[],viewActions:[]}} renderReadOnlyCell={cell} readOnlyCellLabel={(r,f)=>String(r[f.key]??"—")}/>
}
function Badge({c}:{c:Course}){return <span className={tone(c.status)}>{states[c.status]}{c.latest!=null?' · '+c.latest:c.status===1?' · '+Math.floor(100*c.pos/c.total)+'%':''}</span>}
function Summary({c}:{c:Course}){return <div className={layout.course}><div><strong>{c.code} {c.trainingTag?.key.toUpperCase()}</strong><Badge c={c}/></div><h3>{c.title}</h3><progress className={layout.progress} max={c.total} value={c.pos} aria-label={c.code}/><div><span>{c.pos}/{c.total} bước</span><span>{c.scores.length?c.scores.length+' lần thi · Cao nhất '+c.best+'/100':'Chưa thi'}</span></div></div>}
function History({c}:{c:Course}){
const rows=c.scores.map((score,i)=>({id:'attempt'+i,name:'Lần '+(i+1),date:date(c.attempts[i].at),score,result:c.attempts[i].passed?'Đạt':'Chưa đạt'})).reverse();
return <div className={"ac-history "+layout.history}><Summary c={c}/>{rows.length?<Table fields={[field('name','Lần thi',130),field('score','Điểm',120,'number'),field('result','Kết quả',150),field('date','Ngày thi',170)]} rows={rows} title="Lịch sử thi" cell={(r,f)=>f.key==='result'?<span className={tone(r.result==='Đạt'?4:3)}>{String(r.result)}</span>:f.key==='score'?r.score+'/100':undefined}/>:<p>Nhân viên chưa thi bài này.</p>}<p className="ac-hint">Tối đa 20 lần thi gần nhất trên phiên bản hiện tại. Kết quả học không tự cấp chứng nhận.</p></div>}
function Board({records,center,id}:{records:Course[];center:string;id:string}){
 const menu=useContext(BoApplicationShellContext)
 const [staff,A]=useState(''),[course,B]=useState(''),[method,M]=useState(''),[status,S]=useState('')
 const [selected,P]=useState<Course>(),[full,D]=useState(false)
 useEffect(()=>{
  function read(){
   const q=new URLSearchParams(location.search)
   M(q.get('method')??''); A(q.get('staff')??''); B(q.get('module')??''); S(q.get('status')??'')
   P(records.find(x=>x.row.id===q.get('record')));D(q.get('surface')==='detail')
  }
  read();window.addEventListener('popstate',read);return()=>window.removeEventListener('popstate',read)
 },[])
 function go(item?:Course,detail=false){
  const u=new URL(location.href);u.search='';u.searchParams.set('centerId',id)
  for(const [k,v] of Object.entries({staff,module:course,method,status,record:item?.row.id,surface:detail?'detail':''}))if(v)u.searchParams.set(k,v)
  history.pushState(null,'',u);P(item);D(detail)
 }
 const byId=new Map(records.map(x=>[x.row.id,x])); const rows=records.filter(x=>(!method||(x.trainingTag?.key??"none")===method)&&clean(x.name+' '+x.staff).includes(clean(staff))&&clean(x.code+' '+x.title).includes(clean(course))&&(!status||states[x.status]===status)).map(x=>x.row)
 const label=(x:Course)=>x.staff+' · '+center
 if(selected&&full)return <DetailFrame tabs={[{id:"history",label:"Lịch sử thi"}]} selected="history" title={selected.name} subtitle={label(selected)} onBack={()=>go()}><History c={selected}/></DetailFrame>
 return <><section id="list-screen" data-academy="">
 <div className="page-heading"><div className="page-heading-left">{menu?.('ac-menu')}<h1>Kết quả đào tạo</h1></div><span className="ac-hint">{center}</span></div>
 <div className={"ac-tools "+layout.filters}>
 <input className="rule-value-input" type="search" aria-label="Nhân viên" placeholder="Tên hoặc mã nhân viên" value={staff} onChange={e=>A(e.target.value)}/>
 <input className="rule-value-input" type="search" aria-label="Bài đào tạo" placeholder="Tên hoặc mã bài đào tạo" value={course} onChange={e=>B(e.target.value)}/>
 <select className="rule-value-input" aria-label="Hình thức học" value={method} onChange={e=>M(e.target.value)}><option value="">Tất cả hình thức</option><option value="tr">TR · Có trainer</option><option value="se">SE · Tự học</option><option value="none">Chưa phân loại</option></select><select className="rule-value-input" aria-label="Trạng thái" value={status} onChange={e=>S(e.target.value)}><option value="">Tất cả trạng thái</option>{states.map(x=><option key={x}>{x}</option>)}</select>
 <button className="secondary-btn" disabled={!staff&&!course&&!method&&!status} onClick={()=>{A('');B('');M('');S('')}}>Xóa lọc</button></div>
 <p className="ac-caption" role="status">{rows.length} kết quả · {new Set(rows.map(r=>r.id.split('~')[0])).size} nhân viên · {new Set(rows.map(r=>r.code)).size} bài đào tạo</p>
 <Table key={JSON.stringify([staff,course,method,status])} title="Kết quả đào tạo" fields={definition.fields} rows={rows} open={r=>go(records.find(x=>x.row.id===r.id))} cell={(r,f)=>{
 const x=byId.get(r.id)!
 switch(f.key){
 case 'name':return <span className={layout.unit}>{x.name}<small>{x.staff.slice(-8)}</small></span>
 case 'code':return <span className={layout.unit} title={x.title}>{x.code} {x.trainingTag?.key.toUpperCase()}<small>{x.title}</small></span>
 case 'status':return <span className={tone(x.status)}>{states[x.status]}</span>
 case 'progress':return x.pos+'/'+x.total
 case 'latest':return x.latest==null?'—':x.latest+'/100'
 case 'day':return x.day?date(x.day):'—'
 default:return String(r[f.key])
 }
 }}/>
 </section>
 {selected&&<DrawerFrame title={selected.name} path="Nhân sự / Kết quả đào tạo" onClose={()=>go()} footer={<button type="button" className="primary-btn" onClick={()=>go(selected,true)}>Xem lịch sử thi</button>}><div className="drawer-fields"><p>{label(selected)}</p><Summary c={selected}/><p>Hoạt động gần nhất · {selected.day?date(selected.day):'Chưa có'}</p></div></DrawerFrame>}</>
}



export default function Page(){
 const center=useBoCenterSelection()
 const id=center?.selected
 if(!id||center.loading||center.error)return <p role="status">Chọn trung tâm để xem kết quả.</p>
 return <Results key={id} id={id} center={center.centers.find(c=>c.id===id)?.displayName??''}/>
}
function Results({id,center}:{id:string;center:string}){
 const [records,set]=useState<Course[]>(),[error,fail]=useState('')
 useEffect(()=>{
  const abort=new AbortController()
  fetch('/api/bo/workforce/training/academy/results?'+new URLSearchParams({centerId:id}),{cache:'no-store',signal:abort.signal})
   .then(async r=>{if(!r.ok)throw Error();return (await r.json()).data as Data})
   .then(data=>{if(!abort.signal.aborted)set(project(data))})
   .catch(()=>{if(!abort.signal.aborted)fail('Không tải được kết quả của trung tâm này.')})
  return()=>abort.abort()
 },[id])
 return error?<p role="alert">{error}</p>:records?<Board id={id} records={records} center={center}/>:<progress aria-label="Tải kết quả"/>
}
