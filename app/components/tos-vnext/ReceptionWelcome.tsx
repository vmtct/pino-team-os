"use client";
import {useRef, useState} from "react";
import {AppSheet, TosVNextButton} from "../tos-ds";
import styles from "./reception-house.module.css";
import css from "./ReceptionWelcome.module.css";

type Match = {kind:"found"; masked:string; token:string} | {kind:"new"} | {kind:"ambiguous"};
export type WelcomePort = {
  active: boolean;
  lookup: (phone:string, consent:true)=>Promise<Match>;
  receive: (input:{phone:string; name?:string; token?:string; interest:string; consent:true; requestId:string})=>Promise<void>;
};

export function ReceptionWelcome({port}:{port:WelcomePort}) {
  const [open,setOpen]=useState(false);
  if(!port.active) return null;
  return <>
    <button type="button" className={css.entry} onClick={()=>setOpen(true)}>
      <span><strong>Đón khách tư vấn</strong><small>Tra cứu hoặc ghi nhận nhu cầu</small></span><span aria-hidden>→</span>
    </button>
    {open && <WelcomeSheet port={port} close={()=>setOpen(false)}/>}
  </>;
}

function WelcomeSheet({port,close}:{port:WelcomePort;close:()=>void}) {
  const [phone,setPhone]=useState("");
  const [name,setName]=useState("");
  const [interest,setInterest]=useState("");
  const [consent,setConsent]=useState(false);
  const [match,setMatch]=useState<Match>();
  const [confirmed,setConfirmed]=useState(false);
  const [done,setDone]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const lock=useRef(false);
  const pending=useRef<Parameters<WelcomePort["receive"]>[0]|null>(null);
  const number=phone.replace(/[ .-]/g,"");
  async function submit(){
    if(lock.current||!port.active||!consent||done||match?.kind==="ambiguous")return;
    lock.current=true;setBusy(true);setError("");
    try{
      if(!match){setMatch(await port.lookup(number,consent));return;}
      if(!pending.current)pending.current={phone:number,interest,consent:true,requestId:crypto.randomUUID(),
        ...(match.kind==="found"?{token:match.token}:{name:name.trim()})};
      await port.receive(pending.current);
      setDone(true);
    }catch{setError(match?"Chưa xác nhận kết quả. Thử lại cùng lượt này.":"Chưa tra cứu được. Vui lòng thử lại.");}
    finally{lock.current=false;setBusy(false);}
  }
  const blocked=busy||!consent||!/^0[35789][0-9]{8}$/.test(number)||
    (!!match&&(!interest||(match.kind==="new"?!name.trim():!confirmed)));
  return <AppSheet title="Đón khách tư vấn" onClose={()=>{if(!lock.current)close();}}>
    <div className={css.form}>
      {done?<><strong role="status">Đã ghi nhận khách đến</strong>
        <p className={styles.help}>Mời khách gặp Trạm trưởng để tư vấn. Chưa tạo lượt check-in House.</p>
        <TosVNextButton type="button" onClick={close}>Hoàn tất</TosVNextButton></>:
      <form className={css.form} onSubmit={e=>{e.preventDefault();if(!blocked)void submit();}}>
        {!match?<><label>Số điện thoại liên hệ<input type="tel" inputMode="tel" autoComplete="off" placeholder="Nhập số điện thoại" value={phone} maxLength={15} disabled={busy} onChange={e=>setPhone(e.target.value)}/></label>
          <label className={css.check}><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>Khách đồng ý cho PINO tra cứu và liên hệ tư vấn.</label></>:
        <>
          <div className={styles.summary}>•••• ••• {number.slice(-3)}<button type="button" className={styles.refresh} disabled={busy||!!pending.current} onClick={()=>{setMatch(undefined);setPhone("");setName("");setConsent(false);setConfirmed(false);setInterest("");setError("");}}>Đổi số</button></div>
          {match.kind==="ambiguous"?<p role="alert">Có nhiều hồ sơ phù hợp. Mời Trạm trưởng xác minh trước khi tiếp tục.</p>:
          <fieldset className={css.form} disabled={busy||!!pending.current}>
            {match.kind==="found"?<label className={css.check}><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Khách xác nhận đúng hồ sơ {match.masked}</label>:
              <label>Tên người liên hệ<input autoComplete="off" placeholder="Tên khách muốn được gọi" maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>}
            <label>Nhu cầu<select value={interest} onChange={e=>setInterest(e.target.value)}>
              <option value="">Chọn nhu cầu</option><option value="TRIAL">Trải nghiệm</option><option value="ADVICE">Tư vấn chương trình</option><option value="GENERAL">Tìm hiểu thêm</option>
            </select></label>
          </fieldset>}
        </>}
        {error&&<p role="alert">{error}</p>}
        {match?.kind!=="ambiguous"&&<TosVNextButton type="submit" disabled={blocked}>{busy?"Đang xử lý…":!match?"Tra cứu":error?"Thử lại":"Ghi nhận khách đến"}</TosVNextButton>}
      </form>}
    </div>
  </AppSheet>;
}
