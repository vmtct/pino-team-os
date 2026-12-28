import type {BoField,BoRecord} from "@/lib/bo-registration";


type Attempt={at:number;passed:boolean;score:number}
type Progress={staff:string;code:string;day:number;pos:number;testing:boolean;attempts:Attempt[]}
export type Data={staff:{staff:string;name:string}[];modules:{trainingTag?:{key:'tr'|'se'}|null;code:string;title:string;total:number}[];results:Progress[]}
export const states=['Chưa học','Đang học','Chờ thi','Chưa đạt','Đã đạt','Đang thi']
export function project(data:Data){
 const lookup=new Map(data.results.map(p=>[p.staff+'~'+p.code,p]))
 return data.staff.flatMap(({staff,name})=>data.modules.map(({code,title,total,trainingTag})=>{
 const id=staff+'~'+code,p=lookup.get(id),pos=p?.pos??0,day=p?.day??null,attempts=p?.attempts??[]
 const scores=attempts.map(a=>a.score),latest=scores.at(-1)
 const status=attempts.some(a=>a.passed)?4:p?.testing?5:scores.length?3:pos===total?2:p?1:0
 const row:BoRecord={id,name,code,progress:pos/total,status:states[status],latest:latest??null,attempts:scores.length,day}
 return {trainingTag,staff,name,code,title,total,pos,day,attempts,scores,status,latest,best:scores.length?Math.max(...scores):undefined,row}
 }))
}
export type Course=ReturnType<typeof project>[number]
export const field=(key:string,label:string,w:number,type:BoField['type']='text'):BoField=>({key,label,w,type,icon:'',readonly:true})

export const fields=[field('name','Nhân viên',178),field('code','Bài đào tạo',238),field('progress','Tiến độ',117,'number'),field('status','Trạng thái',120),field('latest','Điểm gần nhất',139,'number'),field('attempts','Lần thi',88,'number'),field('day','Hoạt động',116,'number')]
export const definition={label:'Kết quả đào tạo',group:'WORKFORCE',fields}
export const clean=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().trim()
