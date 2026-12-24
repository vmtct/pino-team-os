"use client";
import {formatPinoDateTime} from "@/lib/pino-datetime";
import {useState} from "react";
import {BoActionButton} from "@pino/design-system/react";
import {useBoCenterSelection} from "@/app/bo/components/registration/BoCenterSelection";
import bo from "../bo.module.css";

type Row={root_id:string;revision:number;version:number;enabled:number;published:number;name:string;end_ms:number|null};
export default function GardenPage(){
 const s=useBoCenterSelection();
 const center=s&&!s.loading&&!s.error&&s.centers.find(c=>c.id===s.selected);
 if(!center)return <p role="status">Chọn Center được cấp quyền.</p>;
 return <Windows key={center.id} id={center.id} name={center.displayName}/>;
}
function Windows({id,name}:{id:string;name:string}){
 const [rows,setRows]=useState<Row[]|null>(null);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const url="/api/bo/pinoria/garden/activities?centerId="+encodeURIComponent(id);
 async function refresh(row?:Row,reason?:string){
  if(busy)return;
  setBusy(true);setMessage("");setRows(null);
  try{
   if(row){
    const body={rootId:row.root_id,revision:row.revision,expected:row.version,reason,enabled:!row.enabled,
     ...(!row.enabled?{startMs:Date.now(),endMs:null}:{})};
    const saved=await fetch(url,{method:"POST",headers:{"content-type":"application/json","idempotency-key":crypto.randomUUID()},body:JSON.stringify(body)});
    if(!saved.ok)throw new Error();
   }
   const result=await fetch(url,{cache:"no-store"});
   if(!result.ok)throw new Error();
   const data:Row[]=(await result.json()).data;
   if(!Array.isArray(data))throw new Error();
   if(row&&!data.some(x=>x.root_id===row.root_id&&x.version===row.version+1&&x.enabled===Number(!row.enabled)))throw new Error();
   setRows(data);
   if(row)setMessage((row.enabled?"Đã đóng ":"Đã mở ")+row.name+".");
  }catch{setMessage("Chưa xác minh được trạng thái. Tải lại danh sách để kiểm tra quyền và hoạt động.");}
  finally{setBusy(false);}
 }
 return <section className={bo.page}>
  <h1>Sky Garden · {name}</h1>
  <BoActionButton type="button" disabled={busy} onClick={()=>void refresh()}>{busy?"Đang kiểm tra…":"Tải danh sách"}</BoActionButton>
  <p role="status">{message}</p>
  {rows?.length===0&&<p>Chưa có hoạt động được xuất bản.</p>}
  {rows?.map(row=><form className={bo.panel} key={row.root_id} onSubmit={event=>{
   event.preventDefault();
   const reason=String(new FormData(event.currentTarget).get("reason")??"").trim();
   if(!reason){setMessage("Vui lòng nhập lý do.");return;}
   void refresh(row,reason);
  }}>
   <h2>{row.name}</h2>
   <p>{row.enabled?(row.end_ms?"Kết thúc lúc "+formatPinoDateTime(new Date(row.end_ms).toISOString()):"Đang mở đến khi đóng thủ công"):row.version?"Đã đóng":"Chưa mở"}</p>
   {row.enabled||row.published?<><label className={bo.field}>Lý do
    <input name="reason" required maxLength={1000} disabled={busy}/>
   </label>
   <BoActionButton type="submit" disabled={busy}>{row.enabled?"Đóng hoạt động":"Mở đến khi đóng thủ công"}</BoActionButton></>:<p>Đã ngừng xuất bản.</p>}
  </form>)}
 </section>;
}
