"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  BRIEFING_CENTERS,
  INITIAL_BRIEFINGS,
  RESPONSE_CATEGORIES,
  countOpenBlocks,
  type BlockStatus,
  type BriefingBlock,
  type BriefingPriority,
  type BriefingStatus,
  type DailyBriefing,
  type DeepLinkRef,
  type ResponseCategory,
  type RichSegment,
} from "@/lib/bo-news-fixture";
import styles from "./BoNewsModule.module.css";

type ViewTab = "action" | "all" | "waiting" | "open" | "closed";

const VIEW_TABS: { id: ViewTab; label: string }[] = [
  { id: "action", label: "Cần xử lý" },
  { id: "all", label: "Tất cả" },
  { id: "waiting", label: "Chờ Founder" },
  { id: "open", label: "Tồn đọng" },
  { id: "closed", label: "Đã đóng" },
];

function statusClass(status: BriefingStatus): string {
  if (status === "Cần giải trình") return styles.statusExplain;
  if (status === "Chờ Founder") return styles.statusWait;
  if (status === "Cần bổ sung") return styles.statusSupplement;
  if (status === "Theo dõi") return styles.statusFollow;
  return styles.statusClosed;
}

function priorityClass(p: BriefingPriority): string {
  if (p === "P0") return styles.p0;
  if (p === "P1") return styles.p1;
  if (p === "P2") return styles.p2;
  return styles.p3;
}

function blockStatusLabel(s: BlockStatus): string {
  if (s === "OPEN") return "Chưa giải trình";
  if (s === "EXPLAINED") return "Đã giải trình";
  if (s === "NEEDS_INFO") return "Cần bổ sung";
  if (s === "ACCEPTED") return "Đã chấp thuận";
  return "Miễn xử lý";
}

function formatDateVi(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

const vnDateTimeFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function formatDateTimeVi(iso: string): string {
  return vnDateTimeFormatter.format(new Date(iso));
}

function InlineLink({ link, onPreviewClick }: { link: DeepLinkRef; onPreviewClick?: (link: DeepLinkRef) => void }) {
  const isList = link.kind === "list";
  const shortLabel = link.label.replace(/\s*↗$/, "");
  return (
    <a
      href={link.href}
      className={`${styles.inlineLink} ${isList ? styles.inlineLinkList : ""}`}
      title={`${isList ? "Danh sách" : "Hồ sơ"} · ${link.href}${link.note ? ` · ${link.note}` : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        if (onPreviewClick) {
          e.preventDefault();
          onPreviewClick(link);
        }
      }}
    >
      {shortLabel} {isList ? "≡" : "↗"}
    </a>
  );
}

function RichText({
  segments,
  fallback,
  onPreviewClick,
}: {
  segments?: RichSegment[];
  fallback?: string;
  onPreviewClick?: (link: DeepLinkRef) => void;
}) {
  if (!segments || segments.length === 0) return <>{fallback}</>;
  return (
    <>
      {segments.map((seg, i) => {
        if (typeof seg === "string") return <span key={i}>{seg}</span>;
        const link: DeepLinkRef = { kind: seg.kind, label: seg.label, href: seg.href, note: seg.note };
        return (
          <a
            key={i}
            href={seg.href}
            className={`${styles.inlineLink} ${seg.kind === "list" ? styles.inlineLinkList : ""}`}
            style={seg.bold ? { fontWeight: 700 } : undefined}
            title={`${seg.kind === "list" ? "Danh sách" : "Hồ sơ"} · ${seg.href}${seg.note ? ` · ${seg.note}` : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              if (onPreviewClick) {
                e.preventDefault();
                onPreviewClick(link);
              }
            }}
          >
            {seg.label} {seg.kind === "list" ? "≡" : "↗"}
          </a>
        );
      })}
    </>
  );
}

export function BoNewsClient({
  initialBriefingId = null,
  standaloneShell = false,
}: {
  initialBriefingId?: string | null;
  standaloneShell?: boolean;
}) {
  const [briefings, setBriefings] = useState<DailyBriefing[]>(INITIAL_BRIEFINGS);
  const [tab, setTab] = useState<ViewTab>("action");
  const [centerFilter, setCenterFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(initialBriefingId);
  const [blockFilter, setBlockFilter] = useState<"all" | "open" | BriefingPriority>("all");
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [openToggles, setOpenToggles] = useState<Record<string, boolean>>({});
  const [responseCategory, setResponseCategory] = useState<ResponseCategory>("Chờ xác minh");
  const [responseText, setResponseText] = useState("");
  const [responseEvidence, setResponseEvidence] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [cardTops, setCardTops] = useState<Record<string, number>>({});
  const [railHeight, setRailHeight] = useState<number>(240);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3400);
  };

  const toggleSection = (id: string) => {
    setOpenToggles((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filtered = useMemo(() => {
    return briefings
      .filter((b) => {
        if (centerFilter !== "all" && b.centerId !== centerFilter) return false;
        const open = countOpenBlocks(b);
        if (tab === "action" && !["Cần giải trình", "Cần bổ sung", "Theo dõi"].includes(b.status)) return false;
        if (tab === "waiting" && b.status !== "Chờ Founder") return false;
        if (tab === "open" && open.total === 0) return false;
        if (tab === "closed" && b.status !== "Đã đóng") return false;
        if (priorityFilter !== "all") {
          const hasP = b.blocks.some((bl) => bl.requiresResponse && bl.priority === priorityFilter);
          if (!hasP) return false;
        }
        if (query.trim()) {
          const hay = [b.code, b.centerName, b.managerName, b.status, ...b.blocks.map((x) => `${x.title ?? ""} ${x.content ?? ""}`)]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(query.trim().toLowerCase())) return false;
        }
        return true;
      })
      .sort((a, b) => b.reportDate.localeCompare(a.reportDate));
  }, [briefings, tab, centerFilter, priorityFilter, query]);

  const drawerItem = useMemo(() => briefings.find((b) => b.id === drawerId) ?? null, [briefings, drawerId]);
  const detailItem = useMemo(() => briefings.find((b) => b.id === detailId) ?? null, [briefings, detailId]);

  const actionCount = useMemo(
    () => briefings.filter((b) => ["Cần giải trình", "Cần bổ sung", "Theo dõi"].includes(b.status)).length,
    [briefings]
  );

  // Only show comment cards in the right rail for blocks that ALREADY have responses OR are currently being edited!
  const railBlocks = useMemo(() => {
    if (!detailItem) return [];
    return detailItem.blocks.filter((bl) => {
      if (!bl.requiresResponse) return false;
      if (blockFilter !== "all" && blockFilter !== "open" && bl.priority !== blockFilter) return false;
      return bl.responses.length > 0 || editingBlockId === bl.id;
    });
  }, [detailItem, blockFilter, editingBlockId]);

  const measureRailPositions = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap || !detailItem) return;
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
    setRailHeight(Math.max(240, Math.round(floor)));
  }, [detailItem, railBlocks]);

  useLayoutEffect(() => {
    measureRailPositions();
    const id = requestAnimationFrame(measureRailPositions);
    window.addEventListener("resize", measureRailPositions);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("resize", measureRailPositions);
    };
  }, [measureRailPositions, openToggles, editingBlockId, activeBlockId, briefings, detailId, blockFilter]);

  function openExplainForBlock(blockId: string) {
    setActiveBlockId(blockId);
    setEditingBlockId(blockId);
    setResponseText("");
    setResponseEvidence("");
  }

  function submitExplanation(briefingId: string, blockId: string) {
    if (!responseText.trim()) {
      showToast("Vui lòng nhập nội dung giải trình.");
      return;
    }
    const now = new Date().toISOString();
    setBriefings((prev) =>
      prev.map((b) => {
        if (b.id !== briefingId) return b;
        const blocks = b.blocks.map((bl) => {
          if (bl.id !== blockId) return bl;
          return {
            ...bl,
            blockStatus: "EXPLAINED" as BlockStatus,
            responses: [
              ...bl.responses,
              {
                id: `rsp-${Date.now()}`,
                authorRole: "MANAGER" as const,
                authorName: b.managerName,
                category: responseCategory,
                text: responseText.trim(),
                ...(responseEvidence.trim() ? { evidenceLink: responseEvidence.trim() } : {}),
                createdAt: now,
              },
            ],
          };
        });
        return {
          ...b,
          managerReview: "Đang xử lý",
          updatedAt: now,
          blocks,
        };
      })
    );
    setEditingBlockId(null);
    setActiveBlockId(blockId);
    setResponseText("");
    setResponseEvidence("");
    showToast(`Đã lưu giải trình cố định tại ${blockId} (sẵn sàng đồng bộ POM).`);
  }

  function submitToFounder(briefingId: string) {
    const now = new Date().toISOString();
    setBriefings((prev) =>
      prev.map((b) =>
        b.id === briefingId
          ? {
              ...b,
              status: "Chờ Founder",
              managerReview: "Đã trình",
              founderReview: "Chờ duyệt",
              updatedAt: now,
            }
          : b
      )
    );
    showToast("Đã chuyển Bản tin sang Chờ Founder duyệt.");
  }

  const handleLinkPreview = (link: DeepLinkRef) => {
    showToast(`Deep-link (${link.kind === "record" ? "Hồ sơ" : "Danh sách"}): ${link.href}`);
  };

  function renderDocRow(block: BriefingBlock) {
    if (block.type === "divider") {
      return (
        <div key={block.id} className={styles.gdocRow}>
          <div className={styles.gdocContentCol}>
            <hr className={styles.divider} />
          </div>
        </div>
      );
    }

    if (block.type === "section_header") {
      return (
        <div key={block.id} className={styles.gdocRow}>
          <div className={styles.gdocContentCol}>
            <h2 className={styles.gdocH2}>{block.title}</h2>
          </div>
        </div>
      );
    }

    if (block.type === "callout") {
      return (
        <div key={block.id} className={styles.gdocRow}>
          <div className={styles.gdocCallout}>
            {block.title ? <strong>{block.title}</strong> : null}
            {block.content}
          </div>
        </div>
      );
    }

    if (block.type === "evidence_strip" && block.evidence) {
      const expanded = Boolean(openToggles[block.id]);
      return (
        <div key={block.id} className={styles.gdocRow}>
          <div className={styles.gdocContentCol}>
            <button type="button" className={styles.toggleTrigger} onClick={() => toggleSection(block.id)}>
              <span>{expanded ? "▾" : "▸"}</span>
              <span>{block.title || "Ảnh minh chứng"} ({block.evidence.length})</span>
            </button>
            {expanded ? (
              <div className={styles.toggleBody}>
                <div className={styles.evidenceGrid}>
                  {block.evidence.map((ev) => (
                    <div
                      key={ev.id}
                      className={`${styles.evidenceTile} ${
                        ev.tone === "ok"
                          ? styles.evidenceOk
                          : ev.tone === "warn"
                          ? styles.evidenceWarn
                          : styles.evidenceMissing
                      }`}
                    >
                      <strong>{ev.label}</strong>
                      <span>{ev.caption}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      );
    }

    if (block.type === "table" && block.headers && block.rows) {
      const expanded = openToggles[block.id] ?? true;
      return (
        <div key={block.id} className={styles.gdocRow}>
          <div className={styles.gdocContentCol}>
            <button type="button" className={styles.toggleTrigger} onClick={() => toggleSection(block.id)}>
              <span>{expanded ? "▾" : "▸"}</span>
              <span>Bảng đối chiếu nhanh ({block.rows.length} dòng)</span>
            </button>
            {expanded ? (
              <div className={styles.toggleBody}>
                <div className={styles.tableWrap}>
                  <table className={styles.flatTable}>
                    <thead>
                      <tr>
                        {block.headers.map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                        <th>Liên kết</th>
                      </tr>
                    </thead>
                    <tbody>
                      {block.rows.map((row, idx) => (
                        <tr key={idx}>
                          {row.cells.map((c, ci) => (
                            <td key={ci}>{c}</td>
                          ))}
                          <td>
                            {row.href ? (
                              <InlineLink
                                link={{
                                  kind: row.linkKind || "list",
                                  label: row.linkLabel || "Mở",
                                  href: row.href,
                                }}
                                onPreviewClick={standaloneShell ? handleLinkPreview : undefined}
                              />
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      );
    }

    if (block.type === "checklist" && block.checklist) {
      const expanded = Boolean(openToggles[block.id]);
      const doneCount = block.checklist.filter((c) => c.done).length;
      return (
        <div key={block.id} className={styles.gdocRow}>
          <div className={styles.gdocContentCol}>
            <button type="button" className={styles.toggleTrigger} onClick={() => toggleSection(block.id)}>
              <span>{expanded ? "▾" : "▸"}</span>
              <span>{block.title || "Checklist"} ({doneCount}/{block.checklist.length})</span>
            </button>
            {expanded ? (
              <div className={styles.toggleBody}>
                <div className={styles.checkList}>
                  {block.checklist.map((item) => (
                    <label key={item.id} className={styles.checkRow}>
                      <input type="checkbox" checked={item.done} readOnly />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      );
    }

    if (block.type === "text") {
      return (
        <div key={block.id} className={styles.gdocRow}>
          <div className={styles.gdocContentCol} style={{ color: "#5e574f", fontSize: 13.5, lineHeight: 1.6 }}>
            {block.title ? <strong>{block.title}: </strong> : null}
            {block.content}
          </div>
        </div>
      );
    }

    // action_item: left P gutter | inline-linked sentence | hover-revealed Giải trình icon
    const isActive = activeBlockId === block.id || editingBlockId === block.id;
    const hasResp = block.responses.length > 0;
    return (
      <div
        key={block.id}
        ref={(el) => {
          rowRefs.current[block.id] = el;
        }}
        className={`${styles.gdocRow} ${styles.gdocRowAction} ${isActive ? styles.gdocRowActive : ""}`}
        data-block-id={block.id}
        onClick={() => setActiveBlockId(block.id)}
      >
        <div className={styles.pGutter}>
          <span className={`${styles.pTagRail} ${priorityClass(block.priority)}`}>{block.priority}</span>
        </div>
        <div className={styles.gdocText}>
          <RichText
            segments={block.segments}
            fallback={`${block.title ?? ""}${block.content ? ` — ${block.content}` : ""}`}
            onPreviewClick={standaloneShell ? handleLinkPreview : undefined}
          />
        </div>
        <button
          type="button"
          className={`${styles.rowExplainIcon} ${hasResp ? styles.rowExplainIconShown : ""} ${editingBlockId === block.id ? styles.rowExplainIconActive : ""}`}
          title={hasResp ? `Xem / phản hồi giải trình (${block.id})` : `Giải trình ${block.id}`}
          aria-label={hasResp ? `Phản hồi giải trình ${block.id}` : `Giải trình ${block.id}`}
          onClick={(e) => {
            e.stopPropagation();
            if (hasResp) {
              setActiveBlockId(block.id);
              setEditingBlockId(editingBlockId === block.id ? null : block.id);
            } else {
              openExplainForBlock(block.id);
            }
          }}
        >
          💬
        </button>
      </div>
    );
  }

  const content = detailItem ? (() => {
    const open = countOpenBlocks(detailItem);
    const explainedCount = detailItem.blocks.filter((bl) => bl.requiresResponse && bl.blockStatus === "EXPLAINED").length;
    const visibleBlocks = detailItem.blocks.filter((bl) => {
      if (blockFilter === "all") return true;
      if (blockFilter === "open") return bl.requiresResponse;
      return bl.priority === blockFilter;
    });

    return (
      <div>
        <div className={styles.docTopBar} style={{ maxWidth: "100%", borderBottom: "1px solid #e7e0d7", paddingBottom: 10 }}>
          <button
            type="button"
            className={styles.filterGhost}
            onClick={() => {
              setDetailId(null);
              setEditingBlockId(null);
              setActiveBlockId(null);
            }}
          >
            ← Quay lại Bản tin
          </button>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span className={styles.demoPill}>M1-A · Dữ liệu mẫu</span>
          </div>
        </div>

        <div className={styles.gdocWrap} ref={wrapRef}>
          {/* Left/Main Flat Document Paper */}
          <article className={styles.gdocPaper}>
            <div className={styles.docTitleRow}>
              <h1 className={styles.docTitle}>
                {detailItem.centerName} · {formatDateVi(detailItem.reportDate)}
              </h1>
            </div>

            <div className={styles.propsTable} aria-label="Thuộc tính bản tin">
              <div className={styles.propRow}>
                <span className={styles.propKey}>Trạng thái</span>
                <span className={styles.propVal}>
                  <span className={`${styles.badge} ${statusClass(detailItem.status)}`}>{detailItem.status}</span>
                </span>
              </div>
              <div className={styles.propRow}>
                <span className={styles.propKey}>Còn mở</span>
                <span className={styles.propVal}>
                  <strong>{open.total} mục</strong>
                  {open.p0 > 0 ? <span className={`${styles.badge} ${styles.p0}`}>{open.p0} P0</span> : null}
                  {open.p1 > 0 ? <span className={`${styles.badge} ${styles.p1}`}>{open.p1} P1</span> : null}
                  {open.p2 > 0 ? <span className={`${styles.badge} ${styles.p2}`}>{open.p2} P2</span> : null}
                  {explainedCount > 0 ? (
                    <span className={`${styles.badge} ${styles.statusWait}`}>{explainedCount} đã giải trình</span>
                  ) : null}
                </span>
              </div>
              <div className={styles.propRow}>
                <span className={styles.propKey}>Manager / Review</span>
                <span className={styles.propVal}>
                  {detailItem.managerName} · {detailItem.managerReview} / Founder: {detailItem.founderReview}
                </span>
              </div>
              <div className={styles.propRow}>
                <span className={styles.propKey}>Nguồn</span>
                <span className={styles.propVal} style={{ color: "#6f675e" }}>
                  {detailItem.sourceRef} · mã {detailItem.code}
                </span>
              </div>
            </div>

            <div className={styles.docFilterRow}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {(["all", "open", "P0", "P1", "P2", "P3"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`${styles.filterGhost} ${blockFilter === f ? styles.filterGhostActive : ""}`}
                    onClick={() => setBlockFilter(f)}
                  >
                    {f === "all" ? "Tất cả" : f === "open" ? "Cần giải trình" : f}
                  </button>
                ))}
              </div>
              <span className={styles.muted}>Di chuột vào dòng → bấm 💬 để giải trình</span>
            </div>

            <div className={styles.docFlow}>
              {visibleBlocks.map((bl) => renderDocRow(bl))}
            </div>

            <section className={styles.historyBox} aria-label="Lịch sử bản tin">
              <span className={styles.muted}>
                Cập nhật gần nhất: {formatDateTimeVi(detailItem.updatedAt)} · Giải trình neo cố định theo đúng block (không trượt theo cuộn trang) để đối chiếu side-by-side về Pi3 POM.
              </span>
            </section>
          </article>

          {/* Right Blank-by-Default Anchored Comment Rail (Google Docs style) */}
          <aside className={styles.gdocRail} aria-label="Cột giải trình" style={{ minHeight: railHeight }}>
            {railBlocks.map((bl) => {
              const isSelected = activeBlockId === bl.id;
              const isEditing = editingBlockId === bl.id;
              const hasResp = bl.responses.length > 0;
              return (
                <div
                  key={bl.id}
                  ref={(el) => {
                    cardRefs.current[bl.id] = el;
                  }}
                  data-rail-id={bl.id}
                  style={{ top: cardTops[bl.id] ?? 0 }}
                  className={`${styles.railCard} ${styles.gdocRailAnchored} ${isSelected ? styles.railCardActive : ""}`}
                  onClick={() => setActiveBlockId(bl.id)}
                >
                  <div className={styles.railCardHead}>
                    <div className={styles.railCardMeta}>
                      <span className={`${styles.pTagRail} ${priorityClass(bl.priority)}`}>{bl.priority}</span>
                      <span className={styles.blockId}>{bl.id}</span>
                    </div>
                    <span className={styles.muted} style={{ fontSize: 11.5 }}>
                      {blockStatusLabel(bl.blockStatus)}
                    </span>
                  </div>

                  {hasResp ? (
                    <div className={styles.railThread}>
                      {bl.responses.map((r) => (
                        <div
                          key={r.id}
                          className={`${styles.railMsg} ${r.authorRole === "FOUNDER" ? styles.railMsgFounder : ""}`}
                        >
                          <div>
                            <strong>{r.authorRole === "MANAGER" ? r.authorName : `Founder · ${r.authorName}`}</strong>{" "}
                            <span className={styles.muted}>
                              {r.category ? `· ${r.category}` : r.decision ? `· ${r.decision}` : ""} · {formatDateTimeVi(r.createdAt)}
                            </span>
                          </div>
                          <span>{r.text}</span>
                          {r.evidenceLink ? <span className={styles.muted}>Minh chứng: {r.evidenceLink}</span> : null}
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {isEditing ? (
                    <div className={styles.railForm} onClick={(e) => e.stopPropagation()}>
                      <select
                        className={styles.select}
                        value={responseCategory}
                        onChange={(e) => setResponseCategory(e.target.value as ResponseCategory)}
                        aria-label="Phân loại giải trình"
                      >
                        {RESPONSE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <textarea
                        className={styles.textarea}
                        placeholder="Nguyên nhân, hướng xử lý & thời gian…"
                        value={responseText}
                        onChange={(e) => setResponseText(e.target.value)}
                        autoFocus
                      />
                      <input
                        className={styles.input}
                        placeholder="Link minh chứng (tùy chọn)"
                        value={responseEvidence}
                        onChange={(e) => setResponseEvidence(e.target.value)}
                      />
                      <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                        <button type="button" className={styles.hoverBtn} onClick={() => setEditingBlockId(null)}>
                          Hủy
                        </button>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnPrimary}`}
                          style={{ padding: "5px 10px", fontSize: 12.5 }}
                          onClick={() => submitExplanation(detailItem.id, bl.id)}
                        >
                          Lưu
                        </button>
                      </div>
                    </div>
                  ) : bl.blockStatus !== "ACCEPTED" ? (
                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                      <button
                        type="button"
                        className={styles.hoverBtn}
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
      </div>
    );
  })() : (
    <div>
      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}>Back Office · City Manager</span>
          <h1 className={styles.title}>Bản tin</h1>
          <p className={styles.subtitle}>Mỗi dòng là 1 ngày vận hành theo Center · Mở từng bản tin để đọc báo cáo phẳng và giải trình trực tiếp tại từng dòng.</p>
        </div>
        <span className={styles.demoPill}>M1-A · Dữ liệu mẫu tổng hợp</span>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.tabs} role="tablist" aria-label="Lọc nhanh bản tin">
          {VIEW_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`${styles.tab} ${tab === t.id ? styles.tabActive : ""}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className={styles.filters}>
          <select
            className={styles.select}
            value={centerFilter}
            onChange={(e) => setCenterFilter(e.target.value)}
            aria-label="Lọc Center"
          >
            <option value="all">Tất cả Center trong quyền</option>
            {BRIEFING_CENTERS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className={styles.select}
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Lọc mức ưu tiên"
          >
            <option value="all">Mọi mức P0–P3</option>
            <option value="P0">Có mục P0</option>
            <option value="P1">Có mục P1</option>
            <option value="P2">Có mục P2</option>
            <option value="P3">Có mục P3</option>
          </select>
          <input
            className={styles.input}
            placeholder="Tìm mã ngày, nhân sự, việc…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className={styles.panel}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Ngày</th>
                <th>Center</th>
                <th>Trạng thái</th>
                <th>Còn mở</th>
                <th>Manager</th>
                <th>Review</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: 32, color: "var(--muted)" }}>
                    Không có bản tin phù hợp bộ lọc.
                  </td>
                </tr>
              ) : (
                filtered.map((b) => {
                  const open = countOpenBlocks(b);
                  return (
                    <tr
                      key={b.id}
                      className={styles.rowClick}
                      onClick={() => setDrawerId(b.id)}
                    >
                      <td>
                        <div className={styles.codeLink}>{formatDateVi(b.reportDate)}</div>
                        <div className={styles.muted}>{b.code}</div>
                      </td>
                      <td>{b.centerName}</td>
                      <td>
                        <span className={`${styles.badge} ${statusClass(b.status)}`}>{b.status}</span>
                      </td>
                      <td>
                        <div className={styles.openStack}>
                          <strong>{open.total}</strong>
                          {open.p0 > 0 ? <span className={`${styles.badge} ${styles.p0}`}>{open.p0} P0</span> : null}
                          {open.p1 > 0 ? <span className={`${styles.badge} ${styles.p1}`}>{open.p1} P1</span> : null}
                        </div>
                      </td>
                      <td>{b.managerName}</td>
                      <td>
                        <div>{b.managerReview}</div>
                        <div className={styles.muted}>Founder: {b.founderReview}</div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {drawerItem ? (
        <div className={styles.scrim} onClick={() => setDrawerId(null)}>
          <aside className={styles.drawer} onClick={(e) => e.stopPropagation()} aria-label="Xem nhanh bản tin">
            <div className={styles.drawerHead}>
              <div>
                <div className={styles.muted}>{drawerItem.centerName} · {drawerItem.code}</div>
                <h2 style={{ margin: "4px 0 0", fontSize: 20 }}>{formatDateVi(drawerItem.reportDate)}</h2>
                <span className={`${styles.badge} ${statusClass(drawerItem.status)}`} style={{ marginTop: 6 }}>
                  {drawerItem.status}
                </span>
              </div>
              <button type="button" className={styles.btn} onClick={() => setDrawerId(null)}>
                Đóng ×
              </button>
            </div>
            <div className={styles.drawerBody}>
              <div className={styles.propsTable} style={{ marginBottom: 0 }}>
                <div className={styles.propRow} style={{ gridTemplateColumns: "100px 1fr" }}>
                  <span className={styles.propKey}>Manager</span>
                  <span className={styles.propVal}>{drawerItem.managerName}</span>
                </div>
                <div className={styles.propRow} style={{ gridTemplateColumns: "100px 1fr" }}>
                  <span className={styles.propKey}>Review</span>
                  <span className={styles.propVal}>{drawerItem.managerReview} / {drawerItem.founderReview}</span>
                </div>
              </div>
              <div>
                <h3 style={{ margin: "0 0 8px", fontSize: 13.5 }}>Mục cần giải trình</h3>
                <div style={{ display: "grid", gap: 10 }}>
                  {drawerItem.blocks
                    .filter((bl) => bl.requiresResponse)
                    .map((bl) => (
                      <div key={bl.id} style={{ display: "grid", gridTemplateColumns: "38px 1fr", gap: 8, paddingBottom: 10, borderBottom: "1px solid #f0ebe3" }}>
                        <span className={`${styles.pTagRail} ${priorityClass(bl.priority)}`}>{bl.priority}</span>
                        <div>
                          <div style={{ fontSize: 13.5, lineHeight: 1.5 }}>
                            <RichText
                              segments={bl.segments}
                              fallback={bl.title}
                              onPreviewClick={standaloneShell ? handleLinkPreview : undefined}
                            />
                          </div>
                          <span className={styles.muted}>{blockStatusLabel(bl.blockStatus)}</span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
            <div className={styles.drawerFoot}>
              <button type="button" className={styles.btn} onClick={() => setDrawerId(null)}>
                Đóng
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                onClick={() => {
                  setDetailId(drawerItem.id);
                  setDrawerId(null);
                  setBlockFilter("all");
                  setActiveBlockId(null);
                  setEditingBlockId(null);
                }}
              >
                Mở bản tin →
              </button>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );

  const toastEl = toast ? (
    <div
      role="status"
      style={{
        position: "fixed",
        bottom: 20,
        right: 20,
        zIndex: 60,
        background: "#23201d",
        color: "#fff",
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

  if (!standaloneShell) {
    return (
      <>
        {content}
        {toastEl}
      </>
    );
  }

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <div className={styles.brandMark}>BO</div>
          <div className={styles.brandText}>
            <strong>PINO Back Office</strong>
            <span>M1-A Preview · i3</span>
          </div>
        </div>
        <div className={styles.navGroup}>
          <div className={styles.navLabel}>Workspace</div>
          <button
            type="button"
            className={`${styles.navItem} ${styles.navItemActive}`}
            onClick={() => {
              setDetailId(null);
              setDrawerId(null);
              setEditingBlockId(null);
              setActiveBlockId(null);
            }}
          >
            <span>Bản tin</span>
            {actionCount > 0 ? <span className={styles.navBadge}>{actionCount}</span> : null}
          </button>
          <button type="button" className={styles.navItem} onClick={() => showToast("Mục tham chiếu: /bo")}>
            <span>Hôm nay</span>
          </button>
          <button type="button" className={styles.navItem} onClick={() => showToast("Mục tham chiếu: /bo/workforce/timekeeping (PAP-3013)")}>
            <span>Timekeeping</span>
          </button>
          <button type="button" className={styles.navItem} onClick={() => showToast("Mục tham chiếu: /bo/opening-evidence")}>
            <span>Mở lớp & ca</span>
          </button>
        </div>
      </aside>
      <main className={styles.main}>
        {content}
        {toastEl}
      </main>
    </div>
  );
}
