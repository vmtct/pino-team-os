"use client";
/** PAP-1239 — CP1 real House check-in, without creating a shadow attendance model. */
import { useEffect, useRef, useState } from "react";
import { TosVNextButton, TosVNextCard, TosVNextStatus } from "../tos-ds";
import {
  ReceptionHouseError, tosReceptionHouseApi, type ReceptionLearner,
} from "@/lib/tos-reception-house-api";
import {TosWishRuntime} from "./TosWishRuntime";
import type {GuestHouseRow} from "@/lib/reception-guest-house-api";
import {guestHouseIntent,validGuestActor,type GuestHouseIntent,type GuestHouseRuntimePort} from "@/lib/reception-guest-intent";
import {parseGuestAttempt,reserveGuestAttempt,readGuestAttemptForRecovery} from "@/lib/reception-guest-journal";
import styles from "./reception-house.module.css";

const defaultCommandKey=()=>crypto.randomUUID();
type Intent = { learnerId: string; centerId: string; key: string; checkedInAt: string };

/** PAP-2131: optional read-only recent learner port; Core integration is a separate gate. */
export function ReceptionHouseCheckIn({ expectedLearner, centerId, loadRecentLearners, onVisitChanged, onWishCommitted, visitRevision=0, activeVisitIds, guestHouse, houseApi=tosReceptionHouseApi, newCommandKey=defaultCommandKey }: {
  centerId: string;
  expectedLearner?:{id:string;name:string};
  guestHouse?: GuestHouseRuntimePort;
  houseApi?: Pick<typeof tosReceptionHouseApi,"search"|"checkIn">;
  newCommandKey?:()=>string;
  onVisitChanged?: () => void;
  onWishCommitted?: () => void;
  visitRevision?: number;
  activeVisitIds?: Readonly<Record<string,string>>;
  loadRecentLearners?: (centerId: string, signal: AbortSignal) => Promise<ReceptionLearner[]>;
}) {
  const [query, setQuery] = useState(expectedLearner?.name??"");
  const [optionsOpen, setOptionsOpen] = useState(false);
  const searchArea = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!optionsOpen) return;
    // A mobile keyboard can blur the input with no next target before the row click.
    // Close on a confirmed outside interaction, including keyboard navigation.
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && !searchArea.current?.contains(event.target)) setOptionsOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [optionsOpen]);
  const [learners, setLearners] = useState<ReceptionLearner[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(expectedLearner?.id??null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const intent = useRef<Intent | null>(null);

  useEffect(() => {
    const term = query.trim();
    const recent = term.length === 0 && Boolean(loadRecentLearners);
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      if (!centerId || (!recent && term.length < 2)) { setLoading(false); return; }
      setLoading(true);
      try {
        const results = recent && loadRecentLearners
          ? (await loadRecentLearners(centerId, controller.signal)).filter((row, i, all) => all.findIndex(other => other.studentProfileId === row.studentProfileId) === i).slice(0, 3)
          : await houseApi.search(centerId, term, controller.signal);
        if (!controller.signal.aborted) {
          setLearners(results);
          setSelectedId(current => results.some(row => row.studentProfileId === current) ? current : null);
        }
      } catch (reason) {
        if (!controller.signal.aborted) {
          setLearners([]); setSelectedId(null);
          setError(reason instanceof ReceptionHouseError && reason.status === 403
            ? "Tài khoản chưa có quyền đón học viên tại trung tâm này."
            : reason instanceof Error ? reason.message : "Không thể tải học viên từ Core.");
        }
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }, recent ? 0 : 250);
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [centerId, query, refresh, loadRecentLearners, visitRevision, houseApi]);

  const guestApi=guestHouse?.api;
  const guestActor=guestHouse?.actorId??"";
  const guestEnabled=Boolean(guestApi&&validGuestActor(guestActor));
  const guestQueryKey=JSON.stringify([guestActor,centerId,query.trim(),refresh,visitRevision]);
  const [guestSnapshot,setGuestSnapshot]=useState<{key:string;rows:GuestHouseRow[];error:string}|null>(null);
  const selectedGuestScope=JSON.stringify([guestActor,centerId]);
  const [selectedGuestState,setSelectedGuestState]=useState<{scope:string;id:string}|null>(null);
  const selectedGuestId=selectedGuestState?.scope===selectedGuestScope?selectedGuestState.id:null;
  const setSelectedGuestId=(id:string|null)=>setSelectedGuestState(id?{scope:selectedGuestScope,id}:null);
  const guestJournal=guestHouse?.journal;
  const [guestJournalState,setGuestJournalState]=useState<{actor:string;pending:GuestHouseIntent|null;error:string}|null>(null);
  const journalState=guestJournalState?.actor===guestActor?guestJournalState:null;
  useEffect(()=>{
    if(!guestHouse||!guestEnabled||!guestJournal)return;
    const c=new AbortController();
    void (async()=>{
      try{
        if(!await guestHouse.verifyActor())throw Error("Guest actor changed");
        const saved=await guestJournal.read();
        const pending=saved?parseGuestAttempt(saved,guestActor):null;
        if(!c.signal.aborted)setGuestJournalState({actor:guestActor,pending,error:""});
      }catch{
        if(!c.signal.aborted)setGuestJournalState({actor:guestActor,pending:null,error:"Không thể đối soát giao dịch khách. Chưa cho phép ghi."});
      }
    })();
    return()=>c.abort();
  },[guestHouse,guestEnabled,guestJournal,guestActor,refresh]);
  const [guestFeedback,setGuestFeedback]=useState<{key:string;error:string;notice:string}|null>(null);
  const [guestSubmitting,setGuestSubmitting]=useState(false);
  const guestSubmitLock=useRef(false);
  const guests=guestEnabled&&guestSnapshot?.key===guestQueryKey?guestSnapshot.rows:[];
  const guestLoading=guestEnabled&&(query.trim().length===0||query.trim().length>=2)&&guestSnapshot?.key!==guestQueryKey;
  const guestError=guestEnabled&&guestSnapshot?.key===guestQueryKey?guestSnapshot.error:"";
  const selectedGuest=guests.find(row=>row.guestProfileId===selectedGuestId);
  const guestFeedbackScope=JSON.stringify([guestActor,centerId]);
  const journalPending=journalState?.pending;
  const canRecoverGuest=!!journalPending&&!journalState?.error&&journalPending.command.centerId===centerId;
  const guestJournalBlocked=!journalState||!!journalState.error||!!journalPending;
  const guestMessage=guestEnabled&&guestFeedback?.key===guestFeedbackScope?guestFeedback:null;
  useEffect(()=>{
    if(!guestHouse||!guestApi||!validGuestActor(guestActor)||!centerId)return;
    const term=query.trim(),c=new AbortController();
    if(term.length===1)return;
    const timer=window.setTimeout(async()=>{
      try{
        if(!await guestHouse.verifyActor())throw Error("Guest actor changed");
        const rows=term?await guestApi.search(centerId,term,c.signal):await guestApi.recent(centerId,c.signal);
        if(!c.signal.aborted)setGuestSnapshot({key:guestQueryKey,rows,error:""});
      }catch{
        if(!c.signal.aborted)setGuestSnapshot({key:guestQueryKey,rows:[],error:"Chưa tải được khách từ Core."});
      }
    },term?250:0);
    return()=>{window.clearTimeout(timer);c.abort();};
  },[guestHouse,guestApi,guestActor,centerId,query,guestQueryKey]);

  function chooseGuest(row:GuestHouseRow){
    if(guestSubmitting||submitting)return;
    setSelectedGuestId(row.guestProfileId);setSelectedId(null);setOptionsOpen(false);
    setNotice("");setError("");setGuestFeedback(null);intent.current=null;
  }
  async function transitionGuest(recover=false){
    if(!guestHouse||!guestApi||!guestJournal||!guestEnabled||submitting||guestSubmitting||guestSubmitLock.current)return;
    if(recover?(!journalPending||!canRecoverGuest):(!selectedGuest||guestLoading||guestJournalBlocked))return;
    const scope=guestFeedbackScope;
    guestSubmitLock.current=true;setGuestSubmitting(true);
    setGuestFeedback({key:scope,error:"",notice:""});
    try{
      if(!await guestHouse.verifyActor())throw Error("Guest actor changed");
      let current:GuestHouseIntent|null;
      if(recover&&journalPending){
        current=await readGuestAttemptForRecovery(guestJournal,journalPending,guestActor,centerId);
      }else{
        if(!selectedGuest||await guestJournal.read())throw Error("Guest attempt already pending");
        current=guestHouseIntent(guestActor,centerId,selectedGuest,crypto.randomUUID(),selectedGuest.allowedAction==="CHECK_OUT");
      }
      if(!current)throw Error("Guest attempt scope changed");
      if(!recover)await reserveGuestAttempt(guestJournal,current);
      setGuestJournalState({actor:guestActor,pending:current,error:""});
      if(!await guestHouse.verifyActor())throw Error("Guest actor changed");
      await guestApi.transition(current.command,current.key);
      await guestJournal.complete(current);
      setGuestJournalState({actor:guestActor,pending:null,error:""});
      setGuestFeedback({key:scope,error:"",notice:current.command.action==="CHECK_IN"?"Core đã xác nhận khách đến. Xin chào! Pself/TV chưa khả dụng.":"Core đã xác nhận khách ra về."});
      setGuestSnapshot(null);
    }catch{
      // No failed response or blind retry clears a durable attempt.
      setGuestFeedback({key:scope,error:"Chưa xác minh được giao dịch. Cần đối soát đúng lần thao tác trước.",notice:""});
    }finally{
      guestSubmitLock.current=false;setGuestSubmitting(false);setRefresh(value=>value+1);onVisitChanged?.();
    }
  }
  const selected = learners.find(row => row.studentProfileId === selectedId);
  const wishVisit=selected?.openVisit&&activeVisitIds?.[selected.studentProfileId]===selected.openVisit.id?selected.openVisit:null;
  function choose(learner: ReceptionLearner) {
    setSelectedGuestId(null); setSelectedId(learner.studentProfileId); setOptionsOpen(false);
    setNotice(""); setError(""); intent.current = null;
  }
  async function checkIn() {
    if (!selected || (expectedLearner&&selected.studentProfileId!==expectedLearner.id) || selected.openVisit || submitting || guestSubmitting || !centerId) return;
    const current = intent.current?.learnerId === selected.studentProfileId
      && intent.current.centerId === centerId ? intent.current : {
        learnerId: selected.studentProfileId,
        centerId,
        key: newCommandKey(),
        checkedInAt: new Date().toISOString(),
      };
    intent.current = current;
    setSubmitting(true); setError(""); setNotice("");
    try {
      const confirmed = await houseApi.checkIn({
        centerId, studentProfileId: current.learnerId, checkedInAt: current.checkedInAt,
      }, current.key);
      setLearners(rows => rows.map(row => row.studentProfileId === current.learnerId
        ? { ...row, openVisit: { id: confirmed.visit.id, checkedInAt: confirmed.visit.checkedInAt, version: confirmed.visit.version } }
        : row));
      intent.current = null;
      setNotice("Check-in đã được Core xác nhận. Học viên đang ở PINO House.");
      setRefresh(value => value + 1);
    } catch (reason) {
      if (reason instanceof ReceptionHouseError && reason.status === 409) {
        intent.current = null;
        setError("Trạng thái học viên đã thay đổi. Kiểm tra lại lượt đến trước khi thao tác.");
      } else {
        // Unknown outcome: preserve key + timestamp. Never generate a second command on blind retry.
        setError(reason instanceof ReceptionHouseError && reason.status === 403
          ? "Không có quyền xác nhận học viên tại trung tâm này."
          : "Chưa xác minh được kết quả check-in. Tải lại trạng thái trước khi thử tiếp.");
      }
      setRefresh(value => value + 1);
    } finally { setSubmitting(false); onVisitChanged?.(); }
  }

  return <><TosVNextCard className={styles.panel} aria-label={guestEnabled?"Check-in học viên và khách PINO House":"Check-in học viên PINO House"}>
    {expectedLearner?<p role="status">{selected?null:loading?"Đang kiểm tra học viên…":"Chưa xác minh được hồ sơ. Vui lòng tra cứu lại tại quầy."}</p>:<>
    <div className={styles.heading}>
      <strong>{guestEnabled?"Check-in học viên và khách":"Check-in học viên"}</strong>

    </div>

    <div ref={searchArea} className={styles.searchArea}
      onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); searchInput.current?.focus(); setOptionsOpen(false); } }}>
      <input ref={searchInput} className={styles.searchInput} type="search" disabled={submitting || guestSubmitting} value={query} autoComplete="off"
        placeholder={guestEnabled?"Tìm học viên hoặc khách":"Tìm Học Viên"} aria-label={guestEnabled?"Tìm học viên hoặc khách":"Tìm Học Viên"} aria-controls={optionsOpen && (learners.length+guests.length)>0 ? "reception-learner-options" : undefined}
        onFocus={() => setOptionsOpen(true)} onClick={() => setOptionsOpen(true)}
        onChange={event => { const value = event.target.value; setQuery(value); setOptionsOpen(true); setError(""); setNotice(""); intent.current = null; setLearners([]); setSelectedId(null); setSelectedGuestId(null); setLoading(false); }}
        />


    {optionsOpen && (query.trim().length >= 2 || (!query.trim() && (loadRecentLearners||guestEnabled))) && (loading||guestLoading||query.trim().length>=2) &&
      <div className={styles.summary}><span aria-live="polite">{loading||guestLoading ? "Đang tải…" : guestEnabled?`${learners.length} học viên · ${guests.length} khách`:`${learners.length} học viên`}</span></div>}
    {optionsOpen && (learners.length+guests.length)>0 && <div id="reception-learner-options" role="group" className={styles.list} aria-label={guestEnabled?"Học viên và khách":!query.trim()&&loadRecentLearners?"Học viên check-in gần đây":"Học viên tìm thấy"}>
      {learners.map(learner => <button type="button" key={learner.studentProfileId}
        className={styles.row} aria-pressed={learner.studentProfileId === selectedId}
        onClick={() => choose(learner)} disabled={submitting||guestSubmitting}>
        <span className={styles.avatar} aria-hidden="true">{learner.displayName.slice(0, 1)}</span>
        <span className={styles.identity}><strong>{learner.displayName}</strong>
          <small>{learner.openVisit ? "Đang ở House" : "Chưa check-in"}</small></span>
        <span className={styles.chooser}>{learner.studentProfileId === selectedId ? "Đã chọn" : "Chọn"}</span>
      </button>)}
      {guests.map(row=><button type="button" key={"guest:"+row.guestProfileId}
        className={styles.row} aria-pressed={row.guestProfileId===selectedGuestId}
        onClick={()=>chooseGuest(row)} disabled={submitting||guestSubmitting}>
        <span className={styles.avatar} aria-hidden="true">{row.displayName.slice(0,1)}</span>
        <span className={styles.identity}><strong>{row.displayName}</strong><small>Khách trưởng thành · {row.openVisit?"Đang ở House":"Chưa check-in"}</small></span>
        <span className={styles.chooser}>{row.guestProfileId===selectedGuestId?"Đã chọn":"Chọn"}</span>
      </button>)}
    </div>}
    </div>
    </>}
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {notice && <p role="status" className={styles.success}>{notice}</p>}
    {selected && <div className={styles.confirm}>
      <div className={styles.selected}><span>Học viên được chọn</span><strong>{selected.displayName}</strong></div>
      {selected.openVisit
        ? <><TosVNextStatus>Đang ở House</TosVNextStatus>
          <p className={styles.hint}>Đã đến lúc {new Date(selected.openVisit.checkedInAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}. Không tạo thêm StudentVisit.</p></>
        : <><p className={styles.help}>Chỉ xác nhận khi học viên đã có mặt tại quầy.</p>
          <TosVNextButton type="button" actionCode="LEARNER_CHECK_IN" onClick={() => void checkIn()} gate={submitting||guestSubmitting?{code:"ACTION_PENDING",message:"Giao dịch trước đang được xác minh. Vui lòng chờ."}:loading?{code:"LEARNER_LOADING",message:"Đang xác minh thông tin học viên. Vui lòng chờ."}:!centerId?{code:"CENTER_UNAVAILABLE",message:"Chưa xác minh được cơ sở. Hãy tải lại."}:undefined}>
            {submitting ? "Đang xác nhận…" : "Xác nhận đã đến"}
          </TosVNextButton></>}
    </div>}
    {guestError&&<p role="alert" className={styles.error}>{guestError}</p>}
    {guestEnabled&&journalState?.error&&<p role="alert" className={styles.error}>{journalState.error}</p>}
    {guestEnabled&&guestMessage?.error&&<p role="alert" className={styles.error}>{guestMessage.error}</p>}
    {guestEnabled&&guestMessage?.notice&&<p role="status" className={styles.success}>{guestMessage.notice}</p>}
    {guestEnabled&&journalPending&&<div className={styles.confirm} aria-label="Đối soát giao dịch khách">
      <div className={styles.selected}><span>Giao dịch chưa xác minh</span><strong>{journalPending.command.action==="CHECK_IN"?"Khách đến":"Khách ra về"}</strong></div>
      <p role="status" className={styles.hint}>{canRecoverGuest?"Thử lại đúng giao dịch đã lưu, kể cả khi khách không còn trong danh sách.":"Chuyển về đúng cơ sở và xác minh tài khoản để đối soát."}</p>
      <TosVNextButton type="button" actionCode="GUEST_RECONCILE" onClick={()=>void transitionGuest(true)} gate={guestSubmitting||submitting?{code:"ACTION_PENDING",message:"Giao dịch đang được xác minh. Vui lòng chờ."}:!canRecoverGuest?{code:"GUEST_RECOVERY_SCOPE_INVALID",message:"Chuyển về đúng cơ sở và xác minh tài khoản để đối soát."}:undefined}>{guestSubmitting?"Đang đối soát…":"Đối soát giao dịch trước"}</TosVNextButton>
    </div>}
    {selectedGuest&&!journalPending&&<div className={styles.confirm}>
      <div className={styles.selected}><span>Khách được chọn</span><strong>{selectedGuest.displayName}</strong></div>
      {selectedGuest.openVisit?<TosVNextStatus>Đang ở House</TosVNextStatus>:null}
      {selectedGuest.allowedAction!==null?<><p className={styles.help}>{selectedGuest.allowedAction==="CHECK_OUT"?"Chỉ xác nhận khi đã xác minh khách trưởng thành ra về.":"Chỉ xác nhận khi khách đã có mặt tại quầy."}</p>
        <TosVNextButton type="button" actionCode={selectedGuest.allowedAction==="CHECK_OUT"?"GUEST_CHECK_OUT":"GUEST_CHECK_IN"} onClick={()=>void transitionGuest()} gate={guestSubmitting||submitting?{code:"ACTION_PENDING",message:"Giao dịch đang được xác minh. Vui lòng chờ."}:guestLoading?{code:"GUEST_LOADING",message:"Đang xác minh thông tin khách. Vui lòng chờ."}:guestJournalBlocked?{code:"GUEST_RECONCILIATION_REQUIRED",message:"Hãy đối soát giao dịch trước khi thực hiện giao dịch mới."}:undefined}>
          {guestSubmitting?"Đang xác nhận…":selectedGuest.allowedAction==="CHECK_OUT"?"Xác nhận khách ra về":"Xác nhận khách đã đến"}
        </TosVNextButton></>:<p className={styles.help}>Tài khoản chưa có quyền thao tác khách tại trung tâm này.</p>}
    </div>}
  </TosVNextCard>{selected && wishVisit && <TosWishRuntime key={wishVisit.id} centerId={centerId} learnerId={selected.studentProfileId} legalName={selected.displayName} gender={null} onCommitted={onWishCommitted}/>}</>;
}
