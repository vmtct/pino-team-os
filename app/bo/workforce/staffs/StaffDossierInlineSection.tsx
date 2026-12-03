"use client";
/** PAP-2488: native property rows, explicit local synthetic corrections. */
import {useEffect,useRef,useState,type ReactNode} from "react";
import Image from "next/image";
import {BoProperties} from "@/app/bo/components/BoProperties";
import {StaffCurrentBankFields} from "./StaffCurrentBankFields";
import {normalizeStaffBankValue,STAFF_BANK_FIELDS} from "@/lib/staff-current-bank-contract";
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
type SaveDossierField=(field:DossierField,value:unknown,version:number)=>string;
function DirectDossierField({field,row,onSave}:{field:DossierField;row:DossierSnapshot;onSave:SaveDossierField}){
 const original=row.current[field],text=typeof original==="string"?original:"";
 const [draft,setDraft]=useState({source:text,value:text}),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const cancelled=useRef(false),active=useRef(true);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 const value=draft.source===text?draft.value:text;
 function commit(next:unknown,version=row.version){
  const result=onSave(field,next,version);
  setError(result);
  if(!result)setDraft({source:typeof next==="string"?next:"",value:typeof next==="string"?next:""});
 }
 async function choosePhoto(file:File|undefined){
  if(!file)return;
  const version=row.version;
  setBusy(true);setError("");
  try{const next=await readPhoto(file);if(active.current)commit(next,version);}
  catch(e){if(active.current)setError(e instanceof Error?e.message:"Không đọc được ảnh");}
  finally{if(active.current)setBusy(false);}
 }
 const direct={className:"pds-direct-field","data-pds-appearance":"underline","aria-label":labels[field],"aria-invalid":Boolean(error)||undefined,disabled:busy};
 let input:ReactNode;
 if(field==="governmentIdFront"||field==="governmentIdBack")input=<>{valueLabel(field,row.current)}<input {...direct} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";void choosePhoto(file);}}/></>;
 else if(field==="gender")input=<select {...direct} value={text} onChange={e=>commit(e.target.value||null)}><option value="">Chưa cung cấp</option>{STAFF_GENDER_OPTIONS.map(v=><option key={v.value} value={v.value}>{v.label}</option>)}</select>;
 else if(field==="bankName")input=<select {...direct} value={text} onChange={e=>commit(e.target.value)}>{VIETNAM_REGISTRATION_BANKS.map(v=><option key={v.bin} value={v.name}>{v.label}</option>)}</select>;
 else input=<input {...direct} type={field==="dateOfBirth"?"date":field==="email"?"email":field==="mobile"?"tel":"text"} inputMode={field==="governmentIdNumber"||field==="bankAccountNumber"?"numeric":undefined} maxLength={field==="currentAddress"?500:undefined} value={value}
  onChange={e=>{setDraft({source:text,value:e.target.value});setError("");}}
  onBlur={()=>{if(cancelled.current){cancelled.current=false;return;}if(value!==text)commit(value);}}
  onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();e.currentTarget.blur();}else if(e.key==="Escape"){e.preventDefault();e.stopPropagation();cancelled.current=true;setDraft({source:text,value:text});setError("");e.currentTarget.blur();}}}/>;
 return <div className={styles.editor} data-tdd-direct-field={field} data-pino-ds="bo">{input}{busy&&<span role="status">Đang đọc ảnh…</span>}{error&&<span role="alert" className="pds-field-error">{error}</span>}</div>;
}
export function StaffDossierInlineSection({fixture,centerId,recordId,onSaved,registrationCenterInHistory=false}:{fixture:StaffDossierInlineM1Fixture;centerId:string;recordId:string;onSaved?:(snapshot:DossierSnapshot)=>void;registrationCenterInHistory?:boolean}){
 const [row,setRow]=useState(()=>fixture.read(centerId,recordId));
 const current=useRef(row);
 function save(field:DossierField,value:unknown,version:number){
  try{
   const before=current.current;
   const next=fixture.edit(centerId,recordId,version,field,value);
   if(next.version!==before.version){current.current=next;setRow(next);onSaved?.(next);}
   return "";
  }catch(e){return e instanceof Error?e.message:"Không thể lưu";}
 }
 const control=(field:DossierField)=><DirectDossierField field={field} row={row} onSave={save}/>;
 const registrationCenter={key:"center",label:"Cơ sở đăng ký",value:row.centerName};
 const changedFields=[...personal,...documents,...bank].filter(field=>JSON.stringify(row.current[field])!==JSON.stringify(row.original[field]));
 const propsFor=(fields:readonly DossierField[],original=false)=>fields.map(key=>({key,label:labels[key],value:original?valueLabel(key,row.original):control(key)}));
 return <section className="v24-prop-section" aria-label="Hồ sơ đăng ký" data-staff-dossier-inline>
  <div className="v24-section-heading"><h4>Hồ sơ đăng ký</h4></div>
  <BoProperties authority items={[...(!registrationCenterInHistory?[registrationCenter]:[]),{key:"submittedAt",label:"Ngày gửi",value:formatPinoDateTime(row.submittedAt)},{key:"consent",label:"Xác nhận thông tin và đồng ý sử dụng",value:"Đã xác nhận"},{key:"registrationId",label:"Hồ sơ gốc",value:row.registrationId}]}/>
  <div className="v24-section-heading"><h4>Thông tin cá nhân</h4></div><BoProperties authority items={propsFor(personal)}/>
  <div className="v24-section-heading"><h4>Xác minh CCCD</h4></div><BoProperties authority items={propsFor(documents)}/>
  {row.status==="APPROVED"?<StaffCurrentBankFields recordKey={JSON.stringify([centerId,recordId,row.registrationId])} values={{bankName:row.current.bankName,bankAccountNumber:row.current.bankAccountNumber,bankAccountHolder:row.current.bankAccountHolder,bankBranch:row.current.bankBranch}} canEdit={key=>STAFF_BANK_FIELDS.some(field=>field===key)} onCommit={async(key,value,{signal})=>{const field=STAFF_BANK_FIELDS.find(item=>item===key);if(!field||signal.aborted)return {status:"denied"};let normalized:string|null;try{normalized=normalizeStaffBankValue(field,value);}catch{return {status:"error"};}if(current.current.version!==row.version)return {status:"conflict"};const failure=save(field,normalized,row.version);return failure?{status:"error"}:{status:"saved",value:normalized};}}/>:<><div className="v24-section-heading"><h4>Thông tin nhận lương</h4></div><BoProperties authority items={propsFor(bank)}/></>}
  <details className={"property-section "+styles.history}><summary>Thông tin gốc đã submit · Lịch sử chỉnh sửa ({row.changes.length})</summary>
   <BoProperties authority items={[...(registrationCenterInHistory?[registrationCenter]:[]),...propsFor(changedFields,true)]}/>
   {changedFields.length===0&&<p>Thông tin hiện tại trùng với bản đăng ký gốc.</p>}
   {row.changes.length===0?<p>Chưa có chỉnh sửa.</p>:<BoProperties authority items={row.changes.map(change=>({key:String(change.version),label:labels[change.field],value:change.actor+" · "+formatPinoDateTime(change.at)}))}/>}
  </details>
  <p className="settings-hint">Dữ liệu mẫu M1 · Chỉnh sửa không lưu vào hệ thống. Bản đăng ký gốc và xác nhận của Staff không thay đổi.</p>
 </section>;
}
