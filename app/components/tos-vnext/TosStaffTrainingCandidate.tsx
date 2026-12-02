"use client";
// PAP-946: isolated consumer candidate, never mounted without a verified host.
// Reuse the accepted TOS two tabs, sheet, controls and training CSS.
import {useEffect,useRef,useState} from "react";
import {AppBottomNav,AppSheet,AppButton,AppSectionHeading} from "../tos-ds";
import type {StaffTrainingMission,StaffTrainingAssignment,createStaffTrainingMissionReaderCandidate} from "@/lib/tos-staff-training-mission-contract-candidate";
import type {composeStaffTrainingJournalCandidate} from "@/lib/tos-staff-training-mission-journal-candidate";
import type {StaffQualification} from "@/lib/training-model";
import css from "./training.module.css";
type Reader=ReturnType<typeof createStaffTrainingMissionReaderCandidate>;
type Commands=ReturnType<typeof composeStaffTrainingJournalCandidate>;
type Pending=NonNullable<Awaited<ReturnType<Commands["read"]>>>;
type Target={kind:"mission"|"assignment";id:string};
type Tab="progress"|"certificates";
type Filter="Tất cả"|"Đang đăng ký"|"Hoàn thành";
type ViewProps={tab:Tab;onTab:(v:Tab)=>void;search:string;onSearch:(v:string)=>void;filter:Filter;onFilter:(v:Filter)=>void;missions:readonly StaffTrainingMission[];assignments:readonly StaffTrainingAssignment[];certificates:readonly StaffQualification[];selected:Target|null;onSelect:(v:Target|null)=>void;busy:boolean;error:string;certError:string;certBusy:boolean;pending:Pending|null;commandReady:boolean;sending:boolean;onRetry:()=>void;onCertRetry:()=>void;onRegister:(m:StaffTrainingMission)=>void;onCancel:(a:StaffTrainingAssignment)=>void;onReconcile:()=>void};
const label={ASSIGNED:"Đã đăng ký",COMPLETED:"Hoàn thành",CANCELLED:"Đã hủy"};
export function StaffTrainingCandidateView(p:ViewProps){
 const selected=p.selected;
 const assignment=selected?.kind==="assignment"?p.assignments.find(a=>a.id===selected.id):undefined;
 const mission=selected?.kind==="mission"?p.missions.find(m=>m.id===selected.id):assignment?p.missions.find(m=>m.id===assignment.missionId):undefined;
 const associated=assignment??(mission?p.assignments.find(a=>a.missionId===mission.id&&a.status!=="CANCELLED"):undefined);
 const activeForMission=mission?p.assignments.filter(a=>a.missionId===mission.id&&a.status!=="CANCELLED"):[];
 const query=p.search.trim().toLocaleLowerCase();
 const visible=p.missions.filter(m=>!query||(m.code+" "+m.name).toLocaleLowerCase().includes(query));
 const locked=!p.commandReady||p.busy||p.sending||!!p.error||!!p.pending||activeForMission.length>1;
 return <><div className={css.bodyScroll}>
 {p.pending&&<div role="status"><p>Yêu cầu Training chưa đối soát. Không gửi yêu cầu mới.</p><AppButton variant="secondary" disabled={!p.commandReady||p.sending} onClick={p.onReconcile}>Đối soát yêu cầu</AppButton></div>}
 {p.error&&<div role="alert"><p>{p.error}</p><AppButton variant="secondary" disabled={p.sending} onClick={p.onRetry}>Thử tải lại</AppButton></div>}
 {p.busy&&<p role="status">Đang tải Training…</p>}
 {p.tab==="progress"?<>
 <div className={css.field}><label htmlFor="staff-training-search">Tìm training</label><input id="staff-training-search" type="search" placeholder="Mã hoặc tên Training..." value={p.search} onChange={e=>p.onSearch(e.target.value)}/></div>
 <AppSectionHeading title="Training Library" meta={p.busy?"Đang tải…":p.error?"Chưa tải được":visible.length+" chương trình"}/>
 {!p.busy&&!p.error&&visible.map(m=><button type="button" key={m.id} className={css.courseRow} onClick={()=>p.onSelect({kind:"mission",id:m.id})}><span className={css.courseIcon}>✧</span><span className={css.courseText}><strong>{m.name}</strong><i>{m.code} · {m.plsValue} PLS</i></span><span className={css.courseState}>{p.assignments.find(a=>a.missionId===m.id&&a.status!=="CANCELLED")?"Đã đăng ký":"Mở xem"}</span></button>)}
 {!p.busy&&!p.error&&visible.length===0&&<p className={css.empty}>Không tìm thấy Training phù hợp.</p>}
 </>:<>
 <AppSectionHeading title="Chứng Nhận" meta="Đăng ký & hoàn thành"/>
 <div className={css.chips}>{(["Tất cả","Đang đăng ký","Hoàn thành"] as const).map(f=><button type="button" key={f} aria-pressed={p.filter===f} className={p.filter===f?css.chipActive:""} onClick={()=>p.onFilter(f)}>{f}</button>)}</div>
 {!p.busy&&!p.error&&p.assignments.filter(a=>p.filter==="Tất cả"||p.filter==="Đang đăng ký"&&a.status==="ASSIGNED"||p.filter==="Hoàn thành"&&a.status==="COMPLETED").map(a=><button type="button" className={css.courseRow} key={a.id} onClick={()=>p.onSelect({kind:"assignment",id:a.id})}><span className={css.courseIcon}>♙</span><span className={css.courseText}><strong>{a.missionName}</strong><i>{a.missionCode}</i></span><span className={css.courseState}>{label[a.status]}</span></button>)}
 <AppSectionHeading title="Danh sách" meta="Chứng nhận Core hiện hữu (F0)"/>
 {p.certBusy&&<p role="status">Đang tải chứng nhận…</p>}
 {p.certError&&<div role="alert"><p>{p.certError}</p><AppButton variant="secondary" onClick={p.onCertRetry}>Thử tải lại chứng nhận</AppButton></div>}
 {!p.certBusy&&!p.certError&&p.filter!=="Đang đăng ký"&&p.certificates.map(c=><article className={css.courseRow} key={c.id}><span className={css.courseIcon}>♙</span><span className={css.courseText}><strong>{c.qualificationCode}</strong><small>{c.grantedAt}{c.expiresAt?" · "+c.expiresAt:""}</small></span><span className={css.courseState}>{c.status}</span></article>)}
 {!p.certBusy&&!p.certError&&p.filter!=="Đang đăng ký"&&p.certificates.length===0&&<p className={css.empty}>Chưa có chứng nhận Core hiện hữu.</p>}
 </>}
 </div><AppBottomNav label="Thăng Tiến" items={[{id:"progress",label:"Thăng Tiến",icon:"▤"},{id:"certificates",label:"Chứng Nhận",icon:"✧"}]} active={p.tab} onChange={id=>p.onTab(id as Tab)}/>
 {selected&&(mission||associated)&&<AppSheet title={associated?.missionName??mission!.name} label="Training" onClose={()=>p.onSelect(null)}>
 <span className={css.miniState}>{associated?.missionCode??mission!.code} · {associated?.plsValueSnapshot??mission!.plsValue} PLS</span>
 {mission?.prerequisiteMissionId&&<div className={css.field}><span>Training tiên quyết</span><p>{p.missions.find(m=>m.id===mission.prerequisiteMissionId)?.name??"Nhiệm vụ tiên quyết do Core xác minh"}</p></div>}
 <p>Core xác minh điều kiện đăng ký. Hoàn thành được xác nhận tại BO · Mission Assignment.</p>
 {associated?<><p>{label[associated.status]}</p>{associated.status==="ASSIGNED"&&<AppButton className={css.secondary} disabled={locked||!associated.cancelWindowOpen} onClick={()=>p.onCancel(associated)}>Hủy đăng ký</AppButton>}</>:mission&&<AppButton className={css.primary} disabled={locked||mission.reconciliation!=="READY"} onClick={()=>p.onRegister(mission)}>Đăng ký</AppButton>}
 <AppButton variant="secondary" className={css.secondary} onClick={()=>p.onSelect(null)}>Đóng</AppButton>
 </AppSheet>}
 </>;
}
export type StaffTrainingHost=Readonly<{reader:Reader;commands:Commands;qualifications:(signal:AbortSignal)=>Promise<readonly StaffQualification[]>;nonce:()=>string}>;
async function all<T extends {id:string}>(load:(signal:AbortSignal,limit:number,afterId:string|null)=>Promise<{items:readonly T[];nextCursor:string|null}>,signal:AbortSignal){
 const rows:T[]=[];let cursor:string|null=null;
 for(let page=0;page<20;page++){const result=await load(signal,50,cursor);rows.push(...result.items);if(result.nextCursor===null)return rows;cursor=result.nextCursor;}
 throw Error("TRAINING_PAGE_LIMIT");
}
export function TosStaffTrainingCandidate({host,scopeKey,initialTab="progress",onTabChange}:{host?:StaffTrainingHost;scopeKey:string;initialTab?:Tab;onTabChange?:(tab:Tab)=>void}){
 return host?<AdmittedTraining key={scopeKey} host={host} initialTab={initialTab} onTabChange={onTabChange}/>:null;
}
type Data={missions:StaffTrainingMission[];assignments:StaffTrainingAssignment[];pending:Pending|null};
type Loaded={host:StaffTrainingHost;version:number;data:Data|null;error:string};
type CertLoaded={host:StaffTrainingHost;version:number;rows:readonly StaffQualification[];error:string};
function AdmittedTraining({host,initialTab,onTabChange}:{host:StaffTrainingHost;initialTab:Tab;onTabChange?:(tab:Tab)=>void}){
 const [tab,setTab]=useState<Tab>(initialTab),[search,setSearch]=useState(""),[filter,setFilter]=useState<Filter>("Tất cả"),[selected,setSelected]=useState<Target|null>(null);
 const [loaded,setLoaded]=useState<Loaded|null>(null),[certLoaded,setCertLoaded]=useState<CertLoaded|null>(null);
 const [version,setVersion]=useState(0),[certVersion,setCertVersion]=useState(0),[sendingHost,setSendingHost]=useState<StaffTrainingHost|null>(null);
 const flight=useRef<AbortController|null>(null);
 useEffect(()=>{
  const c=new AbortController();
  void Promise.all([all(host.reader.catalog,c.signal),all(host.reader.assignments,c.signal),host.commands.read(c.signal)]).then(([missions,assignments,pending])=>{if(!c.signal.aborted)setLoaded({host,version,data:{missions,assignments,pending},error:""});}).catch(()=>{if(!c.signal.aborted)setLoaded({host,version,data:null,error:"Không thể xác minh dữ liệu Training hoặc yêu cầu đang chờ."});});
  return()=>c.abort();
 },[host,version]);
 useEffect(()=>{
  const c=new AbortController();
  void host.qualifications(c.signal).then(rows=>{if(!c.signal.aborted)setCertLoaded({host,version:certVersion,rows,error:""});}).catch(()=>{if(!c.signal.aborted)setCertLoaded({host,version:certVersion,rows:[],error:"Không thể tải chứng nhận."});});
  return()=>c.abort();
 },[host,certVersion]);
 useEffect(()=>()=>{flight.current?.abort();flight.current=null;},[host]);
 const result=loaded?.host===host&&loaded.version===version?loaded:null;
 const cert=certLoaded?.host===host&&certLoaded.version===certVersion?certLoaded:null;
 const current=result?.data??null,error=result?.error??"",busy=result===null,sending=sendingHost===host;
 function reload(){setSelected(null);setVersion(v=>v+1);}
 async function send(action:(signal:AbortSignal)=>Promise<unknown>){
  if(!current||flight.current||busy)return;
  const c=new AbortController();flight.current=c;setSendingHost(host);
  try{await action(c.signal);if(!c.signal.aborted)reload();}
  catch{if(!c.signal.aborted){
   let data:Data|null=null;
   try{const pending=await host.commands.read(c.signal);data={...current,pending};}catch{/* no verified journal, deny fresh writes */}
   if(!c.signal.aborted){setSelected(null);setLoaded({host,version,data,error:"Chưa xác minh được yêu cầu Training. Kiểm tra trạng thái trước khi gửi lại."});}
  }}
  finally{if(flight.current===c){flight.current=null;if(!c.signal.aborted)setSendingHost(null);}}
 }
 return <StaffTrainingCandidateView tab={tab} onTab={next=>{if(next!==tab){if(onTabChange)onTabChange(next);else setTab(next);}}} search={search} onSearch={setSearch} filter={filter} onFilter={setFilter} missions={current?.missions??[]} assignments={current?.assignments??[]} certificates={cert?.rows??[]} selected={current?selected:null} onSelect={setSelected} busy={busy} error={error} certBusy={!cert} certError={cert?.error??""} pending={current?.pending??null} commandReady={!!current&&!busy} sending={sending} onRetry={reload} onCertRetry={()=>setCertVersion(v=>v+1)} onRegister={m=>{if(current&&!current.pending&&!error)void send(signal=>host.commands.register(m.id,host.nonce(),signal));}} onCancel={a=>{if(current&&!current.pending&&!error)void send(signal=>host.commands.cancel(a,host.nonce(),signal));}} onReconcile={()=>{if(current?.pending)void send(signal=>host.commands.reconcile(current.pending!,signal));}}/>;
}
export default StaffTrainingCandidateView;
