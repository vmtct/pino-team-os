"use client";

import { useEffect, useState } from "react";
import { readStudentRelationLifecycle } from "@/lib/bo-student-center-api";
import { latestStudentSubscription } from "@/lib/bo-student-latest-subscription";
import type { BoRecord } from "@/lib/bo-registration";
import { BoValue } from "./BoValue";
import { subscriptionModule } from "./BoStudentSubscriptionRelation";

type Load =
  | { state: "loading" }
  | { state: "ready"; subscription: BoRecord | null }
  | { state: "error"; message: string };

/** BO-only, read-only extension of the existing Student Quick View Drawer. */
export function BoStudentLatestSubscription({ studentId, centerId }: { studentId: string; centerId: string }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller=new AbortController();
    setLoad({ state:"loading" });
    if(!centerId){setLoad({state:"error",message:"C\u01a1 s\u1edf ch\u01b0a \u0111\u01b0\u1ee3c x\u00e1c th\u1ef1c."});return;}
    void readStudentRelationLifecycle(studentId,centerId,controller.signal).then(lifecycle => {
      if (!controller.signal.aborted) setLoad({ state: "ready", subscription: latestStudentSubscription(lifecycle, studentId) });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setLoad({
        state: "error",
        message: error instanceof Error ? error.message : "Không thể tải Subscription.",
      });
    });
    return () => controller.abort();
  }, [studentId, centerId, retry]);

  const properties = [
    ["path", "Path"],
    ["status", "Trạng thái"],
    ["start", "Ngày bắt đầu"],
    ["end", "Ngày kết thúc"],
    ["weekly", "Buổi / tuần"],
    ["id", "Subscription ID"],
  ] as const;

  return <section className="property-section" aria-label="Subscription mới nhất" data-student-latest-subscription>
    <h3>Subscription mới nhất</h3>
    {load.state === "loading"
      ? <p role="status" className="settings-hint">Đang tải Subscription…</p>
      : load.state === "error"
      ? <div className="edit-error" role="alert">
          {load.message} <button type="button" onClick={() => { setLoad({ state: "loading" }); setRetry(n => n + 1); }}>Thử lại</button>
        </div>
      : load.subscription === null
      ? <p role="status" className="settings-hint">Học viên chưa có Subscription.</p>
      : properties.map(([key, label]) => {
        const field = subscriptionModule.fields.find(f => f.key === key);
        if (!field) return null;
        return <div className="property-row" key={key}>
          <div className="property-label"><small>{field.icon}</small>{label}</div>
          <div className="property-control" aria-label={label}>
            <BoValue field={field} value={load.subscription![key]} />
          </div>
        </div>;
      })}
  </section>;
}
