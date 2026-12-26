"use client";

import { useBoCenterSelection } from "./components/registration/BoCenterSelection";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { RunningClassProperties } from "./running-classes/RunningClassProperties";
import { RunningClassFullDetail } from "./running-classes/RunningClassFullDetail";
import { filterRunningClassGridRows, runningClassFilterFields } from "@/lib/bo-running-classes-typed-filter";
import type { BoFilterSettings } from "@/lib/bo-filter-settings-state";
import { BoGridFilterSettings } from "./components/data-grid/BoGridFilterSettings";
import { useAuthorizedBoPublicView } from "./components/data-grid/useAuthorizedBoPublicView";
import { useBoPilotSharedGridView } from "./components/data-grid/useBoPilotSharedGridView";
import { boApi, BoApiError } from "@/lib/bo-api";
import { attendanceReadinessCounts, attendanceReadinessState, buildUnassignedOwnerGroups, type BoAttendanceSession, type BoLearningOwnerBulkGroup } from "@/lib/bo-learning-owner-bulk";
import type { BoRegistration, BoSessionLearningOwner, BoSessionSyllabusBindingProjection, BoStaffRecord } from "@/lib/bo-model";
import { f3DeliveryApi, type F3Center, type F3LearningSpace, type F3Path, type F3RunningClass, type F3RunningClassBlock, type F3Session } from "@/lib/f3-delivery-api";
import { buildRunningClassGridRows, isRunningClassGridSortKey, type RunningClassGridRow } from "@/lib/bo-running-classes-grid";
import { BoDataGrid, BoTypedCellEditor, BoDataGridCanonicalId, BoDataGridSidePeek, BoDataGridStatus, useBoDataGridUrlState, type BoDataGridColumn } from "./components/data-grid";
import styles from "./bo.module.css";
import { LocalizedModuleTitle } from "@/lib/pino-nav-locale-context";

export type BoView = "overview" | "running-classes" | "sessions" | "registrations" | "syllabus";

interface OperationalSession extends BoAttendanceSession {
  startsAt: string;
  startsLocal: string;
  endsLocal: string;
  endsAt: string;
  localDate: string;
  timeZone: string;
  optimalConcurrentCapacity: number | null;
  hardConcurrentCapacity: number | null;
}

interface Data {
  centers: F3Center[];
  learningSpaces: F3LearningSpace[];
  paths: F3Path[];
  classes: F3RunningClass[];
  classBlocks: F3RunningClassBlock[];
  sessions: OperationalSession[];
  termWeekCount: number;
}

type LoadState = { status: "loading" } | { status: "error"; message: string; requestId: string | null } | { status: "ready"; data: Data };

const CLASS_SHARED_VIEW_FIELDS = ["id", "class", "program", "pattern", "capacity", "status"] as const;
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function BoOperationalView({ view }: { view: BoView }) {
  const scope = useBoCenterSelection();
  if (scope?.loading) return <Loading />;
  const centerId = scope?.selected;
  if (!scope || !centerId || scope.error || !scope.centers.some(c => c.id === centerId))
    return <ErrorState message={scope?.error || "Select an authorized Center."} requestId={null} />;
  return <ScopedOperations key={centerId} view={view} centerId={centerId} />;
}

function ScopedOperations({ view, centerId }: { view: BoView; centerId: string }) {
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    void f3DeliveryApi.forCenter(centerId)
      .then((snapshot) => {
        if (!active) return;
        const sessions: OperationalSession[] = snapshot.upcomingSessions.map((session: F3Session) => ({
          id: session.id,
          runningClassId: session.runningClassId,
          pathProgramId: session.pathProgramId,
          syllabusId: session.primarySyllabusId,
          startsAt: session.startsAt,
          startsLocal: session.startsLocal,
          endsLocal: session.endsLocal,
          endsAt: session.endsAt,
          localDate: session.localDate,
          timeZone: session.timeZone,
          optimalConcurrentCapacity: session.optimalConcurrentCapacity,
          hardConcurrentCapacity: session.hardConcurrentCapacity,
          status: session.status,
        }));
        setState({ status: "ready", data: { centers: snapshot.centers, learningSpaces: snapshot.learningSpaces, paths: snapshot.paths, classes: snapshot.runningClasses, classBlocks: snapshot.runningClassBlocks, sessions, termWeekCount: snapshot.termWeeks.length } });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setState({
          status: "error",
          message: error instanceof Error ? error.message : "Back Office data could not be loaded.",
          requestId: error instanceof BoApiError ? error.requestId : null,
        });
      });
    return () => { active = false; };
  }, []);

  if (state.status === "loading") return <Loading />;
  if (state.status === "error") return <ErrorState message={state.message} requestId={state.requestId} />;
  if (view === "overview") return <Overview data={state.data} />;
  if (view === "running-classes") return <RunningClasses data={state.data} />;
  if (view === "sessions") return <Sessions data={state.data} />;
  if (view === "registrations") return <Registrations data={state.data} />;
  return <CanonicalCatalogNotice />;
}

function Overview({ data }: { data: Data }) {
  const upcoming = data.sessions.slice(0, 8);
  return (
    <Page title="Hôm nay" subtitle="Canonical operational state cần để định hướng công việc Back Office hiện tại.">
      <div className={styles.metrics}>
        <Metric label="Programs" value={data.paths.length} />
        <Metric label="Lớp đang chạy" value={data.classes.length} />
        <Metric label="Sessions sắp tới" value={data.sessions.length} />
        <Metric label="Term Weeks" value={data.termWeekCount} />
      </div>
      <Panel title="Lịch vận hành sắp tới" hint="PINO local time · canonical IDs retained">
        {upcoming.length ? <SessionTable sessions={upcoming} data={data} /> : <Empty text="No upcoming sessions." />}
      </Panel>
    </Page>
  );
}

function RunningClasses({ data }: { data: Data }) {
  const publicViewRuntime = useAuthorizedBoPublicView("classes", "delivery.schedule.view", CLASS_SHARED_VIEW_FIELDS);
  const query = useSearchParams();
  const detailId = query.get("detail");
  const [selectedClass, setSelectedClass] = useState<RunningClassGridRow | null>(null);
  const [classOverrides, setClassOverrides] = useState<Record<string, F3RunningClass>>({});
  const [typedSettings, setTypedSettings] = useState<BoFilterSettings>({ group: { combinator: "and", filters: [] }, visibleKeys: runningClassFilterFields.map((field) => field.key) });
  const classGrid = useBoDataGridUrlState({ defaultPageSize: 25, allowedPageSizes: [10, 25, 50, 100] });
  const { state, setPage, setPageSize, setFilter } = classGrid;
  const sharedGrid = useBoPilotSharedGridView({ runtime: publicViewRuntime, fields: runningClassFilterFields, sortableKeys: ["class", "program", "pattern", "capacity", "status"], typed: typedSettings, setTyped: setTypedSettings, grid: classGrid });
  const sortKey = isRunningClassGridSortKey(state.sortKey) ? state.sortKey : "class";
  const statusFilter = state.filters.status ?? "";
  const rows = useMemo(() => buildRunningClassGridRows(data.classes.map((item) => classOverrides[item.id] ?? item), data.paths, {
    search: state.search,
    status: statusFilter,
    sortKey,
    sortDirection: state.sortDirection,
  }), [classOverrides, data.classes, data.paths, sortKey, state.search, state.sortDirection, statusFilter]);
  const filteredRows = useMemo(() => filterRunningClassGridRows(rows, typedSettings), [rows, typedSettings]);
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / state.pageSize));
  const page = Math.min(state.page, pageCount);
  const pageRows = filteredRows.slice((page - 1) * state.pageSize, page * state.pageSize);

  useEffect(() => {
    if (state.page > pageCount) setPage(pageCount);
  }, [pageCount, setPage, state.page]);

  const columns = useMemo<BoDataGridColumn<RunningClassGridRow>[]>(() => [
    { key: "class", header: "Class", sortable: true, sticky: true, minWidth: 180, render: (row) => <RunningClassInlineCell record={row.item} field="operationalName" onSaved={(updated) => setClassOverrides((previous) => ({ ...previous, [updated.id]: updated }))} /> },
    { key: "program", header: "Program", sortable: true, minWidth: 150, render: (row) => row.programName },
    { key: "pattern", header: "Pattern", sortable: true, minWidth: 165, render: (row) => row.patternLabel },
    { key: "capacity", header: "Capacity", sortable: true, align: "right", minWidth: 110, render: (row) => <RunningClassInlineCell record={row.item} field="optimalConcurrentCapacity" onSaved={(updated) => setClassOverrides((previous) => ({ ...previous, [updated.id]: updated }))} /> },
    { key: "status", header: "Status", sortable: true, minWidth: 110, render: (row) => <BoDataGridStatus value={row.item.status} tone={runningClassStatusTone(row.item.status)} /> },
    { key: "id", header: "Canonical ID", minWidth: 185, render: (row) => <BoDataGridCanonicalId value={row.item.id} label={`Copy ${row.item.operationalName} canonical ID`} /> },
  ], []);

  const filtered = Boolean(state.search || statusFilter || typedSettings.group.filters.length);
  if (detailId) {
    const record = data.classes.find((item) => item.id === detailId) ?? null;
    const center = data.centers.find((item) => item.id === record?.centerId);
    return <RunningClassFullDetail
      key={detailId}
      record={record}
      sessions={data.sessions}
      blocks={data.classBlocks}
      centerTimeZone={center?.timeZone ?? null}
      centerName={center?.displayName ?? null}
      pathName={data.paths.find((item) => item.id === record?.pathProgramId)?.displayName ?? null}
      spaceName={data.learningSpaces.find((item) => item.id === record?.learningSpaceId)?.displayName ?? null}
    />;
  }
  return (
    <Page title="Classes" subtitle="">
      <BoDataGrid
        rows={pageRows}
        columns={columns}
        publicViewRuntime={publicViewRuntime ?? undefined}
        rowKey={(row) => row.item.id}
        onRowOpen={setSelectedClass}
        quickViewOpener
        selectedRowKey={selectedClass?.item.id ?? null}
        caption="Running Classes"
        search={state.search}
        onSearchChange={sharedGrid.onSearchChange}
        searchPlaceholder="Search Running Classes…"
        sortKey={sortKey}
        sortDirection={state.sortDirection}
        onSortChange={(key, direction) => { if (isRunningClassGridSortKey(key)) sharedGrid.onSortChange(key, direction); }}
        filterChips={statusFilter ? [{ key: "status", label: "Status", value: statusFilter, onClear: () => setFilter("status", null) }] : []}
        typedFilterSettings={typedSettings} typedFilterFields={runningClassFilterFields} onTypedFilterSettingsChange={sharedGrid.onTypedFilterSettingsChange}
        rowsAlreadyFiltered columnOrder={sharedGrid.columnOrder}
        state={sharedGrid.viewError ? "error" : "ready"} stateMessage={sharedGrid.viewError ?? undefined}
        resultLabel={`${filteredRows.length} of ${data.classes.length} classes`}
        pagination={{ page, pageSize: state.pageSize, total: filteredRows.length, onPageChange: setPage, onPageSizeChange: setPageSize }}
        emptyTitle={filtered ? "No matching Running Classes" : "No Running Classes"}
        emptyMessage={filtered ? "Adjust search or filters to see canonical Running Classes." : "Core has not returned any Running Classes for this view."}
      />
      {selectedClass ? <BoDataGridSidePeek title={selectedClass.item.operationalName} eyebrow="Running Class · Core" onClose={() => setSelectedClass(null)} footer={<Link href={`/bo/running-classes?${new URLSearchParams([...query.entries(), ["detail", selectedClass.item.id]]).toString()}`}>Full Detail →</Link>}>
        <RunningClassProperties compact record={classOverrides[selectedClass.item.id] ?? selectedClass.item} pathName={selectedClass.programName} centerName={data.centers.find(center => center.id === selectedClass.item.centerId)?.displayName} spaceName={data.learningSpaces.find(space => space.id === selectedClass.item.learningSpaceId)?.displayName} centerTimeZone={data.centers.find(center => center.id === selectedClass.item.centerId)?.timeZone} />
      </BoDataGridSidePeek> : null}
    </Page>
  );
}

function RunningClassInlineCell({ record, field, onSaved }: { record: F3RunningClass; field: "operationalName" | "optimalConcurrentCapacity"; onSaved: (updated: F3RunningClass) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(record[field]));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    if (saving) return;
    const value = field === "operationalName" ? draft.trim() : Number(draft);
    if (field === "operationalName" ? !draft.trim() : draft.trim() === "" || !Number.isSafeInteger(value) || Number(value) < 1 || (record.hardConcurrentCapacity !== null && Number(value) > record.hardConcurrentCapacity)) {
      setError("Invalid class name or capacity."); return;
    }
    setSaving(true); setError("");
    try {
      const { id, version, ...rest } = record;
      const updated = await f3DeliveryApi.updateRunningClass(id, { ...rest, expectedVersion: version, [field]: value });
      onSaved(updated); setEditing(false);
    } catch (caught) {
      setError(caught instanceof BoApiError && caught.status === 409 ? "Class changed elsewhere; reload and retry." : caught instanceof Error ? caught.message : "Update failed.");
    } finally { setSaving(false); }
  }
  if (!editing) return <button type="button" aria-label={`Edit ${field} for ${record.operationalName}`} onClick={(event) => { event.stopPropagation(); setDraft(String(record[field])); setError(""); setEditing(true); }}>{String(record[field])}</button>;
  return <BoTypedCellEditor label={`${field} for ${record.operationalName}`} value={draft} type={field === "optimalConcurrentCapacity" ? "number" : "text"} min={field === "optimalConcurrentCapacity" ? 1 : undefined} saving={saving} error={error} onChange={setDraft} onCommit={() => void submit()} onCancel={() => setEditing(false)} commitLabel="Save" cancelLabel="Cancel" />;
}
function runningClassStatusTone(status: F3RunningClass["status"]): "success" | "neutral" | "warning" {
  return status === "ACTIVE" ? "success" : status === "INACTIVE" ? "warning" : "neutral";
}

function Sessions({ data }: { data: Data }) {
  const [staff, setStaff] = useState<BoStaffRecord[]>([]);
  const [owners, setOwners] = useState<Record<string, BoSessionLearningOwner | null>>({});
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [loadingOwners, setLoadingOwners] = useState(true);
  const [ownerLoadError, setOwnerLoadError] = useState("");
  const [savingSessionId, setSavingSessionId] = useState<string | null>(null);
  const [bulkSelections, setBulkSelections] = useState<Record<string, string>>({});
  const [bulkBusy, setBulkBusy] = useState<string | null>(null);
  const [bulkStatus, setBulkStatus] = useState<Record<string, string>>({});
  const [syllabusBindings, setSyllabusBindings] = useState<Record<string, BoSessionSyllabusBindingProjection>>({});
  const [syllabusSelections, setSyllabusSelections] = useState<Record<string, string>>({});
  const [syllabusReasons, setSyllabusReasons] = useState<Record<string, string>>({});
  const [syllabusErrors, setSyllabusErrors] = useState<Record<string, string>>({});
  const [loadingSyllabusBindings, setLoadingSyllabusBindings] = useState(true);
  const [syllabusLoadError, setSyllabusLoadError] = useState("");
  const [savingSyllabusSessionId, setSavingSyllabusSessionId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingOwners(true);
    setOwnerLoadError("");
    void Promise.all([
      boApi.staffRecords(),
      Promise.all(data.sessions.map(async (session) => [session.id, (await boApi.learningOwner(session.id)).owner] as const)),
    ]).then(([staffRows, ownerPairs]) => {
      if (!active) return;
      const activeStaff = staffRows.filter((item) => item.status === "active");
      const ownerMap = Object.fromEntries(ownerPairs) as Record<string, BoSessionLearningOwner | null>;
      setStaff(activeStaff);
      setOwners(ownerMap);
      setSelections(Object.fromEntries(data.sessions.map((session) => [session.id, ownerMap[session.id]?.staffMemberId ?? ""])));
      setLoadingOwners(false);
    }).catch((error: unknown) => {
      if (!active) return;
      setOwnerLoadError(error instanceof Error ? error.message : "Learning Owner readiness could not be loaded.");
      setLoadingOwners(false);
    });
    return () => { active = false; };
  }, [data.sessions]);

  useEffect(() => {
    let active = true;
    setLoadingSyllabusBindings(true);
    setSyllabusLoadError("");
    void Promise.all(data.sessions.map(async (session) => [session.id, await boApi.sessionSyllabusBinding(session.id)] as const))
      .then((pairs) => {
        if (!active) return;
        const map = Object.fromEntries(pairs) as Record<string, BoSessionSyllabusBindingProjection>;
        setSyllabusBindings(map);
        setSyllabusSelections(Object.fromEntries(data.sessions.map((session) => [session.id, map[session.id]?.learningSyllabusVersionId ?? ""])));
        setLoadingSyllabusBindings(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setSyllabusLoadError(error instanceof Error ? error.message : "Session curriculum binding readiness could not be loaded.");
        setLoadingSyllabusBindings(false);
      });
    return () => { active = false; };
  }, [data.sessions]);

  const orderedSessions = useMemo(() => [...data.sessions].sort((left, right) => {
    const ownerDelta = Number(Boolean(owners[left.id])) - Number(Boolean(owners[right.id]));
    return ownerDelta || left.startsAt.localeCompare(right.startsAt);
  }), [data.sessions, owners]);
  const unassignedCount = data.sessions.filter((session) => !owners[session.id]).length;
  const ownerGroups = useMemo(() => buildUnassignedOwnerGroups(data.sessions, owners), [data.sessions, owners]);
  const readinessCounts = useMemo(() => attendanceReadinessCounts(data.sessions, owners), [data.sessions, owners]);

  async function assignGroup(group: BoLearningOwnerBulkGroup) {
    const selected = bulkSelections[group.key] ?? "";
    if (!selected || !group.sessionIds.length) return;
    const first = data.sessions.find((item) => item.id === group.sessionIds[0]);
    const label = group.runningClassId ? className(data.classes, group.runningClassId) : first ? sessionLabel(first, data) : "Session";
    if (!confirm(`Gán ${selectedStaffLabel(staff, selected)} làm Learning Owner cho ${group.sessionIds.length} Session chưa được gán của ${label}?`)) return;
    setBulkBusy(group.key);
    setBulkStatus((value) => ({ ...value, [group.key]: "" }));
    const successes: Record<string, BoSessionLearningOwner> = {};
    const failures: Record<string, string> = {};
    for (const sessionId of group.sessionIds) {
      try { successes[sessionId] = await boApi.assignLearningOwner(sessionId, { staffMemberId: selected, reason: "Assigned from BO Running Class bulk queue" }, `learning-owner-bulk:${group.key}:${sessionId}:${selected}:${crypto.randomUUID()}`); }
      catch (error) { failures[sessionId] = error instanceof Error ? error.message : "Learning Owner could not be saved."; }
    }
    setOwners((value) => ({ ...value, ...successes }));
    setSelections((value) => ({ ...value, ...Object.fromEntries(Object.keys(successes).map((sessionId) => [sessionId, selected])) }));
    const cleared = Object.fromEntries(Object.keys(successes).map((sessionId) => [sessionId, ""]));
    setRowErrors((value) => ({ ...value, ...cleared, ...failures }));
    const failed = Object.keys(failures).length;
    setBulkStatus((value) => ({ ...value, [group.key]: failed ? `${Object.keys(successes).length}/${group.sessionIds.length} đã gán · ${failed} Session cần xử lý riêng` : `${group.sessionIds.length} Session đã được gán` }));
    setBulkBusy(null);
  }

  async function saveOwner(session: OperationalSession) {
    const selected = selections[session.id] ?? "";
    const current = owners[session.id] ?? null;
    const reason = (reasons[session.id] ?? "").trim();
    const changing = Boolean(current && current.staffMemberId !== selected);
    if (!selected) return;
    if (changing && !reason) {
      setRowErrors((value) => ({ ...value, [session.id]: "Handoff reason is required when changing Learning Owner." }));
      return;
    }
    setSavingSessionId(session.id);
    setRowErrors((value) => ({ ...value, [session.id]: "" }));
    try {
      const next = await boApi.assignLearningOwner(session.id, {
        staffMemberId: selected,
        ...(current ? { expectedVersion: current.version } : {}),
        reason: changing ? reason : "Assigned from BO Session queue",
      }, `learning-owner:${session.id}:${selected}:${current?.version ?? 0}:${crypto.randomUUID()}`);
      setOwners((value) => ({ ...value, [session.id]: next }));
      setReasons((value) => ({ ...value, [session.id]: "" }));
    } catch (error) {
      setRowErrors((value) => ({ ...value, [session.id]: error instanceof Error ? error.message : "Learning Owner could not be saved." }));
    } finally {
      setSavingSessionId(null);
    }
  }

  async function saveSyllabusBinding(session: OperationalSession) {
    const projection = syllabusBindings[session.id];
    const selected = syllabusSelections[session.id] ?? "";
    const reason = (syllabusReasons[session.id] ?? "").trim();
    if (!projection || projection.bindingState === "FROZEN" || !selected) return;
    const changing = Boolean(projection.learningSyllabusVersionId && projection.learningSyllabusVersionId !== selected);
    if (changing && !reason) {
      setSyllabusErrors((value) => ({ ...value, [session.id]: "Correction reason is required when changing the exact published version." }));
      return;
    }
    setSavingSyllabusSessionId(session.id);
    setSyllabusErrors((value) => ({ ...value, [session.id]: "" }));
    try {
      await boApi.bindSessionSyllabus(session.id, {
        learningSyllabusVersionId: selected,
        expectedSessionVersion: projection.sessionVersion,
        ...(changing ? { correctionReason: reason } : {}),
      }, `session-syllabus:${session.id}:${projection.sessionVersion}:${selected}:${crypto.randomUUID()}`);
      const refreshed = await boApi.sessionSyllabusBinding(session.id);
      setSyllabusBindings((value) => ({ ...value, [session.id]: refreshed }));
      setSyllabusSelections((value) => ({ ...value, [session.id]: refreshed.learningSyllabusVersionId ?? "" }));
      setSyllabusReasons((value) => ({ ...value, [session.id]: "" }));
    } catch (error) {
      setSyllabusErrors((value) => ({ ...value, [session.id]: error instanceof Error ? error.message : "Exact Session curriculum could not be saved." }));
    } finally {
      setSavingSyllabusSessionId(null);
    }
  }

  return (
    <Page title="Sessions" subtitle="Dated occurrences with capacity, linked curriculum, and Learning Owner readiness.">
      <Panel title="Session curriculum binding" hint="Bind one exact published shared SyllabusVersion. No latest/first fallback is selected for you." mode="write">
        {loadingSyllabusBindings ? <Loading compact /> : syllabusLoadError ? <ErrorState message={syllabusLoadError} requestId={null} compact /> : (
          <div className={styles.ownerQueue}>
            {orderedSessions.map((session) => {
              const projection = syllabusBindings[session.id];
              if (!projection) return null;
              const selected = syllabusSelections[session.id] ?? "";
              const currentId = projection.learningSyllabusVersionId;
              const changing = Boolean(currentId && selected && selected !== currentId);
              const reason = (syllabusReasons[session.id] ?? "").trim();
              const frozen = projection.bindingState === "FROZEN";
              const currentMissingFromCandidates = projection.current && !projection.candidates.some((candidate) => candidate.learningSyllabusVersionId === projection.current?.learningSyllabusVersionId);
              const disabled = frozen || !selected || selected === currentId || savingSyllabusSessionId === session.id || (changing && !reason);
              return <article className={styles.ownerRow} key={`syllabus-${session.id}`} data-binding-state={projection.bindingState}>
                <div className={styles.ownerMeta}>
                  <strong>{sessionLabel(session, data)}</strong>
                  <span>{pathName(data.paths, session.pathProgramId)} · <Status value={projection.bindingState} /></span>
                  <small>{projection.current ? `Exact: ${projection.current.title} · v${projection.current.versionNumber}` : "Chưa bind exact published SyllabusVersion"}</small>
                  {frozen ? <small className={styles.ownerReadiness}>{projection.hasParticipation ? "Frozen: Session đã có Participation; curriculum history không thể đổi." : `Frozen: Session status là ${projection.sessionStatus}.`}</small> : <small className={styles.ownerReadiness}>{projection.candidates.length ? `${projection.candidates.length} exact published candidate${projection.candidates.length === 1 ? "" : "s"}.` : "Không có published candidate tương thích với Path hiện tại."}</small>}
                </div>
                <div className={styles.ownerControls}>
                  <label className={styles.field}>Exact published version
                    <select disabled={frozen} value={selected} onChange={(event) => setSyllabusSelections((value) => ({ ...value, [session.id]: event.target.value }))}>
                      <option value="">Chọn exact version…</option>
                      {currentMissingFromCandidates && projection.current ? <option value={projection.current.learningSyllabusVersionId}>{projection.current.title} · v{projection.current.versionNumber} · current historical</option> : null}
                      {projection.candidates.map((candidate) => <option key={candidate.learningSyllabusVersionId} value={candidate.learningSyllabusVersionId}>{candidate.title} · v{candidate.versionNumber}</option>)}
                    </select>
                  </label>
                  {changing ? <label className={styles.field}>Correction reason<input value={syllabusReasons[session.id] ?? ""} onChange={(event) => setSyllabusReasons((value) => ({ ...value, [session.id]: event.target.value }))} placeholder="Why is this dated Session changing version?" /></label> : <div />}
                  <button className={styles.primaryButton} disabled={disabled} onClick={() => void saveSyllabusBinding(session)}>{savingSyllabusSessionId === session.id ? "Saving…" : currentId ? "Change exact version" : "Bind exact version"}</button>
                </div>
                {syllabusErrors[session.id] ? <p className={styles.ownerError}>{syllabusErrors[session.id]}</p> : null}
              </article>;
            })}
          </div>
        )}
      </Panel>
      <Panel title={`Attendance unlock · ${readinessCounts.needsOwnerOnly} chỉ thiếu Owner`} hint={`${readinessCounts.presentReady} ready · ${readinessCounts.needsSyllabus} blocked bởi Syllabus · ${unassignedCount} Session chưa có owner tổng cộng.`} mode="write">
        {loadingOwners ? <Loading compact /> : ownerLoadError ? <ErrorState message={ownerLoadError} requestId={null} compact /> : !staff.length ? <Empty text="No active StaffMember is available for Learning Owner assignment." /> : (
          <div className={styles.ownerQueue}>
            {ownerGroups.length ? <section className={styles.ownerBulk}><div className={styles.ownerBulkHead}><div><strong>Gán nhanh để mở Attendance</strong><small>Chỉ gồm Session có primary Syllabus và chưa có owner; Syllabus-blocked Session không xuất hiện ở đây.</small></div></div>{ownerGroups.map((group) => { const label = group.runningClassId ? className(data.classes, group.runningClassId) : "Session độc lập"; const selected = bulkSelections[group.key] ?? ""; return <div className={styles.ownerBulkRow} key={group.key}><div><strong>{label}</strong><small>{pathName(data.paths, group.pathProgramId)} · {group.sessionIds.length} Session chưa gán</small></div><label className={styles.field}>Learning Owner<select value={selected} onChange={(event) => setBulkSelections((value) => ({ ...value, [group.key]: event.target.value }))}><option value="">Chọn owner…</option>{staff.map((item) => <option key={item.id} value={item.id}>{item.displayLabel}{item.roleLabel ? ` · ${item.roleLabel}` : ""}</option>)}</select></label><button className={styles.secondaryButton} disabled={!selected || bulkBusy === group.key} onClick={() => void assignGroup(group)}>{bulkBusy === group.key ? "Đang gán…" : `Gán ${group.sessionIds.length} Session`}</button>{bulkStatus[group.key] ? <small className={styles.ownerBulkStatus}>{bulkStatus[group.key]}</small> : null}</div>; })}</section> : null}
            {orderedSessions.map((session) => {
              const current = owners[session.id] ?? null;
              const selected = selections[session.id] ?? "";
              const changing = Boolean(current && current.staffMemberId !== selected);
              const currentStaff = current ? staff.find((item) => item.id === current.staffMemberId) : null;
              const readiness = attendanceReadinessState(session, current);
              const disabled = !selected || savingSessionId === session.id || selected === current?.staffMemberId || (changing && !(reasons[session.id] ?? "").trim());
              return (
                <article className={styles.ownerRow} key={session.id}>
                  <div className={styles.ownerMeta}>
                    <strong>{sessionLabel(session, data)}</strong>
                    <span>{pathName(data.paths, session.pathProgramId)} · {syllabusBindings[session.id]?.current?.title ?? (session.syllabusId ? "Primary syllabus bound" : "Primary syllabus unbound")}</span>
                    <small>{current ? `Owner: ${currentStaff?.displayLabel ?? current.staffMemberId} · v${current.version}` : "Owner chưa được gán"}</small>
                    <small className={styles.ownerReadiness}>{readiness === "PRESENT_READY" ? "Attendance PRESENT ready" : readiness === "NEEDS_OWNER" ? "Attendance PRESENT · chỉ còn thiếu Learning Owner" : readiness === "NEEDS_SYLLABUS" ? "Attendance PRESENT blocked · thiếu primary Syllabus" : "Ngoài upcoming Attendance scope"}</small>
                  </div>
                  <div className={styles.ownerControls}>
                    <label className={styles.field}>Learning Owner
                      <select value={selected} onChange={(event) => setSelections((value) => ({ ...value, [session.id]: event.target.value }))}>
                        {staff.map((item) => <option key={item.id} value={item.id}>{item.displayLabel}{item.roleLabel ? ` · ${item.roleLabel}` : ""}</option>)}
                      </select>
                    </label>
                    {changing ? <label className={styles.field}>Handoff reason<input value={reasons[session.id] ?? ""} onChange={(event) => setReasons((value) => ({ ...value, [session.id]: event.target.value }))} placeholder="Why is ownership changing?" /></label> : null}
                    <button className={styles.primaryButton} disabled={disabled} onClick={() => void saveOwner(session)}>{savingSessionId === session.id ? "Saving…" : current ? "Change owner" : "Assign owner"}</button>
                  </div>
                  {rowErrors[session.id] ? <p className={styles.ownerError}>{rowErrors[session.id]}</p> : null}
                </article>
              );
            })}
          </div>
        )}
      </Panel>
      <Panel title={`${data.sessions.length} upcoming sessions`} hint="Canonical Delivery snapshot from Core.">
        {data.sessions.length ? <SessionTable sessions={data.sessions} data={data} /> : <Empty text="No upcoming sessions." />}
      </Panel>
    </Page>
  );
}

function Registrations({ data }: { data: Data }) {
  const [sessionId, setSessionId] = useState(data.sessions[0]?.id ?? "");
  const [state, setState] = useState<{ loading: boolean; rows: BoRegistration[]; error: string }>({ loading: false, rows: [], error: "" });

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    setState({ loading: true, rows: [], error: "" });
    void boApi.registrations(sessionId)
      .then((rows) => { if (active) setState({ loading: false, rows, error: "" }); })
      .catch((error: unknown) => { if (active) setState({ loading: false, rows: [], error: error instanceof Error ? error.message : "Registrations could not be loaded." }); });
    return () => { active = false; };
  }, [sessionId]);

  return (
    <Page title="Registrations" subtitle="Canonical Participation registrations filtered by canonical Session.">
      <Panel title="Session registrations" hint="Read through the canonical Session-scoped Participation contract.">
        {data.sessions.length ? (
          <>
            <label className={styles.filterLabel}>Session
              <select value={sessionId} onChange={(event) => setSessionId(event.target.value)}>
                {data.sessions.map((session) => <option value={session.id} key={session.id}>{sessionLabel(session, data)}</option>)}
              </select>
            </label>
            {state.loading ? <Loading compact /> : state.error ? <ErrorState message={state.error} requestId={null} compact /> : state.rows.length ? (
              <Table headers={["Learner", "Contact", "Submitted", "Status", "Canonical ID"]}>
                {state.rows.map((item) => (
                  <tr key={item.id}>
                    <th scope="row">{item.displayName}<small>{registrationBirthLabel(item)}</small></th>
                    <td>{item.guardianDisplayName ?? item.contactType}<small>{item.normalizedContactValue}</small></td>
                    <td>{dateTime(item.createdAt)}</td>
                    <td><Status value={item.status} /></td>
                    <td><Id value={item.id} /></td>
                  </tr>
                ))}
              </Table>
            ) : <Empty text="No registrations for this Session." />}
          </>
        ) : <Empty text="No upcoming Sessions are available for registration review." />}
      </Panel>
    </Page>
  );
}

function CanonicalCatalogNotice() {
  return (
    <Page title="Syllabus / Programs" subtitle="Shared curriculum authoring is served by the canonical Learning Syllabus desk.">
      <Panel title="Legacy catalog projection retired" hint="This route no longer calls /path-programs or /syllabi compatibility endpoints.">
        <Empty text="Use the Syllabus workspace for canonical shared Learning Syllabus data." />
      </Panel>
    </Page>
  );
}

function SessionTable({ sessions, data }: { sessions: OperationalSession[]; data: Data }) {
  return (
    <Table headers={["When", "Class / Program", "Primary syllabus", "Capacity snapshot", "Status", "Canonical ID"]}>
      {sessions.map((session) => (
        <tr key={session.id}>
          <td>{dateTime(session.startsAt, session.timeZone)}<small>{session.localDate}</small></td>
          <th scope="row">{className(data.classes, session.runningClassId)}<small>{pathName(data.paths, session.pathProgramId)}</small></th>
          <td>{session.syllabusId ? "Bound" : "Unbound"}</td>
          <td>{session.optimalConcurrentCapacity ?? "—"}{session.hardConcurrentCapacity ? ` / ${session.hardConcurrentCapacity} hard` : ""}</td>
          <td><Status value={session.status} /></td>
          <td><Id value={session.id} /></td>
        </tr>
      ))}
    </Table>
  );
}

function Page({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <section className={styles.page}><header className={styles.heading}><h1><LocalizedModuleTitle label={title} /></h1>{subtitle ? <p>{subtitle}</p> : null}</header>{children}</section>;
}
function Panel({ title, hint, children, mode = "read" }: { title: string; hint: string; children: ReactNode; mode?: "read" | "write" }) {
  return <section className={styles.panel}><div className={styles.panelHeading}><div><h2>{title}</h2><p>{hint}</p></div><span className={mode === "write" ? styles.writePill : styles.readOnly}>{mode === "write" ? "Controlled write" : "Read only"}</span></div>{children}</section>;
}
function Metric({ label, value }: { label: string; value: number }) { return <article className={styles.metric}><span>{label}</span><strong>{value}</strong></article>; }
function Table({ headers, children }: { headers: string[]; children: ReactNode }) { return <div className={styles.tableWrap}><table><thead><tr>{headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead><tbody>{children}</tbody></table></div>; }
function Loading({ compact = false }: { compact?: boolean }) { return <div className={`${styles.state} ${compact ? styles.compactState : ""}`} aria-busy="true"><strong>Loading canonical data…</strong><span>Core is resolving the current BO projection.</span></div>; }
function ErrorState({ message, requestId, compact = false }: { message: string; requestId: string | null; compact?: boolean }) { return <div className={`${styles.state} ${styles.errorState} ${compact ? styles.compactState : ""}`} role="alert"><strong>Unable to load this BO view</strong><span>{message}</span>{requestId ? <Id value={`Request ${requestId}`} /> : null}</div>; }
function Empty({ text }: { text: string }) { return <div className={styles.empty}>{text}</div>; }
function Status({ value }: { value: string }) { return <span className={styles.statusPill}>{value.replaceAll("_", " ")}</span>; }
function Id({ value }: { value: string }) { return <code className={styles.id}>{value}</code>; }
function pathName(paths: F3Path[], id: string | null) { return paths.find((item) => item.id === id)?.displayName ?? "Unlinked Path"; }
function className(classes: F3RunningClass[], id: string | null) { return classes.find((item) => item.id === id)?.operationalName ?? "Unlinked class"; }
function dateTime(value: string, timeZone = "Asia/Ho_Chi_Minh") { return new Intl.DateTimeFormat("en-GB", { timeZone, dateStyle: "medium", timeStyle: "short" }).format(new Date(value)); }
function sessionLabel(session: OperationalSession, data: Data) { return `${dateTime(session.startsAt, session.timeZone)} · ${className(data.classes, session.runningClassId)}`; }
function selectedStaffLabel(staff: BoStaffRecord[], id: string) { return staff.find((item) => item.id === id)?.displayLabel ?? "StaffMember đã chọn"; }
function registrationBirthLabel(item: BoRegistration) {
  const month = String(item.birthMonth).padStart(2, "0");
  return item.birthPrecision === "FULL_DATE" && item.birthDay
    ? `${item.birthYear}-${month}-${String(item.birthDay).padStart(2, "0")}`
    : `${item.birthYear}-${month}`;
}
