"use client";

import { useEffect,useRef,useState } from "react";
import { PropertySections,type PropertyField,type PropertyValue,type PropertyCommitResult } from "@pino/design-system/react";
import { BoApiError } from "@/lib/bo-api-error";
import { normalizeStaffBankValue,STAFF_BANK_FIELDS,type StaffBankField,type StaffBankAvailable,type StaffBankSnapshot } from "@/lib/staff-current-bank-contract";
import { readNativeStaffBank,saveNativeStaffBank } from "@/lib/staff-current-bank-native";
import { VIETNAM_REGISTRATION_BANKS } from "@/lib/vietnam-registration-banks";
import { surfaceSession,type CenterSource,type SurfaceSession } from "@/lib/workspace-adapters/session";

type Props={actorId:string;staffMemberId:string;centerId:string;centerSource:CenterSource};
type Save=(field:string,value:PropertyValue,options:{signal:AbortSignal})=>Promise<PropertyCommitResult>;
type State={kind:"ready";snapshot:StaffBankSnapshot;editable:boolean}|{kind:"denied"}|{kind:"error"}|{kind:"unverified"};
const labels:Record<StaffBankField,string>={bankName:"Ng\u00e2n h\u00e0ng",bankAccountNumber:"S\u1ed1 t\u00e0i kho\u1ea3n",bankAccountHolder:"T\u00ean ch\u1ee7 t\u00e0i kho\u1ea3n",bankBranch:"Chi nh\u00e1nh"};
function bankFields():PropertyField[]{
  return STAFF_BANK_FIELDS.map(field=>{
    if(field!=="bankName")return {key:field,label:labels[field],type:"text"};
    const options=VIETNAM_REGISTRATION_BANKS.map(bank=>({value:bank.name,label:bank.label}));
    return {key:field,label:labels[field],type:"select",options};
  });
}
/** Current editable bank snapshot; never fall back to original evidence as a second current source. */
export function StaffCurrentBankLiveRead(props:Props){
  return <CurrentBank key={JSON.stringify([props.actorId,props.staffMemberId,props.centerId,props.centerSource])} {...props}/>;
}
function CurrentBank({actorId,staffMemberId,centerId,centerSource}:Props){
  const [state,setState]=useState<State|null>(null),[busyField,setBusyField]=useState<StaffBankField|null>(null);
  const busy=busyField!==null;
  const command=useRef<Save|null>(null);
  useEffect(()=>{
    const controller=new AbortController();let active=true,pending=false;
    let session:SurfaceSession|undefined,snapshot:StaffBankSnapshot|undefined;
    const selection=Object.freeze({staffMemberId,selectedCenterId:centerId});
    const isCurrentSelection=(candidate:typeof selection)=>active&&!controller.signal.aborted&&candidate.staffMemberId===staffMemberId&&candidate.selectedCenterId===centerId;
    const publish=(value:State)=>{if(active&&!controller.signal.aborted)setState(value);};
    const editable=()=>snapshot?.status==="AVAILABLE"&&session?.context.authorize("staff.record.update")===true;
    const errorState=(error:unknown,mutation=false):State=>error instanceof BoApiError&&[401,403,404].includes(error.status)?{kind:"denied"}:mutation?{kind:"unverified"}:{kind:"error"};
    async function load(){
      try{session=surfaceSession("BO",window.location.origin,fetch,{id:centerId,source:centerSource});
        snapshot=await readNativeStaffBank({session,actorId,selection,signal:controller.signal,isCurrentSelection});
        publish({kind:"ready",snapshot,editable:editable()});
      }catch(error){publish(errorState(error));session?.dispose();}
    }
    command.current=async(field,rawValue,{signal:editorSignal})=>{
      if(!active||controller.signal.aborted||editorSignal.aborted||pending||!session||snapshot?.status!=="AVAILABLE"||!editable())return {status:"denied"};
      const key=STAFF_BANK_FIELDS.find(candidate=>candidate===field);
      if(!key)return {status:"denied"};
      const before:StaffBankAvailable=snapshot,saveSession=session;
      let normalized:string|null;
      try{normalized=normalizeStaffBankValue(key,rawValue);}
      catch{return {status:"error"};}
      if(normalized===before.profile[key])return {status:"saved",value:normalized};
      pending=true;setBusyField(key);
      const signal=AbortSignal.any([controller.signal,editorSignal]);
      try{
        snapshot=await saveNativeStaffBank({session:saveSession,actorId,snapshot:before,field:key,rawValue:normalized,signal,isCurrentSelection});
        if(signal.aborted||!isCurrentSelection(selection))throw new Error("Unverified correction");
        publish({kind:"ready",snapshot,editable:editable()});
        return {status:"saved",value:snapshot.profile[key]};
      }catch(error){
        snapshot=undefined;saveSession.dispose();publish(errorState(error,true));
        return {status:error instanceof BoApiError&&[401,403,404].includes(error.status)?"denied":"conflict"};
      }finally{pending=false;if(active&&!controller.signal.aborted)setBusyField(null);}
    };
    void load();
    return()=>{active=false;command.current=null;controller.abort();session?.dispose();};
  },[actorId,staffMemberId,centerId,centerSource]);
  const available=state?.kind==="ready"&&state.snapshot.status==="AVAILABLE"?state.snapshot:null;
  return <section className="v24-prop-section" aria-label={"Th\u00f4ng tin ng\u00e2n h\u00e0ng hi\u1ec7n t\u1ea1i"} data-staff-current-bank-live-read>
    {!available&&<div className="v24-section-heading"><h4>{"Th\u00f4ng tin ng\u00e2n h\u00e0ng hi\u1ec7n t\u1ea1i"}</h4></div>}
    {!state?<p role="status">{"\u0110ang x\u00e1c nh\u1eadn th\u00f4ng tin ng\u00e2n h\u00e0ng\u2026"}</p>:
      state.kind==="denied"?<p role="status">{"Kh\u00f4ng th\u1ec3 truy c\u1eadp th\u00f4ng tin ng\u00e2n h\u00e0ng c\u1ee7a nh\u00e2n s\u1ef1 n\u00e0y."}</p>:
      state.kind==="unverified"?<p role="alert">{"Kh\u00f4ng th\u1ec3 x\u00e1c nh\u1eadn k\u1ebft qu\u1ea3 ch\u1ec9nh s\u1eeda. T\u1ea3i l\u1ea1i trang \u0111\u1ec3 ki\u1ec3m tra tr\u01b0\u1edbc khi ch\u1ec9nh s\u1eeda ti\u1ebfp."}</p>:
      state.kind==="error"?<p role="status">{"Kh\u00f4ng th\u1ec3 x\u00e1c nh\u1eadn th\u00f4ng tin ng\u00e2n h\u00e0ng."}</p>:
      !available?<p role="status">{state.snapshot.status==="AMBIGUOUS"?"C\u00f3 nhi\u1ec1u h\u1ed3 s\u01a1 \u0111\u0103ng k\u00fd; kh\u00f4ng t\u1ef1 ch\u1ecdn ngu\u1ed3n.":"Ch\u01b0a c\u00f3 h\u1ed3 s\u01a1 \u0111\u0103ng k\u00fd \u0111\u01b0\u1ee3c x\u00e1c nh\u1eadn cho trung t\u00e2m n\u00e0y."}</p>:
      <>
        <PropertySections recordKey={JSON.stringify([staffMemberId,centerId,available.sourceRegistrationId,available.sourceRegistrationVersion])}
          fields={bankFields()} values={available.profile}
          sections={[{id:"staff-current-bank",label:"Thông tin ngân hàng hiện tại",fields:STAFF_BANK_FIELDS}]}
          variant="detail" surface="bo" canEdit={key=>state.editable&&(!busyField||busyField===key)&&STAFF_BANK_FIELDS.some(field=>field===key)}
          onCommit={(key,value,options)=>command.current?.(key,value,options)??Promise.resolve({status:"denied"})} onSaved={()=>{}}/>
        {busy&&<p role="status">{"\u0110ang x\u00e1c nh\u1eadn ch\u1ec9nh s\u1eeda\u2026"}</p>}
        <p className="settings-hint">{"Kh\u00f4ng thay \u0111\u1ed5i h\u1ed3 s\u01a1 \u0111\u00e3 \u0111\u0103ng k\u00fd."}</p>
      </>}
  </section>;
}
