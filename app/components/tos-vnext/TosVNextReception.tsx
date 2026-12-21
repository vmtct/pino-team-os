"use client";
import { useCallback, useEffect, useState } from "react";
import {readReceptionDay,receptionShiftActivity,receptionShiftScope,type ReceptionDayReadModel} from "@/lib/tos-reception-day-api";
import {unavailableOpsReadModel} from "@/lib/tos-ops-v4-view-model";
import type { Assignment, TimekeepingSession } from "@/lib/workforce-api";
import {ReceptionWelcome,type WelcomePort} from "./ReceptionWelcome";
import {currentWelcomeScope,receptionLookup,receptionSubmit} from "@/lib/reception-lookup";
import {welcomeScopeKey,type WelcomeScope} from "@/lib/reception-welcome-scope";
import { ownReceptionAssignments } from "@/lib/tos-vnext-reception";
import ReceptionV4Presentation from "./ReceptionV4Presentation";
import { OpenStudioReceptionPanel } from "./OpenStudioReceptionPanel";
import { ReceptionHouseCheckIn } from "./ReceptionHouseCheckIn";
import {admitGuestHouseRuntime} from "@/lib/reception-guest-runtime";
import type {GuestHouseRuntimePort} from "@/lib/reception-guest-intent";
import { tosReceptionHouseApi } from "@/lib/tos-reception-house-api";
import {readReceptionWishCount} from "@/lib/tos-pls-wish-client";
import {ReceptionHandoverPanel} from "./ReceptionHandoverPanel";
import {TosWishRuntime,useTosWishEnabled} from "./TosWishRuntime";

/** PAP-942 shell, PAP-1239 CP1 physical House check-in.
 * Never use the session Day-of-Learning check-in as an unprojected Presence writer.
 */
export function TosVNextReception({
  centerId, workDate, assignments, currentSession=null, centerName = "", profileLabel = "", guestHouse, guestActorId, welcome,
}: {
  centerId: string;
  guestHouse?: GuestHouseRuntimePort;
  guestActorId?: string;
  welcome?: {scope:WelcomeScope;port:WelcomePort};
  workDate: string;
  assignments: readonly Assignment[];
  currentSession?: TimekeepingSession|null;
  centerName?: string;
  profileLabel?: string;
}) {
  const [guestAdmission,setGuestAdmission]=useState<{scope:string;port:GuestHouseRuntimePort|null}|null>(null);
  const guestAdmissionScope=JSON.stringify([guestActorId,centerId]);
  useEffect(()=>{
    if(guestHouse||!guestActorId||!centerId||window.location.hostname!=="tos.staging.pinohouse.art")return;
    const c=new AbortController();
    void admitGuestHouseRuntime(window.location.hostname,guestActorId,centerId,c.signal).then(port=>{
      if(!c.signal.aborted)setGuestAdmission({scope:guestAdmissionScope,port});
    });
    return()=>c.abort();
  },[guestHouse,guestActorId,centerId,guestAdmissionScope]);
  const admittedGuestHouse=guestHouse??(guestAdmission?.scope===guestAdmissionScope?guestAdmission.port??undefined:undefined);
  const [verifiedClock,setVerifiedClock]=useState<{scope:WelcomeScope;now:number}|null>(null);
  const scope=welcome?.scope;
  useEffect(()=>{
    if(!scope)return;
    let timer:number|undefined;
    const refreshClock=()=>{
      window.clearTimeout(timer);
      const now=Date.now();
      setVerifiedClock({scope,now});
      if(now<scope.expiresAt && Number.isSafeInteger(scope.expiresAt))
        timer=window.setTimeout(refreshClock,Math.min(scope.expiresAt-now,60000));
    };
    refreshClock();
    window.addEventListener("focus",refreshClock);
    return ()=>{window.clearTimeout(timer);window.removeEventListener("focus",refreshClock);};
  },[scope]);
  const welcomeKey=scope && verifiedClock?.scope===scope
    ? welcomeScopeKey(scope,guestActorId,centerId,workDate,assignments,verifiedClock.now) : null;
  const today = ownReceptionAssignments(assignments, centerId, workDate);
  const wishEnabled=useTosWishEnabled();
  const [revision,setRevision]=useState(0);
  const [wishRevision,setWishRevision]=useState(0);
  const [wishSnapshot,setWishSnapshot]=useState<{key:string;count:number|null}|null>(null);
  const wishKey=JSON.stringify([centerId,workDate,wishRevision]);
  const refreshWish=useCallback(()=>setWishRevision(v=>v+1),[]);
  useEffect(()=>{
    if(!wishEnabled||!centerId||!workDate)return;
    const c=new AbortController();
    void readReceptionWishCount(centerId,workDate,c.signal).then(count=>{if(!c.signal.aborted)setWishSnapshot({key:wishKey,count});}).catch(()=>{if(!c.signal.aborted)setWishSnapshot({key:wishKey,count:null});});
    return ()=>c.abort();
  },[wishEnabled,centerId,workDate,wishKey]);
  const [snapshot,setSnapshot]=useState<{key:string;day:ReceptionDayReadModel|null}|null>(null);
  const key=JSON.stringify([centerId,workDate,revision]);
  const refresh=useCallback(()=>setRevision(v=>v+1),[]);
  useEffect(()=>{
    if(!centerId||!workDate)return;
    const controller=new AbortController();
    void readReceptionDay(centerId,workDate,controller.signal).then(day=>{
      if(!controller.signal.aborted)setSnapshot({key,day});
    }).catch(()=>{if(!controller.signal.aborted)setSnapshot({key,day:null});});
    return ()=>controller.abort();
  },[centerId,workDate,key]);
  const day=snapshot?.key===key?snapshot.day:null;
  const windows=today.flatMap<{startsLocal:string;endsLocal:string}>(a=>{
    if(a.effectiveWork?.reconciliationRequired)return [];
    if(a.effectiveWork?.windows.length)return a.effectiveWork.windows;
    const startsLocal=a.effectiveStartLocal||a.shift?.startLocalTime;
    const endsLocal=a.effectiveEndLocal||a.shift?.endLocalTime;
    return startsLocal&&endsLocal?[{startsLocal,endsLocal}]:[];
  });
  const validWindows=today.length>0&&today.every(a=>!a.effectiveWork?.reconciliationRequired&&(a.effectiveWork?.windows.length||((a.effectiveStartLocal||a.shift?.startLocalTime)&&(a.effectiveEndLocal||a.shift?.endLocalTime))));
  const activity=day&&validWindows?receptionShiftActivity(day,windows):null;
  const overviewScope=day&&validWindows?receptionShiftScope(day,windows):null;
  const model=day?{...unavailableOpsReadModel(),loaded:true,guests:day.guests,attendance:day.attendance,events:activity??[]}:unavailableOpsReadModel();
  const shiftTime = today.map(a =>
    (a.effectiveStartLocal || a.shift?.startLocalTime || "Chưa có giờ")
    + " — " + (a.effectiveEndLocal || a.shift?.endLocalTime || "Chưa có giờ"),
  ).join(" · ") || "Không có ca trong lịch hôm nay";

  return <ReceptionV4Presentation
    key={centerId + ":" + workDate}
    centerName={centerName}
    profileLabel={profileLabel}
    workDate={workDate}
    shiftTime={shiftTime}
    slots={Array.from(new Map(today.map(a=>[a.shiftTemplateId,{centerId,workDate,shiftTemplateId:a.shiftTemplateId,
      label:(a.shift?.displayLabel??"Ca tiếp tân")+" · "+(a.shift?.startLocalTime??"")+" — "+(a.shift?.endLocalTime??"")}])).values())}
    compactArrivalIntro
    model={model}
    activityLoaded={activity!==null}
    overviewScope={overviewScope}
    expectedComplete={day?.unresolvedRegistrations===0&&!day.hasRosterConflict}
    wishSupportedCount={wishEnabled&&wishSnapshot?.key===wishKey?wishSnapshot.count:null}
    wishCandidates={day?Object.values(day.activeVisits).filter(v=>v.checkedOutAt===null).map(v=>({learnerId:v.studentProfileId,visitId:v.id})):[]}
    wishEnabled={wishEnabled}
    renderWish={(guest,visitId)=><TosWishRuntime key={visitId} centerId={centerId} learnerId={guest.id} legalName={guest.name} gender={null} onCommitted={refreshWish}/>}
    renderHandover={(guest,close)=>{
      const visit=day?.activeVisits[guest.id];
      if(!visit||visit.checkedOutAt!==null)return <p role="status">Chưa xác minh được lượt đến hiện tại.</p>;
      return <ReceptionHandoverPanel scope={{centerId,studentProfileId:guest.id,expectedVisitId:visit.id,expectedVersion:visit.version}} onDone={()=>{refresh();close();}}/>;
    }}
    showDayList
    visitLookup={<>
      {welcome ? (welcomeKey && <ReceptionWelcome key={welcomeKey} port={welcome.port}/>) : <StagingWelcome actor={guestActorId} center={centerId} date={workDate} rows={assignments}/>}
      <ReceptionHouseCheckIn key={centerId} centerId={centerId} loadRecentLearners={tosReceptionHouseApi.recent} onVisitChanged={refresh} onWishCommitted={refreshWish} visitRevision={revision} activeVisitIds={Object.fromEntries(Object.values(day?.activeVisits??{}).filter(v=>v.checkedOutAt===null).map(v=>[v.studentProfileId,v.id]))} guestHouse={admittedGuestHouse} />
      <OpenStudioReceptionPanel
        key={centerId + ":" + workDate} centerId={centerId}
        workDate={workDate} assignments={assignments} session={currentSession}
      />
    </>}
  />;
}

function StagingWelcome({actor,center,date,rows}:{
  actor:string|undefined;center:string;date:string;rows:readonly Assignment[];
}){
  const [entry,setEntry]=useState<{key:string;port:WelcomePort;rows:readonly Assignment[];scope:WelcomeScope}|null>(null);
  useEffect(()=>{
    if(window.location.hostname!=="tos.staging.pinohouse.art" || !actor) return;
    let live=true;
    let timer:number;
    const refresh=()=>{
      const now=Date.now();
      const active=currentWelcomeScope(actor,center,date,rows,now);
      const key=active && welcomeScopeKey(active,actor,center,date,rows,now);
      if(active && key){
        const current=()=>live ? welcomeScopeKey(active,actor,center,date,rows,Date.now()) : null;
        const port={active:true,lookup:receptionLookup(active,rows,current),receive:receptionSubmit(active,rows,current)};
        setEntry({key,port,rows,scope:active});
      }else setEntry(null);
      timer=window.setTimeout(refresh,Math.min(60000-now%60000,active ? active.expiresAt-now : 60000));
    };
    refresh();
    return ()=>{live=false;window.clearTimeout(timer);};
  },[actor,center,date,rows]);
  if(!entry || entry.rows!==rows || entry.scope.actorId!==actor ||
     entry.scope.centerId!==center || entry.scope.workDate!==date) return null;
  return <ReceptionWelcome key={entry.key} port={entry.port}/>;
}
