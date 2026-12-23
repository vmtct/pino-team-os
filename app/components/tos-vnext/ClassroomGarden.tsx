"use client";

import {useState} from "react";
import {GardenReplacementDialog} from "./GardenReplacementDialog";
import styles from "./classroom.module.css";

type Seed={itemId:string;name:string;revision:number;quantity:number};
type Plant={canHarvest:boolean;slot:string;id:string;locked:boolean;seed:string};
type Assignment={lane:number;expertId:string};
type Garden={team:{unlocked:number[];experts:{id:string;name:string}[];formation:{version:number;lanes:Assignment[]}}|null;potStock:Seed[];pots:Record<string,{itemId:string;revision:number}>;emptySlots:string[];selfId:string;worldInstanceId:string;version:number;worldVersion:number;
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
    if(garden&&(data.selfId!==garden.selfId||data.worldInstanceId!==garden.worldInstanceId))throw new Error("Garden scope changed");
    return data;
  }
  async function open(){
    if(busy)return;
    setBusy(true);
    setChoice(null);
    setGarden(null);
    setMessage("");
    try{setGarden(await snapshot());}
    catch{setMessage("Chưa mở được vườn. Hãy kiểm tra ca và hoạt động của lớp.");}
    finally{setBusy(false);}
  }
  const activity=garden?.windows.find(w=>w.actions.includes("replace"));
  const team=garden?.team;
  const formationWindow=garden?.windows.find(w=>w.actions.includes("formation"));
  async function arrange(form:FormData){
    if(!garden||!team||!formationWindow||busy)return;
    const desired=team.unlocked.map(lane=>({lane,expertId:String(form.get("lane-"+lane)??"")})).filter(x=>x.expertId);
    if(new Set(desired.map(x=>x.expertId)).size!==desired.length){
      setMessage("Mỗi chuyên gia chỉ được phụ trách một luống.");return;
    }
    const matches=(rows:Assignment[])=>rows.length===desired.length&&desired.every(d=>
      rows.some(r=>r.lane===d.lane&&r.expertId===d.expertId));
    if(matches(team.formation.lanes)){setMessage("Đội hình chưa thay đổi.");return;}
    setBusy(true);setMessage("");
    try{
      await post("learners/"+encodeURIComponent(garden.selfId)+"/worlds/"+encodeURIComponent(garden.worldInstanceId)+"/execute",{
        kind:"formation",desired,expectedFormation:team.formation.version,windowId:formationWindow.windowId,
        version:garden.version,worldVersion:garden.worldVersion,reason:"Sắp xếp chuyên gia trong lớp"
      },crypto.randomUUID());
      const next=await snapshot();
      if(next.worldInstanceId!==garden.worldInstanceId||next.version!==garden.version+1||
        next.team?.formation.version!==team.formation.version+1||!matches(next.team.formation.lanes))throw new Error("Refresh required");
      setGarden(next);setMessage("Đã lưu đội hình chuyên gia.");
    }catch{
      setGarden(null);setMessage("Chưa xác minh được đội hình. Hãy mở lại vườn để kiểm tra.");
    }finally{setBusy(false);}
  }
  const potWindow=garden?.windows.find(w=>w.actions.includes("pot"));
  async function equip(slot:string,pot:Seed|null){
    if(!garden||!potWindow||busy)return;
    setBusy(true);
    setMessage("");
    try{
      await post("learners/"+encodeURIComponent(garden.selfId)+"/worlds/"+encodeURIComponent(garden.worldInstanceId)+"/execute",{
        kind:"pot",slot,potId:pot?.itemId??null,revision:pot?.revision??null,windowId:potWindow.windowId,
        version:garden.version,worldVersion:garden.worldVersion,reason:"Chỉnh chậu trong lớp"
      },crypto.randomUUID());
      const next=await snapshot();
      if(next.worldInstanceId!==garden.worldInstanceId||next.version!==garden.version+1||
        !next.windows.some(w=>w.actions.includes("pot"))||next.pots[slot]?.itemId!==pot?.itemId||
        (pot&&(next.potStock.find(s=>s.itemId===pot.itemId)?.quantity??0)!==pot.quantity-1))throw new Error("Refresh required");
      setGarden(next);
      setMessage((pot?"Đã đặt chậu ở ô ":"Đã tháo chậu ở ô ")+slot+".");
    }catch{
      setGarden(null);
      setMessage("Chưa xác minh được chậu. Hãy mở lại vườn để kiểm tra.");
    }finally{setBusy(false);}
  }
  const swapWindow=garden?.windows.find(w=>w.actions.includes("swap"));
  const movable=garden?.placements.filter(p=>!p.locked)??[];
  const destinations=[...movable.map(p=>p.slot),...(garden?.emptySlots??[])].sort();
  async function swap(source:Plant,to:string){
    if(!garden||!swapWindow||busy||source.locked||to===source.slot||!destinations.includes(to))return;
    const other=garden.placements.find(p=>p.slot===to);
    setBusy(true);
    setMessage("");
    try{
      await post("learners/"+encodeURIComponent(garden.selfId)+"/worlds/"+encodeURIComponent(garden.worldInstanceId)+"/execute",{
        kind:"swap",slot:source.slot,to,windowId:swapWindow.windowId,version:garden.version,
        worldVersion:garden.worldVersion,reason:"Đổi vị trí cây"
      },crypto.randomUUID());
      const next=await snapshot();
      if(next.worldInstanceId!==garden.worldInstanceId||next.version!==garden.version+1||
        next.placements.find(p=>p.slot===to)?.id!==source.id||
        next.placements.find(p=>p.slot===source.slot)?.id!==other?.id||
        (!other&&!next.emptySlots.includes(source.slot)))throw new Error("Refresh required");
      setGarden(next);
      setMessage(other?"Đã đổi cây giữa ô "+source.slot+" và "+to+".":"Đã chuyển cây sang ô "+to+".");
    }catch{
      setGarden(null);
      setMessage("Chưa xác minh được vị trí mới. Hãy mở lại vườn để kiểm tra.");
    }finally{setBusy(false);}
  }
  const plantWindow=garden?.windows.find(w=>w.actions.includes("plant"));
  async function plantSeed(slot:string,seed:Seed){
    if(!garden||!plantWindow||busy||!garden.emptySlots.includes(slot))return;
    setBusy(true);
    setMessage("");
    try{
      await post("learners/"+encodeURIComponent(garden.selfId)+"/worlds/"+encodeURIComponent(garden.worldInstanceId)+"/execute",{
        kind:"plant",slot,seed:seed.itemId,revision:seed.revision,windowId:plantWindow.windowId,
        version:garden.version,worldVersion:garden.worldVersion,reason:"Trồng cây trong lớp"
      },crypto.randomUUID());
      const next=await snapshot();
      if(next.worldInstanceId!==garden.worldInstanceId||next.version!==garden.version+1||
        !next.placements.some(p=>p.slot===slot&&p.seed===seed.itemId)||next.emptySlots.includes(slot)||
        (next.seeds.find(s=>s.itemId===seed.itemId)?.quantity??0)!==seed.quantity-1)throw new Error("Refresh required");
      setGarden(next);
      setMessage("Đã trồng "+seed.name+" ở ô "+slot+".");
    }catch{
      setGarden(null);
      setMessage("Chưa xác minh được kết quả trồng cây. Hãy mở lại vườn để kiểm tra.");
    }finally{setBusy(false);}
  }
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
    if(busy||!garden||!choice||!activity)throw new Error("Selection expired");
    setBusy(true);
    const {plant,seed}=choice;
    try{
      await post("learners/"+encodeURIComponent(garden.selfId)+"/worlds/"+encodeURIComponent(garden.worldInstanceId)+"/execute",{
        kind:"replace",slot:plant.slot,seed:seed.itemId,revision:seed.revision,windowId:activity.windowId,
        version:garden.version,worldVersion:garden.worldVersion,reason:"Thay cây trong lớp",...consent
      },crypto.randomUUID());
      const next=await snapshot();
      const updated=next.placements.find(p=>p.slot===plant.slot);
      if(next.worldInstanceId!==garden.worldInstanceId||next.version!==garden.version+1||!updated||updated.id===plant.id||updated.seed!==seed.itemId||
        (next.seeds.find(s=>s.itemId===seed.itemId)?.quantity??0)!==seed.quantity-1)throw new Error("Refresh required");
      setChoice(null);
      setGarden(next);
      setMessage("Đã thay cây ở ô "+plant.slot+".");
    }catch(error){
      setGarden(null);
      setChoice(null);
      setMessage("Chưa xác minh được kết quả thay cây. Hãy mở lại vườn để kiểm tra.");
      throw error;
    }finally{setBusy(false);}
  }
  return <section aria-label={"Sky Garden của "+name}>
    <button type="button" disabled={busy} aria-expanded={!!garden} onClick={garden?()=>{setGarden(null);setMessage("");}:open}>
      {busy?"Đang xử lý…":garden?"Đóng vườn":"Sky Garden"}
    </button>
    <p role="status">{message}</p>
    {garden&&<button type="button" disabled={busy} onClick={open}>Làm mới</button>}
    {garden&&plantWindow&&(!garden.emptySlots?.length?<p>Không có ô trống đã mở.</p>:
      !garden.seeds.length?<p>Đã hết hạt giống.</p>:
      <form key={garden.version} onSubmit={event=>{
        event.preventDefault();
        const form=new FormData(event.currentTarget);
        const seed=garden.seeds.find(s=>s.itemId===form.get("seed"));
        if(seed)void plantSeed(String(form.get("slot")),seed);
      }}>
        <fieldset disabled={busy}>
          <legend>Trồng cây</legend>
          <label>Ô trống <select required name="slot" defaultValue="">
            <option disabled value="">Chọn ô</option>
            {garden.emptySlots.map(slot=><option key={slot} value={slot}>{slot}</option>)}
          </select></label>
          <label>Hạt giống <select required name="seed" defaultValue="">
            <option disabled value="">Chọn hạt giống</option>
            {garden.seeds.map(s=><option key={s.itemId} value={s.itemId}>{s.name} · còn {s.quantity}</option>)}
          </select></label>
          <button type="submit">Trồng 1 hạt</button>
        </fieldset>
      </form>)}
    {garden&&team&&formationWindow&&<details key={"team-"+garden.version}>
      <summary>Đội hình chuyên gia</summary>
      {!team.unlocked.length?<p>Chưa mở luống cho chuyên gia.</p>:
        <form onSubmit={event=>{event.preventDefault();void arrange(new FormData(event.currentTarget));}}>
          <fieldset disabled={busy}>
            <legend>Mỗi chuyên gia phụ trách tối đa một luống</legend>
            {team.unlocked.map(lane=>{
              const id=team.formation.lanes.find(row=>row.lane===lane)?.expertId??"";
              return <label key={lane}>Luống {lane} <select name={"lane-"+lane} defaultValue={id}>
                <option value="">Không phân công</option>
                {id&&!team.experts.some(e=>e.id===id)&&<option value={id}>Chuyên gia không còn khả dụng</option>}
                {team.experts.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}
              </select></label>;
            })}
            <button type="submit">Lưu đội hình</button>
          </fieldset>
        </form>}
    </details>}
    {garden&&potWindow&&[...(garden.emptySlots??[]),...movable.map(p=>p.slot)].sort().map(slot=>{
      const equipped=garden.pots?.[slot];
      const stock=garden.potStock?.filter(p=>p.itemId!==equipped?.itemId)??[];
      if(!equipped&&!stock.length)return null;
      return <details key={garden.version+"-pot-"+slot}>
        <summary>Ô {slot} · {equipped?"Đã đặt chậu":"Đặt chậu"}</summary>
        {stock.map(p=><button type="button" key={p.itemId} disabled={busy} onClick={()=>equip(slot,p)}>
          {equipped?"Đổi sang ":"Đặt "}{p.name} · còn {p.quantity}
        </button>)}
        {equipped&&<button type="button" disabled={busy} onClick={()=>equip(slot,null)}>Tháo chậu</button>}
      </details>;
    })}
    {garden&&swapWindow&&destinations.length>1&&movable.map(source=>
      <form key={source.id+"-"+garden.version} onSubmit={event=>{
        event.preventDefault();
        void swap(source,String(new FormData(event.currentTarget).get("to")));
      }}>
        <fieldset disabled={busy}>
          <legend>Chuyển cây từ ô {source.slot}</legend>
          <label>Ô đích <select name="to" required defaultValue="">
            <option value="" disabled>Chọn ô</option>
            {destinations.filter(slot=>slot!==source.slot).map(slot=>
              <option key={slot} value={slot}>{slot} · {garden.emptySlots.includes(slot)?"Ô trống":"Đổi chỗ hai cây"}</option>)}
          </select></label>
          <button type="submit">Đổi vị trí</button>
        </fieldset>
      </form>)}
    {garden&&(!activity&&!harvestWindow?(plantWindow||swapWindow||potWindow||formationWindow?null:<p>Chưa có thao tác khả dụng.</p>):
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
