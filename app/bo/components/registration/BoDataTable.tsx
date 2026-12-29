"use client";
import { BoTablePending } from "./BoTablePending";
import { BoApplicationShellContext } from "../../shell/BoApplicationShellContext";
import { Fragment, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faFilter, faTableColumns, faRotateLeft, faLayerGroup } from "@fortawesome/free-solid-svg-icons";
import { frozenPrefix, normalizeFreezeBoundary } from "@/lib/tdd-column-freeze";
import {BoStagingPresentation} from "./BoStagingPresentation";
import {statusViews} from "@/lib/bo-status-views";
import {fitColumns} from "@/lib/bo-fit-columns";
import { BoViewTabs } from "./BoViewTabs";
import { BoValue } from "./BoValue";
import { BoFilters, type BoSavedView, type BoTableUpdate } from "./BoTableSettings";
import { display, opLabels, tableRows, type BoField, type BoModule, type BoRecord, type BoTableState } from "@/lib/bo-registration";
import type { TablePolicy } from "@/app/components/workspace-renderer/TablePolicy";
import { registeredTableRows } from "@/app/components/workspace-renderer/tableRows";
export function BoDataTable({ module, rows, loadState, value, update, page, setPage, onOpen, onPrimaryCellOpen, selected, onSettings, filterOpen, filterContent, setFilterOpen, views, changeViews, activeView, applyView, reset, undo, canUndo, minimal = false, legacyStyles = false, showChrome = true, hideViewTabs = false, policy, serverTotal, onCellEdit, canEditCell, builtInViews, freezeEnabled = false, totalKnown = true, openEnabled = true, nativeAvatarOpener = false, renderReadOnlyCell, readOnlyCellLabel }: { renderReadOnlyCell?: (record: BoRecord, field: BoField) => ReactNode | undefined; readOnlyCellLabel?: (record: BoRecord, field: BoField) => string | undefined; openEnabled?: boolean; nativeAvatarOpener?: boolean; totalKnown?: boolean; freezeEnabled?: boolean; policy?: TablePolicy; serverTotal?: number; onCellEdit?: (record: BoRecord, field: string, anchor: HTMLButtonElement) => void; canEditCell?: (record: BoRecord, field: string) => boolean; builtInViews?: ReactNode; legacyStyles?: boolean; minimal?: boolean; showChrome?: boolean; hideViewTabs?: boolean; module: BoModule; rows: BoRecord[]; loadState: string; value: BoTableState; update: BoTableUpdate; page: number; setPage: (p: number) => void; onOpen: (r: BoRecord) => void; onPrimaryCellOpen?: (r: BoRecord) => void; selected?: string; onSettings: (s: string) => void; filterOpen: boolean; filterContent?: ReactNode; setFilterOpen: (v: boolean) => void; views: BoSavedView[]; changeViews: (v: BoSavedView[]) => void; activeView: string | null; applyView: (v: BoSavedView | null) => void; reset: () => void; undo: () => void; canUndo: boolean }) {
  const schemaFields = useMemo(() => value.order.filter(key => value.visible.includes(key)).map(key => module.fields.find(f => f.key === key)!), [value.order, value.visible, module.fields]);
  const found = useMemo(
    () => serverTotal !== undefined ? rows : policy ? registeredTableRows(rows, module.fields, value, policy) : tableRows(rows, module.fields, value),
    [serverTotal, rows, policy, module.fields, value],
  );
  const total = serverTotal ?? found.length, pages = Math.max(1, Math.ceil(total / value.pageSize)), current = Math.min(page, pages), offset = (current - 1) * value.pageSize, visible = serverTotal !== undefined ? found : found.slice(offset, offset + value.pageSize);
  const identity = policy?.identity ?? "name";
  const scrollRef = useRef<HTMLDivElement>(null);
  // PAP-2110: a colspan status must fit the visible scroll viewport, not the full table.
  const boShell = useContext(BoApplicationShellContext);
  const fit=useContext(BoStagingPresentation)&&!legacyStyles;
  const [space,setSpace]=useState(0);
  useEffect(()=>{
    const node=scrollRef.current;
    if(!fit||!node||typeof ResizeObserver==="undefined")return;
    const observer=new ResizeObserver(()=>setSpace(node.clientWidth));
    observer.observe(node);
    return ()=>observer.disconnect();
  },[fit]);
  const fields=useMemo(()=>{
    if(!fit)return schemaFields;
    const fitted=fitColumns(schemaFields,identity,space-(nativeAvatarOpener?56:0));
    return fitted.size?schemaFields.map(f=>({...f,w:fitted.get(f.key)??f.w})):schemaFields;
  },[schemaFields,identity,fit,space,nativeAvatarOpener]);
  const statusOnly = loadState !== "ready" || found.length === 0;
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!statusOnly || !scroll) return;
    const measure = () => scroll.style.setProperty("--bo-native-status-width", scroll.clientWidth + "px");
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(scroll);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      scroll.style.removeProperty("--bo-native-status-width");
    };
  }, [statusOnly]);
  const statusLayout: CSSProperties = { position: "sticky", left: 0, width: "var(--bo-native-status-width, 100%)", maxWidth: "100%", boxSizing: "border-box" };
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const filterSurfaceRef = useRef<HTMLDivElement>(null);
  // PAP-1869 / PAP-1867 — canonical DSA filter surface: Escape/outside dismiss.
  useEffect(() => {
    if (!filterOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      setFilterOpen(false);
      filterButtonRef.current?.focus({ preventScroll: true });
    };
    const onOutside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (filterButtonRef.current?.contains(target) || filterSurfaceRef.current?.contains(target)) return;
      setFilterOpen(false);
    };
    document.addEventListener("keydown", onEscape);
    document.addEventListener("pointerdown", onOutside);
    return () => {
      document.removeEventListener("keydown", onEscape);
      document.removeEventListener("pointerdown", onOutside);
    };
  }, [filterOpen, setFilterOpen]);
  const [freezeMenu, setFreezeMenu] = useState<{ key: string; x: number; y: number } | null>(null);
  const freezeTrigger = useRef<HTMLElement | null>(null);
  const [freezeNotice, setFreezeNotice] = useState("");
  const frozenThrough = freezeEnabled ? normalizeFreezeBoundary(value.frozenThrough, value.order, value.visible) : null;
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!freezeEnabled || !scroll) return;
    const table = scroll.querySelector<HTMLTableElement>("#typed-table");
    if (!table) return;
    function measure() {
      if (!table) return;
      const widths: Record<string, number> = {};
      const headers = [...table.querySelectorAll<HTMLTableCellElement>("thead th[data-column]")];
      for (const header of headers) widths[header.dataset.column!] = header.getBoundingClientRect().width;
      const opener = nativeAvatarOpener ? 56 : 0; // PAP-1810 / PNR-AVATAR-CRUD, native DSA opt-in; PAP-1437 remains global default.
      const prefix = frozenPrefix(fields.map(f => f.key), frozenThrough, widths, opener, scroll!.clientWidth);
      const offsets = new Map(prefix.map(v => [v.key, v.left]));
      for (const cell of table.querySelectorAll<HTMLElement>("th[data-column],td[data-freeze-column]")) {
        const left = offsets.get(cell.dataset.column ?? cell.dataset.freezeColumn ?? "");
        if (left === undefined) { delete cell.dataset.tddFreezeCell; cell.style.removeProperty("--tdd-freeze-left"); }
        else { cell.dataset.tddFreezeCell = ""; cell.style.setProperty("--tdd-freeze-left", left + "px"); }
      }
      scroll!.dataset.tddFreeze = "";
      scroll!.dataset.tddFreezeLimit = prefix.at(-1)?.key ?? "";
      setFreezeNotice(frozenThrough && prefix.at(-1)?.key !== frozenThrough ? "Màn hình quá hẹp: đã giảm số cột cố định để giữ vùng cuộn." : "");
    }
    measure();
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    resize?.observe(scroll);
    for (const header of table.querySelectorAll("thead th")) resize?.observe(header);
    window.addEventListener("resize", measure);
    return () => { resize?.disconnect(); window.removeEventListener("resize", measure); };
  }, [freezeEnabled, frozenThrough, fields, rows, loadState, value, nativeAvatarOpener]);
  useEffect(() => {
    if (!freezeMenu) return;
    const dismiss = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest("#tdd-freeze-menu,[data-freeze-trigger]")) setFreezeMenu(null);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setFreezeMenu(null); freezeTrigger.current?.focus({ preventScroll: true }); } };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    document.querySelector<HTMLButtonElement>("#tdd-freeze-menu [role=menuitem]:not(:disabled):not([aria-disabled=\"true\"])")?.focus();
    return () => { document.removeEventListener("pointerdown", dismiss); document.removeEventListener("keydown", escape); };
  }, [freezeMenu]);
  const openFreeze = (key: string, anchor: HTMLElement, point?: { x: number; y: number }) => {
    freezeTrigger.current = anchor;
    const box = anchor.getBoundingClientRect();
    setFreezeMenu({ key, x: Math.min(point?.x ?? box.left, window.innerWidth - 215), y: Math.min(point?.y ?? box.bottom, window.innerHeight - 240) });
  };
  const commitFreeze = (boundary: string | null) => {
    setFreezeMenu(null);
    update({ frozenThrough: boundary });
    freezeTrigger.current?.focus({ preventScroll: true });
  };

  const candidates = useMemo(() => {
    const list = [...new Set([...found.map(r => display(r[value.group])), ...(module.fields.find(f => f.key === value.group)?.options ?? [])])].sort((a, b) => a.localeCompare(b, "vi"));
    return value.groupDesc ? list.reverse() : list;
  }, [found, module.fields, value.group, value.groupDesc]);
  const cellLabel = (record: BoRecord, field: BoField) => (policy && !policy.edit.includes(field.key) ? readOnlyCellLabel?.(record, field) : undefined) ?? display(record[field.key]);
  function row(record: BoRecord) {
    return <tr key={record.id} data-record={record.id} data-open={openEnabled ? record.id : undefined}
      tabIndex={openEnabled ? 0 : undefined} aria-label={openEnabled ? "Mở Quick View " + record.name : undefined}
      className={(selected === record.id ? "selected " : "") + "tdd-data-row"}
      onClick={event => {
        if (!openEnabled) return;
        if (event.target instanceof Element && event.target.closest("button,a,input,select,textarea,[role=button]")) return;
        event.currentTarget.focus({ preventScroll: true });
        onOpen(record);
      }}
      onKeyDown={event => {
        if (!openEnabled) return;
        if (event.target !== event.currentTarget || !["Enter", " "].includes(event.key)) return;
        event.preventDefault();
        onOpen(record);
      }}>
      {nativeAvatarOpener ? <td className="first-quick-cell" data-native-avatar-open-cell=""><button type="button" className="row-open" aria-label={"Mở Quick View " + record.name} onClick={() => onOpen(record)}>↗</button></td> : null}
      {fields.map((f, index) => <td key={f.key} data-tdd-legacy-sticky-release={index === 1 && f.key !== identity ? "" : undefined} data-tdd-identity-column={f.key === identity ? "" : undefined} data-freeze-column={freezeEnabled ? f.key : undefined}
        className={legacyStyles ? undefined : "schema-column"}
        style={legacyStyles ? { width: f.w, minWidth: f.w } : { "--bo-column-width": f.w + "px" } as CSSProperties}>
        <button type="button" disabled={!openEnabled} className={"typed-cell" + (!openEnabled || ["id", "formula"].includes(f.type) ? " readonly" : "")}
          data-edit={f.key} aria-label={!openEnabled ? f.label + ": " + cellLabel(record,f) : onCellEdit && policy?.edit.includes(f.key) && (canEditCell?.(record,f.key) ?? true) ? "Sửa " + f.label + ": " + cellLabel(record,f) : "Mở Quick View " + record.name + " - " + f.label + ": " + cellLabel(record,f)}
          title={!openEnabled ? "Chỉ xem" : onCellEdit && policy?.edit.includes(f.key) && (canEditCell?.(record,f.key) ?? true) ? "Sửa " + f.label : "Mở Quick View"}
          onClick={onCellEdit && policy?.edit.includes(f.key) && (canEditCell?.(record,f.key) ?? true)
            ? event => onCellEdit(record, f.key, event.currentTarget)
            : f.key === identity && onPrimaryCellOpen ? () => onPrimaryCellOpen(record) : () => onOpen(record)}>
          {nativeAvatarOpener && f.key === identity ? <span data-avatar-person-lines=""><span data-avatar-person-primary="">{record.name}</span><small>Avatar: {typeof record.nickname === "string" && record.nickname.trim() ? record.nickname : "—"}</small></span> : (policy && !policy.edit.includes(f.key) ? renderReadOnlyCell?.(record,f) : undefined) ?? <BoValue field={f} value={record[f.key]} />}
        </button>
      </td>)}
    </tr>;
  }
  // Never filter a partial server page or override a module-specific workflow.
  const statusTabs=fit&&!builtInViews&&serverTotal===undefined&&!minimal&&(!policy||policy.viewActions.includes("apply"))
    ?statusViews(module.fields,value,policy?.filter):[];
  const tabs=builtInViews??statusTabs.map(v=><button key={v.id} type="button" role="tab"
    className={"view-tab"+(activeView===v.id?" active":"")} aria-selected={activeView===v.id}
    aria-controls="table-scroll" tabIndex={activeView===v.id?0:-1}
    onClick={()=>{applyView(v);setPage(1)}}>{v.name}</button>);
  return <div className="grid-card" data-native-avatar={nativeAvatarOpener ? "" : undefined}>{showChrome ? <><div className="view-tabs">{!hideViewTabs && <BoViewTabs builtIn={tabs} actions={policy?.viewActions} minimal={minimal} views={views} changeViews={changeViews} active={activeView} apply={applyView} onAdd={() => onSettings("views")} />}<div className="tabs-right">{totalKnown ? <span id="table-count" className="table-meta">{total} bản ghi</span> : null}</div></div>
    <div className="toolbar"><label className="search-field"><span>⌕</span><input id="search" type="search" aria-label="Tìm bất kỳ giá trị nào" placeholder="Tìm bất kỳ giá trị nào..." disabled={policy?.search.length === 0} value={value.search} onChange={e => update({ search: e.target.value })} /></label><button id="filter-toggle" ref={filterButtonRef} type="button" className="toolbar-button tdd-setting-icon" data-tdd-setting="filters" aria-label="Bộ lọc" title="Bộ lọc" aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}><FontAwesomeIcon icon={faFilter} aria-hidden="true" />{value.rules.length ? <b id="rules-count" className="filter-count" aria-hidden="true">{value.rules.length}</b> : null}</button>
      <button id="visible-columns" type="button" className="toolbar-button tdd-setting-icon" data-tdd-setting="properties" aria-label="Hiển thị thuộc tính" title="Hiển thị thuộc tính" onClick={() => onSettings("properties")}><FontAwesomeIcon icon={faTableColumns} aria-hidden="true" /></button>
      <button id="reset-all" type="button" className="toolbar-button tdd-setting-icon" data-tdd-setting="reset" aria-label="Đặt lại" title="Đặt lại" onClick={reset}><FontAwesomeIcon icon={faRotateLeft} aria-hidden="true" /></button>
      {!policy || policy.group.length > 0 ? <button id="group-shortcut" type="button" className="toolbar-button tdd-setting-icon" data-tdd-setting="group" aria-label="Nhóm" title="Nhóm" onClick={() => onSettings("group")}><FontAwesomeIcon icon={faLayerGroup} aria-hidden="true" /></button> : null}<div className="toolbar-spacer" /><button id="undo-v22" type="button" className="toolbar-button" disabled={!canUndo} aria-label="Hoàn tác" title="Hoàn tác (Ctrl+Z)" onClick={undo}>↶</button></div>
    {filterOpen ? <div ref={filterSurfaceRef} data-tdd-filter-surface="">{filterContent ?? <BoFilters fields={policy ? module.fields.filter(f => policy.filter.includes(f.key)) : module.fields} value={value} update={update} />}{!policy || policy.viewActions.includes("add") ? <div className="rules-actions"><button type="button" id="save-view" className="save-view-btn" onClick={() => onSettings("views")}>＋ Lưu thành Quick View</button></div> : null}</div> : null}
    <div id="active-chips" className={"filter-chips " + (value.rules.length ? "active" : "")}>{value.rules.map((rule, i) => <button type="button" className="chip" key={i} onClick={() => update({ rules: value.rules.filter((_, n) => n !== i) })}>{module.fields.find(f => f.key === rule.field)?.label} {opLabels[rule.op]} {rule.value} ×</button>)}</div>
    </> : null}
    <div className="table-scroll" data-tdd-freeze-viewport={freezeEnabled ? "" : undefined} id="table-scroll" ref={scrollRef}><table id="typed-table"><caption>{module.label}</caption><thead id="table-head"><tr>{nativeAvatarOpener ? <th scope="col" className="quick-open-th">Mở</th> : null}{fields.map((f, index) => <th key={f.key} data-column={f.key} data-tdd-legacy-sticky-release={index === 1 && f.key !== identity ? "" : undefined} data-tdd-identity-column={f.key === identity ? "" : undefined} tabIndex={0} aria-label={"Tùy chọn cột " + f.label + " (Shift+F10)"}
      onContextMenu={event => { event.preventDefault(); openFreeze(f.key, event.currentTarget, { x: event.clientX, y: event.clientY }); }}
      onKeyDown={event => {
        if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) {
          event.preventDefault();
          event.stopPropagation();
          openFreeze(f.key, event.currentTarget);
        }
      }} className={(legacyStyles ? "" : "schema-column ") + (f.key === identity ? "" : "column-draggable")} draggable={f.key !== identity} onDragStart={e => e.dataTransfer.setData("text/plain", f.key)} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const key = e.dataTransfer.getData("text/plain"); if (key === identity || f.key === identity || !value.order.includes(key) || key === f.key) return; const order = value.order.filter(k => k !== key); order.splice(order.indexOf(f.key), 0, key); update({ order }); }} style={legacyStyles ? { width: f.w, minWidth: f.w } : { "--bo-column-width": f.w + "px" } as CSSProperties}><button type="button" data-sort={f.key} disabled={policy && !policy.sort.includes(f.key)} title={"Sắp xếp theo " + f.label} onClick={() => update({ sort: f.key, desc: value.sort === f.key ? !value.desc : false })}>{f.label} <span className="column-type">{f.icon}</span> <span className="sort-icon">{value.sort === f.key ? value.desc ? "↓" : "↑" : "↕"}</span></button></th>)}</tr></thead><tbody id="table-body">{loadState !== "ready" ? <tr><td colSpan={fields.length + (nativeAvatarOpener ? 1 : 0)}>{boShell && loadState === "loading" ? <BoTablePending /> : <div className="empty-table" style={statusLayout} role={loadState === "loading" ? "status" : "alert"}>{loadState === "loading" ? "Đang tải dữ liệu…" : loadState}</div>}</td></tr> : !found.length ? <tr><td colSpan={fields.length + (nativeAvatarOpener ? 1 : 0)}><div className="empty-table" style={statusLayout}><strong>Không có bản ghi phù hợp</strong>Thử chỉnh điều kiện hoặc xóa bộ lọc.</div></td></tr> : value.group ? candidates.filter(group => !value.hiddenGroups.includes(group) && (!value.hideEmpty || visible.some(r => display(r[value.group]) === group))).map(group => <Fragment key={group}><tr className="group-heading-row"><td colSpan={fields.length + (nativeAvatarOpener ? 1 : 0)}><button type="button" className="group-toggle" aria-expanded={!value.collapsed.includes(group)} onClick={() => update({ collapsed: value.collapsed.includes(group) ? value.collapsed.filter(g => g !== group) : [...value.collapsed, group] })}><span className="group-caret">{value.collapsed.includes(group) ? "▸" : "▾"}</span><span className="group-pill">{group}</span><small>{found.filter(r => display(r[value.group]) === group).length} bản ghi</small></button></td></tr>{!value.collapsed.includes(group) ? visible.filter(r => display(r[value.group]) === group).map(row) : null}</Fragment>) : visible.map(row)}</tbody></table></div>
    {freezeNotice ? <p role="status" data-tdd-freeze-notice="" className="table-meta">{freezeNotice}</p> : null}
    {totalKnown ? <footer className="table-footer"><div><span id="result-count" className="result-label">{total} / {serverTotal ?? rows.length} bản ghi</span><span className="footer-dot">·</span></div><div className="pagination"><label>Hiển thị <select id="page-size" value={value.pageSize} onChange={e => update({ pageSize: Number(e.target.value) })}>{[8, 15, 30].map(n => <option key={n} value={n}>{n} dòng</option>)}</select></label><span id="page-range" className="page-counter">{found.length ? offset + 1 + "–" + Math.min(total, offset + value.pageSize) + " / " + total : "0 / 0"}</span><button type="button" id="prev-page" className="pager" aria-label="Trang trước" disabled={current <= 1} onClick={() => setPage(current - 1)}>‹</button><button type="button" id="next-page" className="pager" aria-label="Trang sau" disabled={current >= pages} onClick={() => setPage(current + 1)}>›</button></div></footer> : null}
    {freezeMenu ? createPortal(<div id="tdd-freeze-menu" className="view-context" role="menu" aria-label={"Tùy chọn cột " + (module.fields.find(f => f.key === freezeMenu.key)?.label ?? "")} data-tdd-column-menu="" data-tdd-freeze-menu={freezeEnabled ? "" : undefined} onKeyDown={event => {
      const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')];
      if (!items.length || !["ArrowDown", "ArrowUp", "Home", "End", "Tab"].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation();
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
        : (index + (event.key === "ArrowUp" || (event.key === "Tab" && event.shiftKey) ? -1 : 1) + items.length) % items.length;
      items[next].focus();
    }} style={{ left: Math.max(8, freezeMenu.x), top: Math.max(8, freezeMenu.y) }}>
      <button role="menuitem" type="button" disabled={!!policy && !policy.sort.includes(freezeMenu.key)}
        onClick={() => { setFreezeMenu(null); update({ sort: freezeMenu.key, desc: false }); freezeTrigger.current?.focus({ preventScroll: true }); }}>Sắp xếp tăng dần</button>
      <button role="menuitem" type="button" disabled={!!policy && !policy.sort.includes(freezeMenu.key)}
        onClick={() => { setFreezeMenu(null); update({ sort: freezeMenu.key, desc: true }); freezeTrigger.current?.focus({ preventScroll: true }); }}>Sắp xếp giảm dần</button>
      <button role="menuitem" type="button" disabled={freezeMenu.key === identity || value.visible.length <= 1}
        onClick={() => { setFreezeMenu(null); update({ visible: value.visible.filter(key => key !== freezeMenu.key) }); }}>Ẩn cột</button>
      <button role="menuitem" type="button" onClick={() => { setFreezeMenu(null); onSettings("properties"); }}>Hiển thị thuộc tính…</button>
      {freezeEnabled && freezeMenu.key !== identity && freezeMenu.key !== "id" ? <>
        <button role="menuitem" type="button" onClick={() => commitFreeze(freezeMenu.key)}>Cố định đến cột này</button>
        <button role="menuitem" type="button" disabled={fields.findIndex(f => f.key === freezeMenu.key) > fields.findIndex(f => f.key === frozenThrough)} onClick={() => {
          const visible = fields.map(f => f.key);
          const index = visible.indexOf(freezeMenu.key);
          commitFreeze(visible.slice(1, index).filter(key => key !== "id").at(-1) ?? null);
        }}>Bỏ cố định từ cột này</button>
      </> : null}
    </div>, document.body) : null}
  </div>;
}
