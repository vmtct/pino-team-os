"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BoNewsApiError,
  RESPONSE_CATEGORIES,
  fetchBoNewsDetail,
  fetchBoNewsList,
  postBoNewsResponse,
  type NewsBlock,
  type NewsBriefingDetail,
  type NewsBriefingStatus,
  type NewsBriefingSummary,
  type NewsCategory,
  type NewsPriority,
  type NewsResponse,
  type RichSegment,
} from "@/lib/bo-news-api";
import { useBoCenterSelection } from "../components/registration/BoCenterSelection";
import styles from "./BoNewsModule.module.css";

type ViewTab = "action" | "all" | "open" | "closed";

const VIEW_TABS: readonly { id: ViewTab; label: string }[] = [
  { id: "action", label: "Cần xử lý" },
  { id: "all", label: "Tất cả" },
  { id: "open", label: "Tồn đọng" },
  { id: "closed", label: "Đã đóng" },
];

const vnDateTimeFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function formatDateVi(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatDateTimeVi(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return vnDateTimeFormatter.format(d);
}

function statusLabel(status: NewsBriefingStatus): string {
  return status === "CLOSED" ? "Đã đóng" : "Đang mở";
}

function statusBadgeStyle(status: NewsBriefingStatus): CSSProperties {
  return status === "CLOSED"
    ? { background: "#e3f0e5", color: "#316439" }
    : { background: "#fff0cf", color: "#8c5308" };
}

function priorityStyle(p: NewsPriority): CSSProperties {
  if (p === "P0") return { background: "#b8322f", color: "#ffffff" };
  if (p === "P1") return { background: "#b45309", color: "#ffffff" };
  if (p === "P2") return { background: "#e8f0fe", color: "#1d4ed8" };
  return { background: "#ece7df", color: "#5e574f" };
}

function blockDerivedStatus(responses: readonly NewsResponse[]): {
  label: string;
  accepted: boolean;
  hasResponse: boolean;
} {
  const accepted = responses.some(
    (r) => r.author_role === "FOUNDER" && r.decision === "Chấp thuận"
  );
  if (accepted) return { label: "Đã chấp thuận", accepted: true, hasResponse: responses.length > 0 };
  const needsInfo = responses.some(
    (r) => r.author_role === "FOUNDER" && r.decision === "Bổ sung"
  );
  if (needsInfo) return { label: "Cần bổ sung", accepted: false, hasResponse: true };
  if (responses.some((r) => r.author_role === "MANAGER")) {
    return { label: "Đã giải trình", accepted: false, hasResponse: true };
  }
  return { label: "Chưa giải trình", accepted: false, hasResponse: responses.length > 0 };
}

function isSafeHref(href: string): boolean {
  return href.startsWith("/bo/") || href.startsWith("/ho/") || href.startsWith("https://");
}

function RichText({
  segments,
  fallback,
}: {
  segments?: RichSegment[] | undefined;
  fallback?: string | undefined;
}) {
  if (!segments || segments.length === 0) return <>{fallback ?? ""}</>;
  return (
    <>
      {segments.map((seg, i) => {
        if (typeof seg === "string") return <span key={i}>{seg}</span>;
        if (!isSafeHref(seg.href)) return <span key={i}>{seg.label}</span>;
        const isList = seg.kind === "list";
        const linkStyle: CSSProperties = {
          color: isList ? "#485966" : "#a95f45",
          textDecoration: "underline",
          textDecorationStyle: isList ? "dashed" : "solid",
          textUnderlineOffset: 2,
          fontWeight: seg.bold ? 700 : 600,
        };
        return (
          <a
            key={i}
            href={seg.href}
            style={linkStyle}
            title={`${isList ? "Danh sách" : "Hồ sơ"} · ${seg.href}${seg.note ? ` · ${seg.note}` : ""}`}
            onClick={(e) => e.stopPropagation()}
          >
            {seg.label} {isList ? "≡" : "↗"}
          </a>
        );
      })}
    </>
  );
}

const badgeBase: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "2px 8px",
  borderRadius: 999,
  fontSize: 11.5,
  fontWeight: 700,
  whiteSpace: "nowrap",
};

const pTagStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 32,
  height: 20,
  borderRadius: 5,
  fontSize: 10.5,
  fontWeight: 800,
  letterSpacing: "0.03em",
  lineHeight: 1,
};

const btnBase: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  border: "1px solid #d8d0c7",
  background: "#ffffff",
  color: "#25221f",
  borderRadius: 8,
  padding: "6px 11px",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
};

const btnPrimary: CSSProperties = {
  ...btnBase,
  background: "#a95f45",
  borderColor: "#a95f45",
  color: "#ffffff",
};

const fieldStyle: CSSProperties = {
  border: "1px solid #d8d0c7",
  background: "#ffffff",
  color: "#25221f",
  borderRadius: 8,
  padding: "6px 10px",
  fontSize: 13,
  boxSizing: "border-box",
  maxWidth: "100%",
};

const mutedStyle: CSSProperties = {
  color: "#7b736a",
  fontSize: 12,
};

export function BoNewsClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const centerCtx = useBoCenterSelection();
  const centers = useMemo(() => centerCtx?.centers ?? [], [centerCtx?.centers]);
  const centerNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of centers) map.set(c.id, c.displayName || c.id);
    return map;
  }, [centers]);

  const [tab, setTab] = useState<ViewTab>("action");
  const [centerFilter, setCenterFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<"" | NewsPriority>("");
  const [query, setQuery] = useState("");

  const [items, setItems] = useState<NewsBriefingSummary[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [drawerDetail, setDrawerDetail] = useState<NewsBriefingDetail | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);

  const urlId = searchParams.get("record");
  const [detailId, setDetailId] = useState<string | null>(urlId);
  const [detail, setDetail] = useState<NewsBriefingDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailTick, setDetailTick] = useState(0);

  const [blockFilter, setBlockFilter] = useState<"all" | "open" | NewsPriority>("all");
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [hoveredBlockId, setHoveredBlockId] = useState<string | null>(null);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [openToggles, setOpenToggles] = useState<Record<string, boolean>>({});

  const [responseCategory, setResponseCategory] = useState<NewsCategory>("Chờ xác minh");
  const [responseText, setResponseText] = useState("");
  const [responseEvidence, setResponseEvidence] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [cardTops, setCardTops] = useState<Record<string, number>>({});
  const [railHeight, setRailHeight] = useState<number>(220);
  const [isNarrow, setIsNarrow] = useState(false);

  useEffect(() => {
    setDetailId(urlId);
  }, [urlId]);

  useEffect(() => {
    const update = () => setIsNarrow(window.innerWidth <= 1120);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3600);
  }, []);

  const navigateDetail = useCallback(
    (nextId: string | null) => {
      setDetailId(nextId);
      setEditingBlockId(null);
      setActiveBlockId(null);
      setBlockFilter("all");
      const params = new URLSearchParams(searchParams.toString());
      if (nextId) params.set("record", nextId);
      else params.delete("record");
      const qs = params.toString();
      router.replace(qs ? `/bo/news?${qs}` : "/bo/news", { scroll: false });
    },
    [router, searchParams]
  );

  // Load live list from /api/bo/news
  useEffect(() => {
    const ctl = new AbortController();
    setListLoading(true);
    setListError(null);
    const params: { centerId?: string; priority?: NewsPriority; limit?: number } = { limit: 60 };
    if (centerFilter !== "all") params.centerId = centerFilter;
    if (priorityFilter) params.priority = priorityFilter;
    void fetchBoNewsList(params, ctl.signal)
      .then((rows) => {
        if (!ctl.signal.aborted) {
          setItems(rows);
          setListLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        setListLoading(false);
        setItems([]);
        setListError(
          err instanceof BoNewsApiError
            ? err.message
            : "Không thể tải danh sách Bản tin. Vui lòng thử lại."
        );
      });
    return () => ctl.abort();
  }, [centerFilter, priorityFilter, reloadTick]);

  // Load live drawer detail
  useEffect(() => {
    if (!drawerId) {
      setDrawerDetail(null);
      setDrawerError(null);
      return;
    }
    const ctl = new AbortController();
    setDrawerLoading(true);
    setDrawerError(null);
    void fetchBoNewsDetail(drawerId, ctl.signal)
      .then((d) => {
        if (!ctl.signal.aborted) {
          setDrawerDetail(d);
          setDrawerLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        setDrawerLoading(false);
        setDrawerDetail(null);
        setDrawerError(
          err instanceof BoNewsApiError
            ? err.message
            : "Không thể tải xem nhanh Bản tin."
        );
      });
    return () => ctl.abort();
  }, [drawerId]);

  // Load live full detail
  useEffect(() => {
    if (!detailId) {
      setDetail(null);
      setDetailError(null);
      return;
    }
    const ctl = new AbortController();
    setDetailLoading(true);
    setDetailError(null);
    void fetchBoNewsDetail(detailId, ctl.signal)
      .then((d) => {
        if (!ctl.signal.aborted) {
          setDetail(d);
          setDetailLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (ctl.signal.aborted) return;
        setDetailLoading(false);
        setDetail(null);
        setDetailError(
          err instanceof BoNewsApiError
            ? err.message
            : "Không thể tải chi tiết Bản tin."
        );
      });
    return () => ctl.abort();
  }, [detailId, detailTick]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((row) => {
      if (tab === "action" && row.status !== "OPEN") return false;
      if (tab === "open" && row.counts.openTotal === 0) return false;
      if (tab === "closed" && row.status !== "CLOSED") return false;
      if (q) {
        const centerName = centerNameById.get(row.centerId) ?? "";
        const hay = `${row.code} ${row.reportDate} ${centerName} ${row.sourceRef}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, tab, query, centerNameById]);

  const railBlocks = useMemo(() => {
    if (!detail) return [];
    return detail.blocks.filter((bl) => {
      if (!bl.requiresResponse) return false;
      if (blockFilter !== "all" && blockFilter !== "open" && bl.priority !== blockFilter) return false;
      const responses = detail.responsesByBlock[bl.id] ?? [];
      return responses.length > 0 || editingBlockId === bl.id;
    });
  }, [detail, blockFilter, editingBlockId]);

  const measureRailPositions = useCallback(() => {
    if (isNarrow) return;
    const wrap = wrapRef.current;
    if (!wrap || !detail) return;
    const wrapTop = wrap.getBoundingClientRect().top;
    const nextTops: Record<string, number> = {};
    let floor = 0;
    for (const bl of railBlocks) {
      const rowEl = rowRefs.current[bl.id];
      const desired = rowEl ? Math.max(0, rowEl.getBoundingClientRect().top - wrapTop) : floor;
      const top = Math.max(desired, floor);
      nextTops[bl.id] = Math.round(top);
      const cardH = cardRefs.current[bl.id]?.getBoundingClientRect().height || 130;
      floor = top + cardH + 12;
    }
    setCardTops(nextTops);
    setRailHeight(Math.max(220, Math.round(floor)));
  }, [detail, railBlocks, isNarrow]);

  useLayoutEffect(() => {
    measureRailPositions();
    const raf = requestAnimationFrame(measureRailPositions);
    window.addEventListener("resize", measureRailPositions);
    const wrap = wrapRef.current;
    const observer =
      wrap && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => measureRailPositions())
        : null;
    if (observer && wrap) observer.observe(wrap);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measureRailPositions);
      observer?.disconnect();
    };
  }, [measureRailPositions, openToggles, editingBlockId, activeBlockId, blockFilter, detail]);

  function openExplainForBlock(blockId: string) {
    setActiveBlockId(blockId);
    setEditingBlockId(blockId);
    setResponseText("");
    setResponseEvidence("");
  }

  async function handleSubmitExplanation(briefingId: string, blockId: string) {
    const trimmed = responseText.trim();
    if (!trimmed) {
      showToast("Vui lòng nhập nội dung giải trình.");
      return;
    }
    setSubmitting(true);
    try {
      await postBoNewsResponse(briefingId, blockId, {
        category: responseCategory,
        body: trimmed,
        ...(responseEvidence.trim() ? { evidenceUrl: responseEvidence.trim() } : {}),
      });
      const refreshed = await fetchBoNewsDetail(briefingId);
      setDetail(refreshed);
      setReloadTick((t) => t + 1);
      setEditingBlockId(null);
      setActiveBlockId(blockId);
      setResponseText("");
      setResponseEvidence("");
      showToast(`Đã lưu giải trình cho ${blockId}. Pi3 POM có thể đồng bộ ngay.`);
    } catch (err: unknown) {
      showToast(
        err instanceof BoNewsApiError
          ? err.message
          : "Không thể lưu giải trình. Vui lòng thử lại."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function renderDocRow(bl: NewsBlock, currentDetail: NewsBriefingDetail) {
    if (bl.type === "divider") {
      return (
        <div key={bl.id} className={styles.gdocRow}>
          <div style={{ gridColumn: "2 / 3" }}>
            <hr style={{ border: 0, borderTop: "1px dashed #d8d0c7", margin: "6px 0" }} />
          </div>
        </div>
      );
    }
    if (bl.type === "section_header") {
      return (
        <div key={bl.id} className={styles.gdocRow}>
          <div style={{ gridColumn: "2 / 3" }}>
            <h2 style={{ margin: "16px 0 4px", fontSize: 17, fontWeight: 800, color: "#25221f" }}>
              {bl.title}
            </h2>
          </div>
        </div>
      );
    }
    if (bl.type === "callout") {
      return (
        <div key={bl.id} className={styles.gdocRow}>
          <div
            style={{
              gridColumn: "2 / 3",
              background: "#f6f1e9",
              borderRadius: 9,
              padding: "12px 15px",
              margin: "4px 0 8px",
              fontSize: 13.5,
              lineHeight: 1.6,
              color: "#3a342e",
            }}
          >
            {bl.title ? <strong style={{ display: "block", marginBottom: 3 }}>{bl.title}</strong> : null}
            <RichText segments={bl.segments} fallback={bl.content} />
          </div>
        </div>
      );
    }
    if (bl.type === "evidence_strip" && bl.evidence) {
      const expanded = Boolean(openToggles[bl.id]);
      return (
        <div key={bl.id} className={styles.gdocRow}>
          <div style={{ gridColumn: "2 / 3" }}>
            <button
              type="button"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                border: 0,
                background: "transparent",
                padding: "4px 4px",
                color: "#25221f",
                fontSize: 14,
                fontWeight: 700,
                cursor: "pointer",
              }}
              onClick={() => setOpenToggles((prev) => ({ ...prev, [bl.id]: !prev[bl.id] }))}
            >
              <span>{expanded ? "▾" : "▸"}</span>
              <span>
                {bl.title || "Ảnh minh chứng"} ({bl.evidence.length})
              </span>
            </button>
            {expanded ? (
              <div className={styles.evidenceGrid} style={{ paddingTop: 8 }}>
                {bl.evidence.map((ev) => {
                  const toneStyle: CSSProperties =
                    ev.tone === "ok"
                      ? { background: "#e8f3e9", borderColor: "#c4dec7" }
                      : ev.tone === "warn"
                      ? { background: "#fff4db", borderColor: "#ecd8a6" }
                      : { background: "#fdecec", borderColor: "#f0c2c2" };
                  return (
                    <div
                      key={ev.id}
                      style={{
                        border: "1px solid #e7e0d7",
                        borderRadius: 10,
                        padding: 12,
                        display: "grid",
                        gap: 4,
                        fontSize: 12.5,
                        ...toneStyle,
                      }}
                    >
                      <strong>{ev.label}</strong>
                      <span>{ev.caption}</span>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      );
    }
    if (bl.type === "table" && bl.headers && bl.rows) {
      const expanded = openToggles[bl.id] ?? true;
      return (
        <div key={bl.id} className={styles.gdocRow}>
          <div style={{ gridColumn: "2 / 3", minWidth: 0 }}>
            <button
              type="button"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                border: 0,
                background: "transparent",
                padding: "4px 4px",
                color: "#25221f",
                fontSize: 14,
                fontWeight: 700,
                cursor: "pointer",
              }}
              onClick={() => setOpenToggles((prev) => ({ ...prev, [bl.id]: !(prev[bl.id] ?? true) }))}
            >
              <span>{expanded ? "▾" : "▸"}</span>
              <span>
                {bl.title || "Bảng đối chiếu nhanh"} ({bl.rows.length} dòng)
              </span>
            </button>
            {expanded ? (
              <div style={{ overflowX: "auto", paddingTop: 6 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
                  <thead>
                    <tr>
                      {bl.headers.map((h) => (
                        <th
                          key={h}
                          style={{
                            textAlign: "left",
                            fontSize: 12,
                            fontWeight: 600,
                            color: "#877f76",
                            padding: "7px 10px 7px 0",
                            borderBottom: "1px solid #e7e0d7",
                          }}
                        >
                          {h}
                        </th>
                      ))}
                      <th
                        style={{
                          textAlign: "left",
                          fontSize: 12,
                          fontWeight: 600,
                          color: "#877f76",
                          padding: "7px 10px 7px 0",
                          borderBottom: "1px solid #e7e0d7",
                        }}
                      >
                        Liên kết
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {bl.rows.map((r, idx) => (
                      <tr key={idx}>
                        {r.cells.map((c, ci) => (
                          <td
                            key={ci}
                            style={{
                              padding: "8px 10px 8px 0",
                              borderBottom: "1px solid #f0ebe3",
                              verticalAlign: "top",
                            }}
                          >
                            {c}
                          </td>
                        ))}
                        <td
                          style={{
                            padding: "8px 10px 8px 0",
                            borderBottom: "1px solid #f0ebe3",
                            verticalAlign: "top",
                          }}
                        >
                          {r.href && isSafeHref(r.href) ? (
                            <a
                              href={r.href}
                              style={{
                                color: r.linkKind === "list" ? "#485966" : "#a95f45",
                                textDecoration: "underline",
                                textDecorationStyle: r.linkKind === "list" ? "dashed" : "solid",
                                fontWeight: 600,
                              }}
                            >
                              {r.linkLabel || "Mở"} {r.linkKind === "list" ? "≡" : "↗"}
                            </a>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        </div>
      );
    }
    if (bl.type === "evidence" && bl.evidence?.length) {
      const expanded = openToggles[bl.id] ?? true;
      const toneBadge = (tone: "ok" | "warn" | "missing") => {
        if (tone === "ok") return { text: "Đạt", bg: "#eaf6ee", color: "#216b3b", border: "#cbe6d4" };
        if (tone === "missing") return { text: "Cần xử lý", bg: "#fbeaea", color: "#9c2f2f", border: "#efcaca" };
        return { text: "Lưu ý", bg: "#fdf3e3", color: "#8c5618", border: "#f1dbb5" };
      };
      return (
        <div key={bl.id} className={styles.gdocRow}>
          <div style={{ gridColumn: "2 / 3", minWidth: 0 }}>
            <button
              type="button"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                border: "none",
                background: "transparent",
                padding: "4px 0",
                fontSize: 13.5,
                fontWeight: 600,
                color: "#2c2722",
                cursor: "pointer",
              }}
              onClick={() => setOpenToggles((prev) => ({ ...prev, [bl.id]: !(prev[bl.id] ?? true) }))}
            >
              <span>{expanded ? "▾" : "▸"}</span>
              <span>
                {bl.title || "Ảnh minh chứng & đánh giá"} ({bl.evidence.length} ảnh)
              </span>
            </button>
            {expanded ? (
              <div className={styles.evidenceGrid} style={{ paddingTop: 8 }}>
                {bl.evidence.map((ev) => {
                  const badge = toneBadge(ev.tone);
                  const safeImg =
                    typeof ev.imageUrl === "string" && ev.imageUrl.startsWith("/api/bo/")
                      ? ev.imageUrl
                      : null;
                  const safeHref =
                    typeof ev.href === "string" && ev.href.startsWith("/bo/") ? ev.href : null;
                  const imgEl = safeImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={safeImg}
                      alt={ev.label}
                      loading="lazy"
                      style={{
                        width: "100%",
                        aspectRatio: "4 / 3",
                        objectFit: "cover",
                        display: "block",
                        borderRadius: 6,
                        background: "#f2eee8",
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: "100%",
                        aspectRatio: "4 / 3",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 6,
                        background: "#f5f1eb",
                        color: "#7a7167",
                        fontSize: 12,
                      }}
                    >
                      Chưa có ảnh
                    </div>
                  );
                  return (
                    <figure
                      key={ev.id}
                      style={{
                        margin: 0,
                        display: "grid",
                        gap: 6,
                        padding: 8,
                        border: "1px solid #e6dfd5",
                        borderRadius: 8,
                        background: "#fcfaf7",
                        alignContent: "start",
                      }}
                    >
                      {safeHref ? (
                        <a href={safeHref} title="Mở phiếu mở lớp" style={{ display: "block" }}>
                          {imgEl}
                        </a>
                      ) : (
                        imgEl
                      )}
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                        {safeHref ? (
                          <a
                            href={safeHref}
                            style={{
                              fontSize: 12.5,
                              fontWeight: 600,
                              color: "#2c2722",
                              textDecoration: "underline",
                              textDecorationColor: "#cfc6ba",
                            }}
                          >
                            {ev.label} ↗
                          </a>
                        ) : (
                          <span style={{ fontSize: 12.5, fontWeight: 600, color: "#2c2722" }}>{ev.label}</span>
                        )}
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "1px 6px",
                            borderRadius: 999,
                            background: badge.bg,
                            color: badge.color,
                            border: `1px solid ${badge.border}`,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {badge.text}
                        </span>
                      </div>
                      <figcaption style={{ fontSize: 12.5, lineHeight: 1.5, color: "#4e4740" }}>
                        {ev.caption}
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      );
    }
    if (bl.type === "checklist" && bl.checklist) {
      const expanded = Boolean(openToggles[bl.id]);
      const doneCount = bl.checklist.filter((c) => c.done).length;
      return (
        <div key={bl.id} className={styles.gdocRow}>
          <div style={{ gridColumn: "2 / 3" }}>
            <button
              type="button"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                border: 0,
                background: "transparent",
                padding: "4px 4px",
                color: "#25221f",
                fontSize: 14,
                fontWeight: 700,
                cursor: "pointer",
              }}
              onClick={() => setOpenToggles((prev) => ({ ...prev, [bl.id]: !prev[bl.id] }))}
            >
              <span>{expanded ? "▾" : "▸"}</span>
              <span>
                {bl.title || "Checklist"} ({doneCount}/{bl.checklist.length})
              </span>
            </button>
            {expanded ? (
              <div style={{ display: "grid", gap: 8, paddingTop: 6, paddingLeft: 18 }}>
                {bl.checklist.map((item) => (
                  <label key={item.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5 }}>
                    <input type="checkbox" checked={item.done} readOnly />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      );
    }
    if (bl.type === "text" || !bl.requiresResponse) {
      return (
        <div key={bl.id} className={styles.gdocRow}>
          <div style={{ gridColumn: "2 / 3", color: "#5e574f", fontSize: 13.5, lineHeight: 1.6 }}>
            {bl.title ? <strong>{bl.title}: </strong> : null}
            <RichText segments={bl.segments} fallback={bl.content} />
          </div>
        </div>
      );
    }

    // Actionable row: dedicated left P gutter | inline-linked sentence | hover 💬 icon
    const responses = currentDetail.responsesByBlock[bl.id] ?? [];
    const st = blockDerivedStatus(responses);
    const isActive = activeBlockId === bl.id || editingBlockId === bl.id;
    const isHovered = hoveredBlockId === bl.id;
    const showIcon = isNarrow || isHovered || isActive || st.hasResponse;

    return (
      <div
        key={bl.id}
        ref={(el) => {
          rowRefs.current[bl.id] = el;
        }}
        className={styles.gdocRow}
        data-block-id={bl.id}
        onMouseEnter={() => setHoveredBlockId(bl.id)}
        onMouseLeave={() => setHoveredBlockId((cur) => (cur === bl.id ? null : cur))}
        onClick={() => setActiveBlockId(bl.id)}
        style={{
          alignItems: "start",
          padding: "7px 8px",
          margin: "0 -8px",
          borderRadius: 8,
          cursor: "pointer",
          background: isActive || isHovered ? "#faf5ed" : "transparent",
          boxShadow: isActive ? "inset 2px 0 0 #a95f45" : "none",
        }}
      >
        <div style={{ display: "flex", justifyContent: "flex-start", paddingTop: 3 }}>
          <span style={{ ...pTagStyle, ...priorityStyle(bl.priority) }}>{bl.priority}</span>
        </div>
        <div style={{ minWidth: 0, fontSize: 14.5, lineHeight: 1.66, color: "#2c2722" }}>
          <RichText
            segments={bl.segments}
            fallback={`${bl.title ?? ""}${bl.content ? ` — ${bl.content}` : ""}`}
          />
        </div>
        <button
          type="button"
          title={st.hasResponse ? `Xem / phản hồi giải trình (${bl.id})` : `Giải trình ${bl.id}`}
          aria-label={st.hasResponse ? `Phản hồi giải trình ${bl.id}` : `Giải trình ${bl.id}`}
          onClick={(e) => {
            e.stopPropagation();
            if (st.hasResponse) {
              setActiveBlockId(bl.id);
              setEditingBlockId(editingBlockId === bl.id ? null : bl.id);
            } else {
              openExplainForBlock(bl.id);
            }
          }}
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 28,
            height: 26,
            border: editingBlockId === bl.id ? "1px solid #a95f45" : "1px solid #dfd7cc",
            background: editingBlockId === bl.id ? "#a95f45" : "#ffffff",
            color: editingBlockId === bl.id ? "#ffffff" : "#6b635b",
            borderRadius: 7,
            fontSize: 13,
            lineHeight: 1,
            cursor: "pointer",
            opacity: showIcon ? 1 : 0,
            pointerEvents: showIcon ? "auto" : "none",
          }}
        >
          💬
        </button>
      </div>
    );
  }

  const toastEl = toast ? (
    <div
      role="status"
      style={{
        position: "fixed",
        bottom: 20,
        right: 20,
        zIndex: 60,
        background: "#23201d",
        color: "#ffffff",
        padding: "10px 14px",
        borderRadius: 10,
        fontSize: 13,
        maxWidth: 420,
        boxShadow: "0 10px 28px rgba(0,0,0,0.22)",
      }}
    >
      {toast}
    </div>
  ) : null;

  if (detailId) {
    const centerName = detail ? centerNameById.get(detail.centerId) ?? detail.centerId : "";
    const visibleBlocks = detail
      ? detail.blocks.filter((bl) => {
          if (blockFilter === "all") return true;
          if (blockFilter === "open") return bl.requiresResponse;
          return bl.priority === blockFilter;
        })
      : [];

    return (
      <div className={styles.pageRoot} style={{ padding: "20px 24px 56px", margin: "0 auto" }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            marginBottom: 16,
            paddingBottom: 10,
            borderBottom: "1px solid #e7e0d7",
          }}
        >
          <button
            type="button"
            style={{ ...btnBase, borderColor: "transparent", background: "transparent", color: "#5e574f" }}
            onClick={() => navigateDetail(null)}
          >
            ← Quay lại Bản tin
          </button>
          <button
            type="button"
            style={btnBase}
            onClick={() => setDetailTick((t) => t + 1)}
            disabled={detailLoading}
          >
            ↻ Tải lại
          </button>
        </div>

        {detailLoading ? (
          <p role="status" style={mutedStyle}>
            Đang tải chi tiết bản tin…
          </p>
        ) : detailError ? (
          <div
            role="alert"
            style={{
              background: "#fdecec",
              color: "#8a2926",
              border: "1px solid #f0c2c2",
              borderRadius: 10,
              padding: "12px 14px",
              fontSize: 13.5,
            }}
          >
            {detailError}
          </div>
        ) : detail ? (
          <div className={styles.gdocWrap} ref={wrapRef}>
            <article
              style={{
                background: "#ffffff",
                border: "1px solid #e7e0d7",
                borderRadius: 14,
                padding: isNarrow ? "18px 16px 28px" : "26px 32px 42px",
                boxShadow: "0 2px 10px rgba(40,30,20,0.03)",
                minWidth: 0,
              }}
            >
              <h1
                style={{
                  margin: "0 0 14px",
                  fontSize: isNarrow ? 23 : 28,
                  fontWeight: 800,
                  letterSpacing: "-0.025em",
                  color: "#25221f",
                }}
              >
                {centerName} · {formatDateVi(detail.reportDate)}
              </h1>

              <div
                aria-label="Thuộc tính bản tin"
                style={{
                  display: "grid",
                  gap: 6,
                  marginBottom: 16,
                  paddingBottom: 14,
                  borderBottom: "1px solid #efe9e0",
                  fontSize: 13,
                }}
              >
                <div className={styles.propRow} style={{ alignItems: "center" }}>
                  <span style={{ color: "#8a8177", fontSize: 12.5 }}>Trạng thái</span>
                  <span>
                    <span style={{ ...badgeBase, ...statusBadgeStyle(detail.status) }}>
                      {statusLabel(detail.status)}
                    </span>
                  </span>
                </div>
                <div className={styles.propRow} style={{ alignItems: "center" }}>
                  <span style={{ color: "#8a8177", fontSize: 12.5 }}>Còn mở</span>
                  <span style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                    <strong>{detail.counts.openTotal} mục</strong>
                    {detail.counts.p0 > 0 ? (
                      <span style={{ ...badgeBase, ...priorityStyle("P0") }}>{detail.counts.p0} P0</span>
                    ) : null}
                    {detail.counts.p1 > 0 ? (
                      <span style={{ ...badgeBase, ...priorityStyle("P1") }}>{detail.counts.p1} P1</span>
                    ) : null}
                    {detail.counts.p2 > 0 ? (
                      <span style={{ ...badgeBase, ...priorityStyle("P2") }}>{detail.counts.p2} P2</span>
                    ) : null}
                    {detail.counts.p3 > 0 ? (
                      <span style={{ ...badgeBase, ...priorityStyle("P3") }}>{detail.counts.p3} P3</span>
                    ) : null}
                    {detail.counts.explainedTotal > 0 ? (
                      <span style={{ ...badgeBase, background: "#ede7fb", color: "#5336a3" }}>
                        {detail.counts.explainedTotal} đã giải trình
                      </span>
                    ) : null}
                  </span>
                </div>
                <div className={styles.propRow} style={{ alignItems: "center" }}>
                  <span style={{ color: "#8a8177", fontSize: 12.5 }}>Nguồn</span>
                  <span style={{ color: "#5e574f" }}>
                    {detail.sourceRef || "—"} · mã {detail.code}
                  </span>
                </div>
                <div className={styles.propRow} style={{ alignItems: "center" }}>
                  <span style={{ color: "#8a8177", fontSize: 12.5 }}>Cập nhật</span>
                  <span style={{ color: "#5e574f" }}>{formatDateTimeVi(detail.updatedAt)}</span>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  marginBottom: 14,
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {(["all", "open", "P0", "P1", "P2", "P3"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setBlockFilter(f)}
                      style={{
                        border: 0,
                        background: blockFilter === f ? "#efe8de" : "transparent",
                        color: blockFilter === f ? "#25221f" : "#7c746b",
                        fontSize: 12.5,
                        fontWeight: 600,
                        padding: "4px 8px",
                        borderRadius: 6,
                        cursor: "pointer",
                      }}
                    >
                      {f === "all" ? "Tất cả" : f === "open" ? "Cần giải trình" : f}
                    </button>
                  ))}
                </div>
                <span style={mutedStyle}>Di chuột vào dòng → bấm 💬 để giải trình</span>
              </div>

              <div style={{ display: "grid", gap: 4 }}>
                {visibleBlocks.length === 0 ? (
                  <p style={mutedStyle}>Không có block phù hợp bộ lọc.</p>
                ) : (
                  visibleBlocks.map((bl) => renderDocRow(bl, detail))
                )}
              </div>

              <section
                aria-label="Lịch sử bản tin"
                style={{
                  marginTop: 28,
                  paddingTop: 14,
                  borderTop: "1px solid #e7e0d7",
                }}
              >
                <span style={mutedStyle}>
                  Tạo lúc {formatDateTimeVi(detail.createdAt)} · Cập nhật {formatDateTimeVi(detail.updatedAt)} · Giải trình lưu tức thì và neo cố định theo block để Pi3 POM đồng bộ trực tiếp.
                </span>
              </section>
            </article>

            {/* Right Blank-by-Default Anchored Comment Rail */}
            <aside
              aria-label="Cột giải trình"
              style={{
                position: isNarrow ? "static" : "relative",
                display: isNarrow ? "grid" : "block",
                gap: isNarrow ? 10 : 0,
                minWidth: 0,
                minHeight: isNarrow ? 0 : railHeight,
              }}
            >
              {railBlocks.map((bl) => {
                const responses = detail.responsesByBlock[bl.id] ?? [];
                const st = blockDerivedStatus(responses);
                const isSelected = activeBlockId === bl.id;
                const isEditing = editingBlockId === bl.id;

                return (
                  <div
                    key={bl.id}
                    ref={(el) => {
                      cardRefs.current[bl.id] = el;
                    }}
                    data-rail-id={bl.id}
                    onClick={() => setActiveBlockId(bl.id)}
                    style={{
                      position: isNarrow ? "static" : "absolute",
                      left: 0,
                      right: 0,
                      top: isNarrow ? undefined : (cardTops[bl.id] ?? 0),
                      width: "100%",
                      boxSizing: "border-box",
                      background: "#ffffff",
                      border: isSelected ? "1px solid #a95f45" : "1px solid #e4dcd1",
                      borderRadius: 12,
                      padding: "12px 14px",
                      display: "grid",
                      gap: 8,
                      cursor: "pointer",
                      boxShadow: isSelected ? "0 4px 14px rgba(169,95,69,0.12)" : "none",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <span style={{ ...pTagStyle, ...priorityStyle(bl.priority) }}>
                          {bl.priority}
                        </span>
                        <span
                          style={{
                            fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace",
                            fontSize: 11.5,
                            color: "#7b736a",
                            background: "#f0ebe3",
                            padding: "2px 6px",
                            borderRadius: 5,
                          }}
                        >
                          {bl.id}
                        </span>
                      </div>
                      <span style={{ ...mutedStyle, fontSize: 11.5 }}>{st.label}</span>
                    </div>

                    {responses.length > 0 ? (
                      <div style={{ display: "grid", gap: 7, fontSize: 12.5, lineHeight: 1.5 }}>
                        {responses.map((r) => (
                          <div
                            key={r.id}
                            style={{
                              background: r.author_role === "FOUNDER" ? "#eef4ef" : "#faf6f0",
                              borderRadius: 8,
                              padding: "8px 10px",
                              display: "grid",
                              gap: 2,
                            }}
                          >
                            <div>
                              <strong>
                                {r.author_role === "MANAGER" ? "Manager" : "Founder"}
                              </strong>{" "}
                              <span style={mutedStyle}>
                                {r.category
                                  ? `· ${r.category}`
                                  : r.decision
                                  ? `· ${r.decision}`
                                  : ""}{" "}
                                · {formatDateTimeVi(r.created_at)}
                              </span>
                            </div>
                            <span>{r.body}</span>
                            {r.evidence_url ? (
                              <span style={mutedStyle}>Minh chứng: {r.evidence_url}</span>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {isEditing ? (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          display: "grid",
                          gap: 7,
                          paddingTop: 6,
                          borderTop: "1px solid #f0ebe3",
                          minWidth: 0,
                        }}
                      >
                        <select
                          style={{ ...fieldStyle, width: "100%" }}
                          value={responseCategory}
                          onChange={(e) => setResponseCategory(e.target.value as NewsCategory)}
                          aria-label="Phân loại giải trình"
                        >
                          {RESPONSE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <textarea
                          style={{ ...fieldStyle, width: "100%", minHeight: 74, resize: "vertical" }}
                          placeholder="Nguyên nhân, hướng xử lý & thời gian…"
                          value={responseText}
                          onChange={(e) => setResponseText(e.target.value)}
                          autoFocus
                        />
                        <input
                          style={{ ...fieldStyle, width: "100%" }}
                          placeholder="Link minh chứng (tùy chọn)"
                          value={responseEvidence}
                          onChange={(e) => setResponseEvidence(e.target.value)}
                        />
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                          <button
                            type="button"
                            style={{ ...btnBase, padding: "4px 10px", fontSize: 12 }}
                            onClick={() => setEditingBlockId(null)}
                            disabled={submitting}
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            style={{ ...btnPrimary, padding: "4px 10px", fontSize: 12 }}
                            onClick={() => void handleSubmitExplanation(detail.id, bl.id)}
                            disabled={submitting}
                          >
                            {submitting ? "Đang lưu…" : "Lưu"}
                          </button>
                        </div>
                      </div>
                    ) : !st.accepted ? (
                      <div style={{ display: "flex", justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          style={{ ...btnBase, padding: "4px 9px", fontSize: 12 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            openExplainForBlock(bl.id);
                          }}
                        >
                          + Phản hồi
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </aside>
          </div>
        ) : null}
        {toastEl}
      </div>
    );
  }

  return (
    <div className={styles.pageRoot} style={{ padding: "24px 28px 56px", margin: "0 auto" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div>
          <span
            style={{
              color: "#a95f45",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
            }}
          >
            Back Office · City Manager
          </span>
          <h1 style={{ margin: "4px 0 0", fontSize: 28, letterSpacing: "-0.02em" }}>Bản tin</h1>
          <p style={{ margin: "4px 0 0", ...mutedStyle, fontSize: 13 }}>
            Mỗi dòng là 1 ngày vận hành theo Center · Mở từng bản tin để đọc báo cáo phẳng và giải trình trực tiếp theo từng dòng.
          </p>
        </div>
        <button
          type="button"
          style={btnBase}
          onClick={() => setReloadTick((t) => t + 1)}
          disabled={listLoading}
        >
          ↻ Làm mới
        </button>
      </div>

      <div
        className={styles.toolbarRow}
        style={{
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 14,
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {VIEW_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              style={{
                border: tab === t.id ? "1px solid #25221f" : "1px solid #e7e0d7",
                background: tab === t.id ? "#25221f" : "#fffdf9",
                color: tab === t.id ? "#ffffff" : "#25221f",
                padding: "7px 12px",
                borderRadius: 9,
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <select
            style={fieldStyle}
            value={centerFilter}
            onChange={(e) => setCenterFilter(e.target.value)}
            aria-label="Lọc Center"
          >
            <option value="all">Tất cả Center trong quyền</option>
            {centers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName}
              </option>
            ))}
          </select>
          <select
            style={fieldStyle}
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as "" | NewsPriority)}
            aria-label="Lọc mức ưu tiên"
          >
            <option value="">Mọi mức P0–P3</option>
            <option value="P0">Có mục P0</option>
            <option value="P1">Có mục P1</option>
            <option value="P2">Có mục P2</option>
            <option value="P3">Có mục P3</option>
          </select>
          <input
            style={fieldStyle}
            placeholder="Tìm mã ngày, nguồn…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {listError ? (
        <div
          role="alert"
          style={{
            background: "#fdecec",
            color: "#8a2926",
            border: "1px solid #f0c2c2",
            borderRadius: 10,
            padding: "12px 14px",
            marginBottom: 14,
            fontSize: 13.5,
          }}
        >
          {listError}
        </div>
      ) : null}

      <div
        style={{
          background: "#fffdf9",
          border: "1px solid #e7e0d7",
          borderRadius: 14,
          overflow: "hidden",
          boxShadow: "0 2px 8px rgba(40,30,20,0.03)",
        }}
      >
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: 13.5 }}>
            <thead>
              <tr>
                {["Ngày", "Center", "Trạng thái", "Còn mở", "Nguồn", "Cập nhật"].map((h) => (
                  <th
                    key={h}
                    style={{
                      padding: "11px 14px",
                      fontSize: 12,
                      fontWeight: 700,
                      color: "#817a72",
                      background: "#f5f0e8",
                      borderBottom: "1px solid #e7e0d7",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {listLoading ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: 32, color: "#817a72" }}>
                    Đang tải bản tin…
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: 32, color: "#817a72" }}>
                    {items.length === 0
                      ? "Chưa có bản tin nào trong phạm vi Center hiện tại."
                      : "Không có bản tin phù hợp bộ lọc."}
                  </td>
                </tr>
              ) : (
                filteredItems.map((b) => (
                  <tr
                    key={b.id}
                    onClick={() => setDrawerId(b.id)}
                    style={{ cursor: "pointer" }}
                  >
                    <td style={{ padding: "13px 14px", borderBottom: "1px solid #e7e0d7" }}>
                      <div style={{ fontWeight: 700, color: "#25221f" }}>{formatDateVi(b.reportDate)}</div>
                      <div style={mutedStyle}>{b.code}</div>
                    </td>
                    <td style={{ padding: "13px 14px", borderBottom: "1px solid #e7e0d7" }}>
                      {centerNameById.get(b.centerId) ?? b.centerId.slice(0, 8)}
                    </td>
                    <td style={{ padding: "13px 14px", borderBottom: "1px solid #e7e0d7" }}>
                      <span style={{ ...badgeBase, ...statusBadgeStyle(b.status) }}>
                        {statusLabel(b.status)}
                      </span>
                    </td>
                    <td style={{ padding: "13px 14px", borderBottom: "1px solid #e7e0d7" }}>
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 5 }}>
                        <strong>{b.counts.openTotal}</strong>
                        {b.counts.p0 > 0 ? (
                          <span style={{ ...badgeBase, ...priorityStyle("P0") }}>{b.counts.p0} P0</span>
                        ) : null}
                        {b.counts.p1 > 0 ? (
                          <span style={{ ...badgeBase, ...priorityStyle("P1") }}>{b.counts.p1} P1</span>
                        ) : null}
                        {b.counts.explainedTotal > 0 ? (
                          <span style={{ ...badgeBase, background: "#ede7fb", color: "#5336a3" }}>
                            {b.counts.explainedTotal} đã giải trình
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td style={{ padding: "13px 14px", borderBottom: "1px solid #e7e0d7", color: "#5e574f" }}>
                      {b.sourceRef || "—"}
                    </td>
                    <td style={{ padding: "13px 14px", borderBottom: "1px solid #e7e0d7", ...mutedStyle }}>
                      {formatDateTimeVi(b.updatedAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {drawerId ? (
        <div
          onClick={() => setDrawerId(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(24,19,15,0.36)",
            zIndex: 40,
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          <aside
            aria-label="Xem nhanh bản tin"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(500px, 100%)",
              height: "100%",
              background: "#fffdf9",
              boxShadow: "-12px 0 36px rgba(24,19,15,0.16)",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "18px 20px",
                borderBottom: "1px solid #e7e0d7",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 12,
              }}
            >
              <div>
                {drawerDetail ? (
                  <>
                    <div style={mutedStyle}>
                      {centerNameById.get(drawerDetail.centerId) ?? drawerDetail.centerId.slice(0, 8)} ·{" "}
                      {drawerDetail.code}
                    </div>
                    <h2 style={{ margin: "4px 0 6px", fontSize: 20 }}>
                      {formatDateVi(drawerDetail.reportDate)}
                    </h2>
                    <span style={{ ...badgeBase, ...statusBadgeStyle(drawerDetail.status) }}>
                      {statusLabel(drawerDetail.status)}
                    </span>
                  </>
                ) : (
                  <h2 style={{ margin: 0, fontSize: 18 }}>Xem nhanh bản tin</h2>
                )}
              </div>
              <button type="button" style={btnBase} onClick={() => setDrawerId(null)}>
                Đóng ×
              </button>
            </div>
            <div style={{ padding: "18px 20px", overflowY: "auto", display: "grid", gap: 14, flex: 1 }}>
              {drawerLoading ? (
                <p style={mutedStyle}>Đang tải chi tiết…</p>
              ) : drawerError ? (
                <p role="alert" style={{ color: "#8a2926", fontSize: 13 }}>
                  {drawerError}
                </p>
              ) : drawerDetail ? (
                <>
                  <div style={{ display: "grid", gap: 6, paddingBottom: 12, borderBottom: "1px solid #efe9e0", fontSize: 13 }}>
                    <div className={styles.propRow} style={{ gridTemplateColumns: "96px 1fr" }}>
                      <span style={{ color: "#8a8177" }}>Còn mở</span>
                      <span>
                        <strong>{drawerDetail.counts.openTotal} mục</strong>{" "}
                        {drawerDetail.counts.explainedTotal > 0
                          ? `· ${drawerDetail.counts.explainedTotal} đã giải trình`
                          : ""}
                      </span>
                    </div>
                    <div className={styles.propRow} style={{ gridTemplateColumns: "96px 1fr" }}>
                      <span style={{ color: "#8a8177" }}>Nguồn</span>
                      <span>{drawerDetail.sourceRef || "—"}</span>
                    </div>
                  </div>
                  <div>
                    <h3 style={{ margin: "0 0 8px", fontSize: 13.5 }}>Mục cần giải trình</h3>
                    <div style={{ display: "grid", gap: 10 }}>
                      {drawerDetail.blocks
                        .filter((bl) => bl.requiresResponse)
                        .map((bl) => {
                          const st = blockDerivedStatus(drawerDetail.responsesByBlock[bl.id] ?? []);
                          return (
                            <div
                              key={bl.id}
                              style={{
                                display: "grid",
                                gridTemplateColumns: "38px 1fr",
                                gap: 8,
                                paddingBottom: 10,
                                borderBottom: "1px solid #f0ebe3",
                              }}
                            >
                              <span style={{ ...pTagStyle, ...priorityStyle(bl.priority) }}>
                                {bl.priority}
                              </span>
                              <div>
                                <div style={{ fontSize: 13.5, lineHeight: 1.5 }}>
                                  <RichText segments={bl.segments} fallback={bl.title || bl.content} />
                                </div>
                                <span style={mutedStyle}>{st.label}</span>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </>
              ) : null}
            </div>
            <div
              style={{
                padding: "14px 20px",
                borderTop: "1px solid #e7e0d7",
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
              }}
            >
              <button type="button" style={btnBase} onClick={() => setDrawerId(null)}>
                Đóng
              </button>
              <button
                type="button"
                style={btnPrimary}
                onClick={() => {
                  const id = drawerId;
                  setDrawerId(null);
                  navigateDetail(id);
                }}
              >
                Mở bản tin →
              </button>
            </div>
          </aside>
        </div>
      ) : null}
      {toastEl}
    </div>
  );
}
