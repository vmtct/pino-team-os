"use client";
import {useEffect,useState,type ComponentProps} from "react";
import {fetchEvidencePage,type EvidencePageScope} from "@/lib/bo-timekeeping-evidence-runtime";
import {BoCheckInEvidenceRuntime} from "./BoCheckInEvidenceRuntime";
import type {RuntimeEvidencePage} from "./check-in-evidence-runtime-presentation";
type Selection=ComponentProps<typeof BoCheckInEvidenceRuntime>["selection"];
type Result={state:"ready";data:RuntimeEvidencePage}|{state:"error";data:null};
type Props={centerId:string;workDate:string;onBack:()=>void};
export function evidenceRequestKey(scope:EvidencePageScope,revision:number){return JSON.stringify([scope.centerId,scope.workDate,scope.page,scope.limit,revision]);}
export function lastEvidencePage(total:number,limit:number){return Math.max(1,Math.ceil(total/limit));}
/** Unmounted candidate: parent must supply an authenticated, authorized Center/date. */
export function BoCheckInEvidenceRuntimeHost(props:Props){
 return <ScopedHost key={JSON.stringify([props.centerId,props.workDate])} {...props}/>;
}
function ScopedHost({centerId,workDate,onBack}:Props){
 const [page,setPage]=useState(1),[limit,setLimit]=useState(15),[revision,setRevision]=useState(0);
 const scope={centerId,workDate,page,limit};
 return <PageHost key={evidenceRequestKey(scope,revision)} scope={scope} onBack={onBack} onPageChange={setPage} onPageSizeChange={n=>{if(n!==limit&&Number.isInteger(n)&&n>=1&&n<=25){setPage(1);setLimit(n);}}} onReset={()=>{setPage(1);setLimit(15);setRevision(n=>n+1);}}/>;
}
function PageHost({scope,onBack,onPageChange,onPageSizeChange,onReset}:{scope:EvidencePageScope;onBack:()=>void;onPageChange:(n:number)=>void;onPageSizeChange:(n:number)=>void;onReset:()=>void}){
 const {centerId,workDate,page,limit}=scope;
 const [result,setResult]=useState<Result|null>(null),[selection,setSelection]=useState<Selection>(null);
 useEffect(()=>{
  const controller=new AbortController();
  void fetchEvidencePage({centerId,workDate,page,limit},controller.signal).then(data=>{
   if(!controller.signal.aborted)setResult({state:"ready",data});
  }).catch(()=>{if(!controller.signal.aborted)setResult({state:"error",data:null});});
  return()=>controller.abort();
 },[centerId,workDate,page,limit]);
 const last=result?.state==="ready"?lastEvidencePage(result.data.total,limit):1;
 if(result?.state==="ready"&&page>last)return <section aria-label="Bằng chứng check-in"><p role="status">Trang này không còn dữ liệu. Chọn trang gần nhất.</p><button type="button" className="secondary-btn" onClick={()=>onPageChange(last)}>Về trang {last}</button><button type="button" className="secondary-btn" onClick={onBack}>Về chấm công</button></section>;
 return <BoCheckInEvidenceRuntime data={result?.data??null} centerId={centerId} loadState={result?.state??"loading"} page={page} pageSize={limit} selection={selection} onSelect={setSelection} onPageChange={n=>{if(result?.state==="ready"&&Number.isInteger(n)&&n>=1&&n<=last)onPageChange(n);}} onPageSizeChange={onPageSizeChange} onReset={onReset} onBack={onBack}/>;
}
