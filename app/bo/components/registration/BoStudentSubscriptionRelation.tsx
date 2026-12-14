"use client";

import { useEffect, useState } from "react";
import { readStudentRelationLifecycle } from "@/lib/bo-student-center-api";
import { type BoModule, type BoRecord, type BoTableState } from "@/lib/bo-registration";
import { studentSubscriptionRows, studentSubscriptionTableState } from "@/lib/bo-student-subscription-rows";
import school from "@/public/bo-authority-source/school-adapters.js";
import { BoDataTable } from "./BoDataTable";
import { BoQuickView } from "./BoQuickView";
import { BoTableSettings, type BoSavedView } from "./BoTableSettings";

type Load =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; rows: BoRecord[] };

export const subscriptionModule: BoModule = {
  ...school.modules.subscriptions,
  fields: school.modules.subscriptions.fields.filter(field => field.key !== "remaining").flatMap(field =>
    field.key === "weekly" ? [field, { key: "termWeeks", label: "Kỳ hạn (tuần)", type: "number" as const, icon: "#", w: 125 }] :
    [field.key === "start" ? { ...field, label: "Ngày bắt đầu" } : field]),
};

/** Native V2.5 grid/drawer reused inside the active /bo Student Full Detail. Read-only. */
export function BoStudentSubscriptionRelation({
  studentId, centerId, onFullDetail,
}: {
  studentId: string;
  centerId: string;
  onFullDetail: (record: BoRecord) => void;
}) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [drawer, setDrawer] = useState<BoRecord | null>(null);
  const [table, setTable] = useState<BoTableState>(() => studentSubscriptionTableState(subscriptionModule.fields));
  const [page, setPage] = useState(1);
  const [filterOpen, setFilterOpen] = useState(false);
  const [settings, setSettings] = useState<string | null>(null);
  const [views, setViews] = useState<BoSavedView[]>([]);
  const [activeView, setActiveView] = useState<string | null>(null);

  useEffect(() => {
    const controller=new AbortController();
    setLoad({ state: "loading" });
    setDrawer(null);
    if(!centerId){setLoad({state:"error",message:"C\u01a1 s\u1edf ch\u01b0a \u0111\u01b0\u1ee3c x\u00e1c th\u1ef1c."});return;}
    void readStudentRelationLifecycle(studentId,centerId,controller.signal).then(data => {
      if (!controller.signal.aborted) setLoad({ state: "ready", rows: studentSubscriptionRows(data, studentId) });
    }).catch((err: unknown) => {
      if (!controller.signal.aborted) setLoad({ state: "error", message: err instanceof Error ? err.message : "Không thể tải Subscription." });
    });
    return () => controller.abort();
  }, [studentId,centerId]);

  const update = (patch: Partial<BoTableState>) => {
    setTable(current => ({ ...current, ...patch }));
    setActiveView(null);
    setPage(1);
  };

  return <>

    <BoDataTable
      module={subscriptionModule}
      showChrome={false}
      rows={load.state === "ready" ? load.rows : []}
      loadState={load.state === "error" ? load.message : load.state}
      value={table}
      update={update}
      page={page}
      setPage={setPage}
      onOpen={setDrawer}
      selected={drawer?.id}
      onSettings={setSettings}
      filterOpen={filterOpen}
      setFilterOpen={setFilterOpen}
      views={views}
      changeViews={setViews}
      activeView={activeView}
      applyView={view => {
        setTable(view?.state ?? studentSubscriptionTableState(subscriptionModule.fields));
        setActiveView(view?.id ?? null);
        setPage(1);
      }}
      reset={() => update(studentSubscriptionTableState(subscriptionModule.fields))}
      undo={() => {}}
      canUndo={false}
    />
    {drawer ? <BoQuickView
      module={subscriptionModule}
      record={drawer}
      onClose={() => setDrawer(null)}
      onDetail={() => { onFullDetail(drawer); setDrawer(null); }}
    /> : null}
    {settings ? <BoTableSettings
      screen={settings}
      setScreen={setSettings}
      onClose={() => setSettings(null)}
      fields={subscriptionModule.fields}
      rows={load.state === "ready" ? load.rows : []}
      value={table}
      update={update}
      views={views}
      setViews={setViews}
      applyView={view => { setTable(view.state); setActiveView(view.id); }}
    /> : null}
  </>;
}
