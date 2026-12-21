"use client";

import {useState} from "react";
import {GardenReplacementDialog} from "./GardenReplacementDialog";
import styles from "./classroom.module.css";

type Seed={itemId:string;name:string;revision:number;quantity:number};
type Plant={canHarvest:boolean;slot:string;id:string;locked:boolean;seed:string};
type Garden={selfId:string;worldInstanceId:string;version:number;worldVersion:number;
  windows:{windowId:string;actions:string[]}[];placements:Plant[];seeds:Seed[]};
type Props={studentId:string;name:string;centerId:string;runningClassId:string;teachingContextKey:string};

export function ClassroomGarden({studentId,name,...scope}:Props){
  const [garden,setGarden]=useState<Garden|null>(null);
  const [choice,setChoice]=useState<{plant:Plant;seed:Seed}|null>(null);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  if(typeof window==="undefined"||window.location.origin!=="https://tos.staging.pinohouse.art")return null;

  async function post(path:string,body:object,key?:string){
    const response=await fetch("/api/tos-learning/pinoria/garden/"+path,{
      method:"POST",cache:"no-store",headers:{"content-type":"application/json",...(key?{"idempotency-key":key}:{})},
      body:JSON.stringify({...scope,...body})
    });
    if(!response.ok)throw new Error("Garden unavailable");
    return (await response.json()).data;
  }
  async function snapshot():Promise<Garden>{
    const data:Garden=await post("students/"+encodeURIComponent(studentId)+"/snapshot",{});
    if(!Array.isArray(data?.placements)||!Array.isArray(data.windows)||!Array.isArray(data.seeds))throw new Error("Invalid snapshot");
    return data;
  }
  async function open(){
    setBusy(true);
    setMessage("");
    try{setGarden(await snapshot());}
    catch{setMessage("Chưa mở được vườn. Hãy kiểm tra ca và hoạt động của lớp.");}
    finally{setBusy(false);}
  }
  const activity=garden?.windows.find(w=>w.actions.includes("replace"));
  const harvestWindow=garden?.windows.find(w=>w.actions.includes("harvest"));
  async function harvest(plant:Plant){
    if(!garden||!harvestWindow||!plant.canHarvest||busy)return;
    setBusy(true);
    setMessage("");
    try{
      await post("learners/"+encodeURIComponent(garden.selfId)+"/worlds/"+encodeURIComponent(garden.worldInstanceId)+"/execute",{
        kind:"harvest",slot:plant.slot,windowId:harvestWindow.windowId,version:garden.version,
        worldVersion:garden.worldVersion,reason:"Thu hoạch trong lớp"
      },crypto.randomUUID());
      const next=await snapshot();
      if(next.worldInstanceId!==garden.worldInstanceId||next.version!==garden.version+1||
        next.placements.some(p=>p.slot===plant.slot))throw new Error("Refresh required");
      setGarden(next);
      setMessage("Đã thu hoạch ô "+plant.slot+".");
    }catch{
      setGarden(null);
      setMessage("Chưa xác minh được kết quả thu hoạch. Hãy mở lại vườn để kiểm tra.");
    }finally{setBusy(false);}
  }
  async function confirm(consent:{confirmLoss:true}){
    if(!garden||!choice||!activity)throw new Error("Selection expired");
    const {plant,seed}=choice;
    try{
      await post("learners/"+encodeURIComponent(garden.selfId)+"/worlds/"+encodeURIComponent(garden.worldInstanceId)+"/execute",{
        kind:"replace",slot:plant.slot,seed:seed.itemId,revision:seed.revision,windowId:activity.windowId,
        version:garden.version,worldVersion:garden.worldVersion,reason:"Thay cây trong lớp",...consent
      },crypto.randomUUID());
      const next=await snapshot();
      const updated=next.placements.find(p=>p.slot===plant.slot);
      if(next.worldInstanceId!==garden.worldInstanceId||next.version!==garden.version+1||!updated||updated.id===plant.id||updated.seed!==seed.itemId)throw new Error("Refresh required");
      setChoice(null);
      setGarden(next);
      setMessage("Đã thay cây ở ô "+plant.slot+".");
    }catch(error){setGarden(null);throw error;}
  }
  return <section aria-label={"Sky Garden của "+name}>
    <button type="button" disabled={busy} aria-expanded={!!garden} onClick={garden?()=>{setGarden(null);setMessage("");}:open}>
      {busy?"Đang xử lý…":garden?"Đóng vườn":"Sky Garden"}
    </button>
    <p role="status">{message}</p>
    {garden&&<button type="button" disabled={busy} onClick={open}>Làm mới</button>}
    {garden&&(!activity&&!harvestWindow?<p>Hoạt động hiện tại không cho phép thay cây hoặc thu hoạch.</p>:
      !garden.placements.length?<p>Vườn chưa có cây.</p>:
      garden.placements.map(plant=><div key={plant.id} className={styles.assignFooter}>
        <strong>Ô {plant.slot}</strong>
        {harvestWindow&&!plant.locked&&(plant.canHarvest?
          <button type="button" disabled={busy} onClick={()=>harvest(plant)}>Thu hoạch ô {plant.slot}</button>:
          <span>Chưa thể thu hoạch thủ công</span>)}
        {plant.locked?"Đang khóa":!activity?null:!garden.seeds.length?"Đã hết hạt giống":garden.seeds.map(seed=><button disabled={busy} type="button" key={seed.itemId} onClick={()=>setChoice({plant,seed})}>
          Thay bằng {seed.name} · còn {seed.quantity}
        </button>)}
      </div>))}
    {choice&&<GardenReplacementDialog learnerName={name} slot={choice.plant.slot} seedName={choice.seed.name}
      onCancel={()=>setChoice(null)} onConfirm={confirm}/>}
  </section>;
}
