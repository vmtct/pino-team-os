"use client";
/** PAP-2488: native property rows, explicit local synthetic corrections. */
import {useState,type ReactNode} from "react";
import Image from "next/image";
import {BoProperties} from "@/app/bo/components/BoProperties";
import {VIETNAM_REGISTRATION_BANKS} from "@/lib/vietnam-registration-banks";
import {STAFF_GENDER_OPTIONS,staffGenderLabel} from "@/lib/staff-registration-gender";
import {formatPinoDateTime,formatPinoDateOnly} from "@/lib/pino-datetime";
import type {DossierField,DossierFields,DossierPhoto,DossierSnapshot,StaffDossierInlineM1Fixture} from "./staff-dossier-inline-m1-fixture";
import styles from "./staff-dossier-inline.module.css";
const labels:Record<DossierField,string>={legalName:"Họ và tên theo CCCD",email:"Email cá nhân",mobile:"Số điện thoại",dateOfBirth:"Ngày sinh",gender:"Giới tính",currentAddress:"Địa chỉ hiện tại",governmentIdNumber:"Số CCCD",governmentIdFront:"CCCD · Mặt trước",governmentIdBack:"CCCD · Mặt sau",bankName:"Ngân hàng",bankAccountNumber:"Số tài khoản",bankAccountHolder:"Tên chủ tài khoản",bankBranch:"Chi nhánh"};
const personal=["legalName","email","mobile","dateOfBirth","gender","currentAddress"] as const;
const documents=["governmentIdNumber","governmentIdFront","governmentIdBack"] as const;
const bank=["bankName","bankAccountNumber","bankAccountHolder","bankBranch"] as const;
function photo(v:unknown):v is DossierPhoto{return !!v&&typeof v==="object"&&"src" in v&&"fileName" in v;}
function valueLabel(field:DossierField,fields:DossierFields):ReactNode{
 const v=fields[field];
 if(photo(v))return <span className={styles.photo}><Image className={styles.photoImage} unoptimized src={v.src} width={240} height={150} alt={labels[field]}/><small>{v.fileName}</small></span>;
 if(field==="gender")return staffGenderLabel(fields.gender);
 if(field==="dateOfBirth")return formatPinoDateOnly(fields.dateOfBirth);
 return v??"—";
}
function readPhoto(file:File):Promise<DossierPhoto>{
 if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size<=0||file.size>5*1024*1024)return Promise.reject(Error("Chọn JPG, PNG hoặc WEBP, tối đa 5 MB"));
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==="string"?resolve({fileName:file.name,src:reader.result}):reject(Error("Không đọc được ảnh"));reader.onerror=()=>reject(Error("Không đọc được ảnh"));reader.readAsDataURL(file);});
}
export function StaffDossierInlineSection({fixture,centerId,recordId,onSaved}:{fixture:StaffDossierInlineM1Fixture;centerId:string;recordId:string;onSaved?:(snapshot:DossierSnapshot)=>void}){
 const [row,setRow]=useState(()=>fixture.read(centerId,recordId));
 const [editing,setEditing]=useState<DossierField|null>(null),[draft,setDraft]=useState<unknown>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 function begin(field:DossierField){setEditing(field);setDraft(row.current[field]);setError("");}
 function cancel(){setEditing(null);setDraft(null);setError("");}
 function save(field:DossierField){try{const next=fixture.edit(centerId,recordId,row.version,field,draft);setRow(next);cancel();onSaved?.(next);}catch(e){setError(e instanceof Error?e.message:"Không thể lưu");}}
 async function choosePhoto(file:File|undefined){if(!file)return;setBusy(true);setError("");try{setDraft(await readPhoto(file));}catch(e){setError(e instanceof Error?e.message:"Không đọc được ảnh");}finally{setBusy(false);}}
 function control(field:DossierField){
  if(editing!==field)return <button type="button" className={"property-control "+styles.fieldValue} aria-label={"Sửa "+labels[field]} onClick={()=>begin(field)} disabled={editing!==null}>{valueLabel(field,row.current)}<span aria-hidden="true" className="pencil">✎</span></button>;
  const value=typeof draft==="string"?draft:"",change=(v:unknown)=>{setDraft(v);setError("");};
  let input:ReactNode;
  if(field==="governmentIdFront"||field==="governmentIdBack")input=<><input className={"edit-input "+styles.input} type="file" accept="image/jpeg,image/png,image/webp" aria-label={labels[field]} onChange={e=>void choosePhoto(e.target.files?.[0])} disabled={busy}/>{photo(draft)&&<span className={styles.photo}><Image className={styles.photoImage} unoptimized src={draft.src} width={240} height={150} alt={"Ảnh xem trước "+labels[field]}/><small>{draft.fileName}</small></span>}</>;
  else if(field==="gender")input=<select className={"edit-input "+styles.input} aria-label={labels[field]} value={value} onChange={e=>change(e.target.value||null)}><option value="">Chưa cung cấp</option>{STAFF_GENDER_OPTIONS.map(v=><option key={v.value} value={v.value}>{v.label}</option>)}</select>;
  else if(field==="bankName")input=<select className={"edit-input "+styles.input} aria-label={labels[field]} value={value} onChange={e=>change(e.target.value)}>{VIETNAM_REGISTRATION_BANKS.map(v=><option key={v.bin} value={v.name}>{v.label}</option>)}</select>;
  else if(field==="currentAddress")input=<textarea className={"edit-input "+styles.input} aria-label={labels[field]} value={value} maxLength={500} rows={3} onChange={e=>change(e.target.value)}/>;
  else input=<input className={"edit-input "+styles.input} aria-label={labels[field]} type={field==="dateOfBirth"?"date":field==="email"?"email":field==="mobile"?"tel":"text"} inputMode={field==="governmentIdNumber"||field==="bankAccountNumber"?"numeric":undefined} value={value} onChange={e=>change(e.target.value)}/>;
  return <div className={styles.editor}>{input}<div className={styles.actions}><button type="button" className="primary-btn" disabled={busy} onClick={()=>save(field)}>Lưu</button><button type="button" className="secondary-btn" disabled={busy} onClick={cancel}>Hủy</button></div>{error&&<p role="alert">{error}</p>}</div>;
 }
 const propsFor=(fields:readonly DossierField[],original=false)=>fields.map(key=>({key,label:labels[key],value:original?valueLabel(key,row.original):control(key)}));
 return <section className="v24-prop-section" aria-label="Hồ sơ đăng ký" data-staff-dossier-inline>
  <div className="v24-section-heading"><h4>Hồ sơ đăng ký</h4></div>
  <BoProperties authority items={[{key:"center",label:"Cơ sở đăng ký",value:row.centerName},{key:"submittedAt",label:"Ngày gửi",value:formatPinoDateTime(row.submittedAt)},{key:"consent",label:"Xác nhận thông tin và đồng ý sử dụng",value:"Đã xác nhận"},{key:"registrationId",label:"Hồ sơ gốc",value:row.registrationId}]}/>
  <div className="v24-section-heading"><h4>Thông tin cá nhân</h4></div><BoProperties authority items={propsFor(personal)}/>
  <div className="v24-section-heading"><h4>Xác minh CCCD</h4></div><BoProperties authority items={propsFor(documents)}/>
  <div className="v24-section-heading"><h4>Thông tin nhận lương</h4></div><BoProperties authority items={propsFor(bank)}/>
  <details className={"property-section "+styles.history}><summary>Thông tin gốc đã submit · Lịch sử chỉnh sửa ({row.changes.length})</summary>
   <BoProperties authority items={propsFor([...personal,...documents,...bank],true)}/>
   {row.changes.length===0?<p>Chưa có chỉnh sửa.</p>:<BoProperties authority items={row.changes.map(change=>({key:String(change.version),label:labels[change.field],value:change.actor+" · "+formatPinoDateTime(change.at)}))}/>}
  </details>
  <p className="settings-hint">Dữ liệu mẫu M1 · Chỉnh sửa không lưu vào hệ thống. Bản đăng ký gốc và xác nhận của Staff không thay đổi.</p>
 </section>;
}
