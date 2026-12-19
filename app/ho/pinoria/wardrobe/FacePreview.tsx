"use client";
import {useEffect, useState} from "react";
import styles from "./FacePreview.module.css";

type Picture = {input:File|string; url:string; width:number; height:number};
function usePicture(input:File|string|null) {
  const [result,setResult]=useState<Picture|null>(null);
  useEffect(()=>{
    if(!input){setResult(null);return;}
    let active=true;
    const url=typeof input==="string"?input:URL.createObjectURL(input);
    const img=new Image();
    img.src=url;
    void img.decode().then(()=>{
      if(active)setResult({input,url,width:img.naturalWidth,height:img.naturalHeight});
    },()=>{if(active)setResult({input,url,width:0,height:0});});
    return ()=>{active=false;if(typeof input!=="string")URL.revokeObjectURL(url);};
  },[input]);
  return result?.input===input?result:null;
}

export function FacePreview({base,eye,onEye,disabled=false}:{
  base:File|string|null;eye:File|null;onEye:(file:File|null)=>void;disabled?:boolean;
}){
  const open=usePicture(base), closed=usePicture(eye);
  const [error,setError]=useState("");
  const [mode,setMode]=useState("Mở mắt");
  const [blink,setBlink]=useState(false);
  const issue=open?.width===0?"Không đọc được ảnh mặc định.":closed?.width===0?"Không đọc được ảnh nhắm mắt.":
    open&&closed&&(open.width!==closed.width||open.height!==closed.height)?"Hai ảnh phải có cùng kích thước.":"";
  const ready=Boolean(open&&closed&&!issue);
  useEffect(()=>{
    if(!ready||mode!=="Tự động")return;
    let timer:number;
    const wait=()=>{timer=window.setTimeout(()=>close(Math.random()<0.5),3000+Math.random()*2000);};
    const close=(twice:boolean)=>{
      setBlink(true);
      timer=window.setTimeout(()=>{
        setBlink(false);
        if(twice)timer=window.setTimeout(()=>close(false),130);
        else wait();
      },150+Math.random()*150);
    };
    wait();
    return ()=>window.clearTimeout(timer);
  },[ready,mode,base,eye]);
  const showClosed=ready&&(mode==="Nhắm mắt"||(mode==="Tự động"&&blink));
  return <section className={styles.panel} aria-label="Close Eye">
    <strong>Close Eye</strong>
    <small>Ảnh nhắm mắt dùng chung vị trí và tỉ lệ với ảnh mặc định.</small>
    <label>Ảnh nhắm mắt · Không bắt buộc
      <input className={styles.fileInput} type="file" accept="image/png,image/webp" disabled={disabled} onChange={event=>{
        const file=event.target.files?.[0];event.target.value="";
        if(!file)return;
        if(!["image/png","image/webp"].includes(file.type)||!file.size||file.size>10485760){
          setError("Chọn ảnh PNG hoặc WebP tối đa 10 MB.");return;
        }
        setError("");setBlink(false);onEye(file);setMode("Nhắm mắt");
      }}/>
    </label>
    {eye&&<div>{eye.name} <button type="button" disabled={disabled} className="secondary-btn" onClick={()=>{
      setError("");setMode("Mở mắt");setBlink(false);onEye(null);
    }}>Xóa ảnh</button></div>}
    {!base&&<small>Chọn ảnh mặc định để xem trước.</small>}
    {(error||issue)&&<span role="alert">{error||issue}</span>}
    {!!open?.width&&<div className={styles.stage}>
      <span aria-hidden="true"/><img className={styles.previewImage} alt={showClosed?"Nhắm mắt":"Mở mắt"} src={showClosed?closed?.url:open.url}/><span aria-hidden="true"/>
    </div>}
    <div className={styles.actions+" ho-pi-base-controls"} role="group" aria-label="Xem trước">
      {["Mở mắt","Nhắm mắt","Tự động"].map(label=><button key={label} type="button"
       disabled={!ready&&label!=="Mở mắt"} aria-pressed={(ready?mode:"Mở mắt")===label}
       className={(ready?mode:"Mở mắt")===label?"primary-btn":"secondary-btn"}
       onClick={()=>{setBlink(false);setMode(label);}}>{label}</button>)}
    </div>
    <small>Chỉ xem trước trên thiết bị này. Ảnh chưa được lưu.</small>
  </section>;
}
