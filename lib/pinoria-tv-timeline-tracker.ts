/** PAP-3170 · Epic PAP-650 (Pinoria TV).
 * Lightweight, PII-free continuous timeline tracker for diagnosing Welcome /
 * Gift / Farewell timing, simultaneous check-in gaps, and SSE reconnects.
 *
 * - Keeps the last MAX_TIMELINE_ENTRIES entries in memory (and on
 *   globalThis.__pinoTvTimeline for live inspection).
 * - Never stores display names, tokens, cookies, or full student IDs (uses shortRef).
 * - Emits a single compact [PinoriaTV:Timeline] console.info line per event.
 * - Optional ?debug=1 overlay renders only when explicitly requested by QA.
 */

export const MAX_TIMELINE_ENTRIES = 100;

export type TvTimelineEventType =
  | "POLL_SNAPSHOT_RECONNECT"
  | "POLL_GAP"
  | "POLL_RECONCILE"
  | "POLL_ERROR"
  | "ENQUEUE_EVENT"
  | "ENQUEUE_SKIPPED"
  | "SCENE_WAIT_TIMEOUT"
  | "SCENE_START"
  | "SCENE_END"
  | "GIFT_FETCH";

export type TvTimelineEntry = Readonly<{
  at: string;
  ts: number;
  type: TvTimelineEventType;
  seq?: string;
  kind?: string;
  phase?: string;
  visitRef?: string;
  cursorBefore?: number;
  cursorAfter?: number;
  durationMs?: number;
  lagMs?: number;
  httpStatus?: number;
  itemCount?: number;
  decodeOk?: boolean;
  keptCount?: number;
  droppedCount?: number;
  queueLen?: number;
  reason?: string;
}>;

export type TvTimelineInput = Omit<TvTimelineEntry, "at" | "ts">;

declare global {
  var __pinoTvTimeline: TvTimelineEntry[] | undefined;
}

const listeners = new Set<() => void>();

/** Short non-PII reference (last 8 chars of an opaque ID/UUID). */
export function shortRef(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.length <= 8 ? trimmed : trimmed.slice(-8);
}

function buffer(): TvTimelineEntry[] {
  if (!Array.isArray(globalThis.__pinoTvTimeline)) {
    globalThis.__pinoTvTimeline = [];
  }
  return globalThis.__pinoTvTimeline;
}

export function recordTvTimeline(input: TvTimelineInput, nowMs = Date.now()): TvTimelineEntry {
  const entry: TvTimelineEntry = {
    at: new Date(nowMs).toISOString(),
    ts: nowMs,
    ...input,
  };
  const list = buffer();
  list.push(entry);
  if (list.length > MAX_TIMELINE_ENTRIES) {
    list.splice(0, list.length - MAX_TIMELINE_ENTRIES);
  }
  if (typeof console !== "undefined" && typeof console.info === "function") {
    try {
      console.info("[PinoriaTV:Timeline]", JSON.stringify(entry));
    } catch {
      // Never break TV rendering because of diagnostics.
    }
  }
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber errors.
    }
  }
  return entry;
}

export function getTvTimeline(): readonly TvTimelineEntry[] {
  return [...buffer()];
}

export function clearTvTimeline(): void {
  globalThis.__pinoTvTimeline = [];
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber errors.
    }
  }
}

export function subscribeTvTimeline(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function formatTimelineRow(entry: TvTimelineEntry): string {
  const time = entry.at.slice(11, 23);
  const parts = [time, entry.type];
  if (entry.kind) parts.push(entry.kind);
  if (entry.phase) parts.push(entry.phase);
  if (entry.seq) parts.push(`#${entry.seq}`);
  if (entry.visitRef) parts.push(`v:${entry.visitRef}`);
  if (entry.cursorBefore !== undefined || entry.cursorAfter !== undefined) {
    parts.push(`c:${entry.cursorBefore ?? "?"}->${entry.cursorAfter ?? "?"}`);
  }
  if (entry.durationMs !== undefined) parts.push(`${entry.durationMs}ms`);
  if (entry.lagMs !== undefined) parts.push(`lag:${entry.lagMs}ms`);
  if (entry.httpStatus !== undefined) parts.push(`http:${entry.httpStatus}`);
  if (entry.itemCount !== undefined) parts.push(`items:${entry.itemCount}`);
  if (entry.decodeOk !== undefined) parts.push(`decode:${entry.decodeOk ? "ok" : "fail"}`);
  if (entry.keptCount !== undefined) parts.push(`kept:${entry.keptCount}`);
  if (entry.droppedCount !== undefined) parts.push(`drop:${entry.droppedCount}`);
  if (entry.queueLen !== undefined) parts.push(`q:${entry.queueLen}`);
  if (entry.reason) parts.push(`(${entry.reason})`);
  return parts.join(" ");
}
