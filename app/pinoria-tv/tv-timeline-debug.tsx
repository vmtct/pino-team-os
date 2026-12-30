"use client";

import { useEffect, useState } from "react";
import {
  clearTvTimeline,
  formatTimelineRow,
  getTvTimeline,
  subscribeTvTimeline,
  type TvTimelineEntry,
} from "@/lib/pinoria-tv-timeline-tracker";

/** Opt-in QA diagnostics overlay (?debug=1). Renders nothing in normal TV mode. */
export function TvTimelineDebugOverlay() {
  const [enabled, setEnabled] = useState(false);
  const [entries, setEntries] = useState<readonly TvTimelineEntry[]>([]);

  useEffect(() => {
    const isDebug = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("debug") === "1";
    setEnabled(isDebug);
    if (!isDebug) return;
    setEntries(getTvTimeline());
    return subscribeTvTimeline(() => setEntries(getTvTimeline()));
  }, []);

  if (!enabled) return null;

  const recent = entries.slice(-12).reverse();
  return (
    <aside
      aria-label="Pinoria TV Timeline Debug"
      data-tv-timeline-debug="true"
      style={{
        position: "fixed",
        right: 12,
        bottom: 12,
        zIndex: 9999,
        maxWidth: 520,
        maxHeight: 280,
        overflow: "auto",
        padding: "8px 10px",
        borderRadius: 8,
        background: "rgba(15, 23, 42, 0.88)",
        color: "#e2e8f0",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: 11,
        lineHeight: 1.45,
        boxShadow: "0 6px 20px rgba(0,0,0,0.45)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
        <strong>Pinoria TV Timeline ({entries.length})</strong>
        <button
          type="button"
          onClick={() => clearTvTimeline()}
          style={{
            background: "rgba(255,255,255,0.14)",
            color: "#fff",
            border: "none",
            borderRadius: 4,
            padding: "2px 6px",
            fontSize: 10,
            cursor: "pointer",
          }}
        >
          Clear
        </button>
      </div>
      {recent.length === 0 ? (
        <div style={{ opacity: 0.7 }}>Waiting for events…</div>
      ) : (
        recent.map((entry, idx) => (
          <div key={`${entry.ts}-${entry.type}-${idx}`} style={{ whiteSpace: "nowrap" }}>
            {formatTimelineRow(entry)}
          </div>
        ))
      )}
    </aside>
  );
}
