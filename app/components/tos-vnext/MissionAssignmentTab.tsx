"use client";
/** PAP-1488 / PAP-1676: approved TOS Classroom Nhiệm Vụ tab,
 * Core Assignment IDs (not Diary child records). Approved card and sheet CSS only.
 */
import TosReadSkeleton from "./TosReadSkeleton";
import {useClassroomBack} from "./useClassroomBack";
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from "react";
import {FontAwesomeIcon,faBookOpen,faCheck,faRotate,faXmark} from "./classroom-icons";
import styles from "./classroom.module.css";
import {nativeLessonTarget,readPublishedLesson} from "@/lib/pap2999-native-lesson";
import {selectedGroups} from "@/lib/classroom-learner";
import LessonReader,{type LessonReaderSource,type LessonRef} from "./LessonReader";
import {useLessonReviewSource} from "@/lib/pap2524-lesson-review-client";
import {MissionBrief} from "./MissionBrief";
import briefCss from "./mission-brief.module.css";
import {AppButton,AppModalRoot,createSlotKeys} from "../tos-ds";
import {TosIntentButton} from "../tos-ds/TosActionFeedback";
import {
  startMissionAssignmentTabRead,missionTabReadMessage,
  type MissionTabReadState,type MissionTabScope,
} from "@/lib/tos-mission-assignment-tab-read";
import type {TosMissionAssignmentCard} from "@/lib/tos-mission-assignment-card-model";
import {filterTosScopedMissions,describeTosMissionLocks,type TosScopedMissionChoice,type TosMissionAvailabilityFilter} from "@/lib/tos-specialty-mission-availability";
import {readTosNewMissionGuard} from "@/lib/tos-mission-completion-read";
import {
  getTosMissionCommandChoices,createTosMissionAssignmentVerified,
  replaceTosMissionAssignmentVerified,
} from "@/lib/tos-mission-assignment-command-runtime";

const slot=createSlotKeys(styles);
type MissionCreateRequest={id:number;studentId:string};
type Editor={studentId:string;old:TosMissionAssignmentCard|null};
type Choices={phase:"loading"|"ready"|"error";items:readonly TosScopedMissionChoice[]};
type CreateGate="loading"|"clear"|"unfinished"|"unavailable";
export default function MissionAssignmentTab({
  scope,rosterFlight,handoff,diaryAction,selectedStudentId,renderRoster,renderOverview,preparing=false,historical=false,readOnly=false,visible=true,createRequest=null,onCreateRequestConsumed,lessonReaderSource:providedLessonSource,
}:{rosterFlight?:ReturnType<typeof import("@/lib/tos-mission-assignment-tab-read").classroomRosterFlight>;handoff?:ReturnType<typeof import("@/lib/pap2917-lesson-handoff").lessonHandoff>;diaryAction?:{label:string;open:()=>void};renderRoster?:(read:MissionTabReadState)=>React.ReactNode;scope:MissionTabScope & {pathProgramId?:string;pathLabel?:string};selectedStudentId?:string;preparing?:boolean;historical?:boolean;readOnly?:boolean;visible?:boolean;
  renderOverview?:(cards:readonly TosMissionAssignmentCard[],choose?:()=>void)=>React.ReactNode;
  createRequest?:MissionCreateRequest|null;onCreateRequestConsumed?:(requestId:number)=>void;lessonReaderSource?:LessonReaderSource}){
  const reviewSource=useLessonReviewSource(scope,!readOnly&&!providedLessonSource);
  const lessonReaderSource=providedLessonSource??reviewSource;
  const [read,setRead]=useState<MissionTabReadState>({state:"LOADING",groups:[]});
  const [attempt,setAttempt]=useState(0);
  const [checks]=useState(()=>new Map<string,string[]>());
  const [editor,setEditor]=useState<Editor|null>(null);
  const [lesson,setLesson]=useState<LessonRef|null>(null);
  useClassroomBack(!!lesson,()=>setLesson(null));
  const [choices,setChoices]=useState<Choices>({phase:"loading",items:[]});
  const [chosen,setChosen]=useState("");
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState<TosMissionAvailabilityFilter>("all");
  const shown=filterTosScopedMissions(choices.items,filter,query);
  const selectedAvailable=choices.items.some(x=>x.missionId===chosen&&x.available);
  const [createGate,setCreateGate]=useState<CreateGate>("loading");
  const [busy,setBusy]=useState(false);
  const submitting=useRef(false);
  const consumedCreateRequest=useRef<number|null>(null);
  const [error,setError]=useState("");
  const {centerId,localDate,runningClassId,teachingContextKey,pathProgramId}=scope;
  const nativeCard=({missionId,status,lessonAvailable}:{missionId:string;status:string;lessonAvailable?:boolean})=>lessonAvailable===true&&(!readOnly||historical)&&!providedLessonSource&&status==="ASSIGNED"&&typeof window!=="undefined"&&nativeLessonTarget(window.location.host,missionId);
  const groups=read.state==="READY"||read.state==="EMPTY"?selectedGroups(read.groups,selectedStudentId):[];
  // One selected learner and one assigned lesson only; never persist private content.
  const warm=useRef<{key:string;until:number;value:ReturnType<LessonReaderSource>}|null>(null);
  const candidate=preparing&&selectedStudentId&&groups.length===1?groups[0].cards.find(c=>nativeCard(c)):undefined;
  const warmRef=candidate&&selectedStudentId?JSON.stringify({centerId,localDate,runningClassId,teachingContextKey,missionId:candidate.missionId,name:candidate.missionNameSnapshot,studentId:selectedStudentId,assignmentId:candidate.assignmentId}):"";
  // Publish the in-flight promise before MissionBrief's passive effect runs.
  // Only the promise is stored synchronously; rendering never waits on the network.
  useLayoutEffect(()=>{
    if(!warmRef)return;
    const controller=new AbortController();
    const ref:LessonRef=JSON.parse(warmRef);
    const value=handoff?.take(ref,candidate?.version??0,controller.signal)??readPublishedLesson(ref,controller.signal);
    warm.current={key:warmRef,until:Date.now()+15000,value};
    const discard=()=>{if(warm.current?.value===value)warm.current=null};
    void value.then(result=>{if(!result)discard()},discard);
    const expire=setTimeout(()=>{warm.current=null},15500);
    const clearHidden=()=>{if(document.hidden){warm.current=null}};
    document.addEventListener("visibilitychange",clearHidden);
    return ()=>{document.removeEventListener("visibilitychange",clearHidden);clearTimeout(expire);controller.abort();warm.current=null};
  },[warmRef,handoff,candidate?.version]);
  const preview=useCallback<LessonReaderSource>((ref,signal)=>{
    const entry=warm.current;
    return entry&&entry.key===JSON.stringify(ref)&&entry.until>Date.now()?entry.value:readPublishedLesson(ref,signal);
  },[]);
  const activeSource=lesson?.assignmentId&&groups.some(g=>g.studentId===lesson.studentId&&g.cards.some(c=>c.assignmentId===lesson.assignmentId&&c.missionId===lesson.missionId&&nativeCard(c)))?readPublishedLesson:lessonReaderSource;
  const count=read.state==="READY"||read.state==="EMPTY"?
    groups.reduce((n,g)=>n+g.cards.length,0):"—";
  const reader=useCallback<LessonReaderSource>((ref,signal)=>{
    const entry=warm.current;
    if(activeSource===readPublishedLesson&&entry&&entry.key===warmRef&&entry.key===JSON.stringify(ref)&&entry.until>Date.now()){
      return entry.value;
    }
    return activeSource?activeSource(ref,signal):Promise.resolve(null);
  },[activeSource,warmRef]);
  const canWrite=!!pathProgramId&&!readOnly&&read.state!=="UNAVAILABLE"&&read.state!=="LOADING"&&
    groups.length>0;
  const missionGate=readOnly?{code:"MISSION_READ_ONLY",message:"Bạn đang ở chế độ chỉ xem, chưa được phép giao nhiệm vụ."}:!pathProgramId?{code:"MISSION_PATH_REQUIRED",message:"Lớp chưa có Pathway hợp lệ để giao nhiệm vụ."}:read.state==="LOADING"?{code:"MISSION_LOADING",message:"Đang tải danh sách nhiệm vụ. Vui lòng chờ."}:read.state==="UNAVAILABLE"?{code:"MISSION_UNAVAILABLE",message:"Không tải được nhiệm vụ. Hãy tải lại để thử lại."}:groups.length===0?{code:"LEARNER_REQUIRED",message:"Chưa xác định được học viên để giao nhiệm vụ."}:undefined;
  useEffect(()=>{
    const occurrence={centerId,localDate,runningClassId,teachingContextKey};
    if(rosterFlight&&renderRoster&&!selectedStudentId)return rosterFlight.start(occurrence,setRead);
    if(rosterFlight&&selectedStudentId&&!attempt&&!providedLessonSource&&!document.hidden){
      const stop=rosterFlight.take(occurrence,setRead);
      if(stop)return stop;
    }
    if(!selectedStudentId||!handoff||!preparing||providedLessonSource||(readOnly&&!historical))
      return startMissionAssignmentTabRead(occurrence,setRead);
    const studentId=selectedStudentId;
    let active=true;
    // The card reader admits the exact day, roster and occurrence before list().
    const stop=startMissionAssignmentTabRead(occurrence,setRead,{
      today:tosClassroomV18bApi.today,
      assignments:{...tosMissionAssignmentApi,list:async q=>{
        const rows=await tosMissionAssignmentApi.list(q);
        if(active&&!document.hidden&&q.studentId===studentId&&q.offset===0&&
           q.status==="ASSIGNED"&&q.limit===100&&rows.length<100){
          const first=rows.find(c=>c.contextKey===teachingContextKey&&nativeCard(c));
          if(first)handoff.start({...occurrence,missionId:first.missionId,name:first.missionNameSnapshot,
            studentId,assignmentId:first.id},first.version,readPublishedLesson);
        }
        return rows;
      }}
    });
    return ()=>{active=false;stop()};
  },[centerId,localDate,runningClassId,teachingContextKey,attempt,selectedStudentId,rosterFlight,handoff,preparing,providedLessonSource,readOnly,historical]);
  const scopeFor=(studentId:string)=>({...scope,studentId});
  useEffect(()=>{
    if(!editor||!pathProgramId)return;
    let active=true;
    const controller=new AbortController();
    // PAP-1851: do NOT request or show eligible Mission choices on new Create until
    // every current-context Assignment has independent Core C1 completion proof.
    setChoices({phase:"loading",items:[]});
    setQuery("");setFilter("all");
    setCreateGate(editor.old?"clear":"loading");
    const load=async()=>{
      if(!editor.old){
        const state=await readTosNewMissionGuard(
          {centerId,localDate,runningClassId,teachingContextKey,studentId:editor.studentId},
          undefined,controller.signal,
        );
        if(!active)return;
        if(state==="UNFINISHED"){setCreateGate("unfinished");return;}
        setCreateGate("clear");
      }
      const items=await getTosMissionCommandChoices(
        {centerId,localDate,runningClassId,teachingContextKey,studentId:editor.studentId,pathProgramId},
      );
      if(active)setChoices({phase:"ready",items});
    };
    void load().catch(()=>{
      if(!active)return;
      if(editor.old)setChoices({phase:"error",items:[]});
      else setCreateGate("unavailable");
    });
    return()=>{active=false;controller.abort()};
  },[editor,centerId,localDate,runningClassId,teachingContextKey,pathProgramId]);
  const open=useCallback((studentId:string,old:TosMissionAssignmentCard|null=null)=>{
    if(!canWrite||submitting.current)return;
    if(!groups.some(g=>g.studentId===studentId))return;
    setChoices({phase:"loading",items:[]});setChosen("");setError("");setEditor({studentId,old});
  },[canWrite,groups]);
  // PAP-1850: Student-tab action reuses this editor; consume only after Core roster read.
  useEffect(()=>{
    if(!createRequest||consumedCreateRequest.current===createRequest.id||!canWrite||
      !groups.some(g=>g.studentId===createRequest.studentId))return;
    consumedCreateRequest.current=createRequest.id;
    open(createRequest.studentId);
    onCreateRequestConsumed?.(createRequest.id);
  },[createRequest,canWrite,groups,open,onCreateRequestConsumed]);
  const close=()=>{if(!submitting.current){setEditor(null);setError("")}};
  const submit=async()=>{
    if(!editor||submitting.current||readOnly||(!editor.old&&createGate!=="clear")||choices.phase!=="ready"||
       !selectedAvailable)return;
    submitting.current=true;setBusy(true);setError("");
    try{
      if(editor.old){
        const selected=choices.items.find(x=>x.missionId===chosen)!;
        const reason="Đổi nhiệm vụ "+editor.old.missionCodeSnapshot+" sang "+selected.code+
          " theo lựa chọn giáo viên tại TOS";
        const result=await replaceTosMissionAssignmentVerified(
          scopeFor(editor.studentId),editor.old.assignmentId,editor.old.version,
          chosen,reason,crypto.randomUUID(),crypto.randomUUID(),
        );
        if(result.state==="PENDING_CREATE"){
          setError("Đã hủy nhiệm vụ trước nhưng chưa xác minh được nhiệm vụ thay thế. "+
            "Không tự gửi lại. Vui lòng kiểm tra với quản lý.");
          return;
        }
      }else{
        await createTosMissionAssignmentVerified(
          scopeFor(editor.studentId),chosen,crypto.randomUUID(),
        );
      }
      setEditor(null);setAttempt(x=>x+1);
    }catch(err){
      const code=err&&typeof err==="object"&&"status" in err?
        Number((err as {status:unknown}).status):0;
      setError(code===401?"Phiên đăng nhập hết hạn.":code===403?
        "Bạn chưa có quyền giao Nhiệm Vụ cho học viên/lớp này.":code===409?
        "Dữ liệu Nhiệm Vụ đã thay đổi. Vui lòng đóng và tải lại.":
        "Không xác minh được kết quả ghi. Không tự thử lại; vui lòng tải lại và kiểm tra.");
    }finally{submitting.current=false;setBusy(false)}
  };
  const studentName=editor?groups.find(g=>g.studentId===editor.studentId)?.studentName:"";
  return <>{renderRoster?.(read)}{selectedStudentId&&renderOverview?.(groups.find(g=>g.studentId===selectedStudentId)?.cards??[],canWrite?()=>open(selectedStudentId):undefined)}<section hidden={!visible} role={visible?"tabpanel":undefined} id="tos-classroom-panel-missions"
    aria-labelledby={selectedStudentId?"learner-tab-1":"tos-classroom-tab-missions"} aria-busy={read.state==="LOADING"}>
    {read.state==="LOADING"&&<p className={styles.empty}
      data-tos-slot={slot(styles.empty)}><TosReadSkeleton label="Đang tải nhiệm vụ đã giao" shape="list"/></p>}
    {read.state==="UNAVAILABLE"&&<p role="alert" className={styles.empty}
      data-tos-slot={slot(styles.empty)}>{missionTabReadMessage(read.error)}</p>}
    {read.state==="UNAVAILABLE"&&<button type="button" className={styles.missionReadRetry}
      onClick={()=>setAttempt(x=>x+1)}>Tải lại nhiệm vụ</button>}
    {(read.state==="EMPTY"||(read.state==="READY"&&count===0))&&<p role="status" className={styles.empty}
      data-tos-slot={slot(styles.empty)}>Chưa có nhiệm vụ được giao.</p>}
{selectedStudentId&&preparing?<div className={briefCss.stack}>
     <div className={briefCss.actions}><strong>Nhiệm vụ buổi này</strong>
      {canWrite&&<AppButton variant="secondary" aria-label="Thêm nhiệm vụ" onClick={()=>open(selectedStudentId)}>＋</AppButton>}
     </div>
     {visible&&groups.flatMap(g=>g.cards.filter(c=>c.status==="ASSIGNED").map(c=>{
      const ref={centerId,localDate,runningClassId,teachingContextKey,missionId:c.missionId,name:c.missionNameSnapshot,studentId:g.studentId,assignmentId:c.assignmentId};
      return <MissionBrief checks={checks} key={c.assignmentId+":"+c.version} lesson={ref} code={c.missionCodeSnapshot} note={c.contextLabel}
       source={nativeCard(c)?preview:lessonReaderSource??undefined} open={()=>setLesson(ref)}/>;
     }))}
     {diaryAction&&Number(count)>0&&<AppButton onClick={diaryAction.open}>{diaryAction.label}</AppButton>}
    </div>:<>    <div className={styles.sectionHead} data-tos-slot={slot(styles.sectionHead)}>
      <div><h2>Nhiệm vụ {preparing?localDate.split("-").reverse().join("/"):"hôm nay"} ({count})</h2></div>
      <TosIntentButton actionCode="MISSION_ADD" gate={missionGate} className={styles.missionAddAction} aria-label="Thêm Nhiệm Vụ" disabled={!canWrite}
        onClick={()=>{if(groups.length===1)open(groups[0]!.studentId);
          else if(groups.length>1)open(groups[0]!.studentId)}}>
        Thêm
      </TosIntentButton>
    </div>
    {groups.filter(g=>g.cards.length>0).map(group=><section className={styles.missionBatch}
      data-tos-slot={slot(styles.missionBatch)} key={group.studentId}
      aria-label={"Nhiệm vụ của "+group.studentName}>
      <div className={styles.missionBatchHead} data-tos-slot={slot(styles.missionBatchHead)}>
        <div><strong>{group.studentName}</strong><small>{group.cards.length} nhiệm vụ</small></div>
      </div>
      {group.cards.map(card=><article className={styles.missionCompactRow}
        data-tos-slot={slot(styles.missionCompactRow)} key={card.assignmentId}
        data-assignment-id={card.assignmentId} data-assignment-status={card.status}
        data-assignment-version={card.version} data-mission-id={card.missionId}>
        <div className={styles.missionCompactSummary} data-tos-slot={slot(styles.missionCompactSummary)}>
          <div className={styles.missionCompactName} data-tos-slot={slot(styles.missionCompactName)}>
            <strong>{card.missionCodeSnapshot} · {card.missionNameSnapshot}</strong>
            <span>Đã giao</span>
          </div>
          {pathProgramId && card.missionDefinitionPathId &&
            pathProgramId.toLowerCase() !== card.missionDefinitionPathId.toLowerCase() &&
            <small>Nhiệm vụ khác Path của lớp</small>}
          {card.contextLabel&&<small>{card.contextLabel}</small>}
        </div>
        <div className={styles.missionCompactActions} data-tos-slot={slot(styles.missionCompactActions)}>
          <TosIntentButton actionCode="LESSON_OPEN" gate={!lessonReaderSource&&!nativeCard(card)?{code:"LESSON_UNAVAILABLE",message:"Chưa tải được giáo án. Hãy thử lại sau."}:undefined} className={styles.missionPrimaryCta}
            data-tos-slot={slot(styles.missionPrimaryCta)}
            aria-label={"Giáo Án "+card.missionCodeSnapshot}
            disabled={!lessonReaderSource&&!nativeCard(card)} title={!lessonReaderSource&&!nativeCard(card)?"Chưa tải được giáo án.":undefined} onClick={()=>setLesson({centerId,localDate,runningClassId,teachingContextKey,missionId:card.missionId,name:card.missionNameSnapshot,studentId:group.studentId,assignmentId:card.assignmentId})}>
            <FontAwesomeIcon icon={faBookOpen}/> Giáo Án
          </TosIntentButton>
          <TosIntentButton actionCode="MISSION_ADD_NEXT" gate={missionGate} className={styles.missionNextCta}
            data-tos-slot={slot(styles.missionNextCta)}
            aria-label={"Thêm nhiệm vụ sau "+card.missionCodeSnapshot}
            disabled={!canWrite} onClick={()=>open(group.studentId)}>
            Thêm
          </TosIntentButton>
          <TosIntentButton actionCode="MISSION_SWAP" gate={missionGate} className={styles.missionSwapCta}
            data-tos-slot={slot(styles.missionSwapCta)}
            aria-label={"Đổi nhiệm vụ "+card.missionCodeSnapshot}
            hidden={preparing} disabled={preparing||!canWrite} onClick={()=>open(group.studentId,card)}>
            <FontAwesomeIcon icon={faRotate}/> Đổi
          </TosIntentButton>
        </div>
      </article>)}
    </section>)}
</>}
    </section>
    {!visible&&createRequest&&read.state==="UNAVAILABLE"&&<div role="alert"
      className={styles.missionReadError}>
      <p>{missionTabReadMessage(read.error)}</p>
      <button type="button" className={styles.missionReadRetry}
        onClick={()=>setAttempt(x=>x+1)}>Tải lại nhiệm vụ</button>
    </div>}
    {!visible&&createRequest&&(read.state==="READY"||read.state==="EMPTY")&&
      !groups.some(g=>g.studentId===createRequest.studentId)&&<p role="alert"
      className={styles.missionReadError}>Học viên chưa đủ điều kiện giao nhiệm vụ tại lớp này.</p>}
    {editor&&!lesson&&<AppModalRoot className={styles.scrim+" "+styles.missionEditorScrim} data-tos-slot={slot(styles.scrim)}
      onClose={close}>
      <section className={styles.sheet} data-tos-slot={slot(styles.sheet)}
        role="dialog" aria-modal="true" aria-label={editor.old?"Đổi nhiệm vụ":"Thêm Nhiệm Vụ"}>
        <div className={styles.handle} data-tos-slot={slot(styles.handle)}/>
        <header><h2>{editor.old?"Đổi nhiệm vụ":"Thêm Nhiệm Vụ"}</h2>
          <button type="button" aria-label="Đóng" disabled={busy} onClick={close}>
            <FontAwesomeIcon icon={faXmark}/>
          </button>
        </header>
        <label className={styles.field} data-tos-slot={slot(styles.field)}>
          Học viên
          <select aria-label="Học viên nhận Mission" value={editor.studentId}
            disabled={readOnly||busy||!!editor.old}
            onChange={e=>{setChoices({phase:"loading",items:[]});setChosen("");setError("");setEditor({studentId:e.target.value,old:null})}}>
            {groups.map(g=><option value={g.studentId} key={g.studentId}>{g.studentName}</option>)}
          </select>
        </label>
        {scope.pathLabel&&scope.pathLabel!=="—"&&<p>Path lớp: {scope.pathLabel}</p>}
        {editor.old&&<p className={styles.smallMuted} data-tos-slot={slot(styles.smallMuted)}>
          Thay {editor.old.missionCodeSnapshot} · {editor.old.missionNameSnapshot} của {studentName}.
        </p>}
        {!editor.old&&createGate==="loading"&&<TosReadSkeleton label="Đang kiểm tra nhiệm vụ" shape="line"/>}
        {!editor.old&&createGate==="unfinished"&&<div role="status"
          className={styles.missionReadError}>
          <strong>Còn nhiệm vụ chưa hoàn thành</strong>{preparing&&<p>Đóng cửa sổ để xem giáo án hiện tại hoặc chọn buổi khác để giao bài.</p>}
        </div>}
        {!editor.old&&createGate==="unavailable"&&<p role="alert"
          className={styles.missionReadError}>
          Chưa xác minh được trạng thái nhiệm vụ. Vui lòng đóng và mở lại.
        </p>}
        {(!!editor.old||createGate==="clear")&&<>
        {choices.phase==="loading"&&<TosReadSkeleton label="Đang tải nhiệm vụ hợp lệ" shape="list"/>}
        {choices.phase==="error"&&<p role="alert">
          Chưa tải được Mission đủ điều kiện từ Core. Vui lòng đóng và thử lại.
        </p>}
        {choices.phase==="ready"&&<>
          <label className={styles.field} data-tos-slot={slot(styles.field)}>Tìm nhiệm vụ
            <input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Tên hoặc mã nhiệm vụ" disabled={busy}/>
          </label>
          <label className={styles.field} data-tos-slot={slot(styles.field)}>Hiển thị
            <select value={filter} onChange={e=>setFilter(e.target.value as TosMissionAvailabilityFilter)} disabled={busy}>
              <option value="all">Tất cả</option><option value="available">Có thể chọn</option><option value="locked">Đang khóa</option>
            </select>
          </label>
          {shown.length===0&&<p role="status">Không có nhiệm vụ phù hợp.</p>}
          {shown.map(item=>{
            const rowStyle=!item.available?styles.missionChoiceDisabled:chosen===item.missionId?styles.missionChoiceActive:styles.missionChoice;
            return <button type="button" className={rowStyle} data-tos-slot={slot(rowStyle)}
              disabled={busy||!item.available} aria-pressed={chosen===item.missionId} key={item.missionId}
              onClick={()=>{if(item.available)setChosen(item.missionId)}}>
              <div><strong>{item.code} · {item.name}</strong><small>Cấp {item.level}</small>
                {!item.available&&<em>{describeTosMissionLocks({...item,lockReasons:item.lockReasons.map(({code})=>({code}))}).join(" · ")}</em>}
              </div><span aria-hidden="true">{!item.available?"🔒":chosen===item.missionId?"◉":"○"}</span>
            </button>;
          })}
        </>}
        {lessonReaderSource&&selectedAvailable&&editor&&<button type="button" className={styles.missionPrimaryCta} disabled={busy} onClick={()=>{const current=choices.items.find(item=>item.missionId===chosen&&item.available);if(current)setLesson({centerId,localDate,runningClassId,teachingContextKey,missionId:current.missionId,name:current.name,studentId:editor.studentId})}}><FontAwesomeIcon icon={faBookOpen}/> Giáo án</button>}
        {error&&<p role="alert" className={styles.amberText}>{error}</p>}
        <div className={styles.assignFooter} data-tos-slot={slot(styles.assignFooter)}>
          <button type="button" className={styles.primaryButtonWide}
            data-tos-slot={slot(styles.primaryButtonWide)}
            disabled={busy||!selectedAvailable||choices.phase!=="ready"||!!error}
            onClick={()=>{void submit()}}>
            <FontAwesomeIcon icon={editor.old?faRotate:faCheck}/>
            {busy?"Đang xác minh…":editor.old?"Đổi Nhiệm Vụ":"Tạo Nhiệm Vụ"}
          </button>
        </div></>}
      </section>
    </AppModalRoot>}
    {lesson&&activeSource&&<LessonReader lesson={lesson} source={reader} onBack={()=>history.back()}/>}
  </>;
}

import {tosMissionAssignmentApi} from "@/lib/tos-mission-assignment-api";
import {tosClassroomV18bApi} from "@/lib/tos-classroom-v18b-api";
