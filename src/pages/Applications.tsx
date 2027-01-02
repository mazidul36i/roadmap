import { useState, useMemo, useEffect, useRef } from "react";
import { Plus, Search, X, GripVertical, ExternalLink, MapPin, Clock, UserRound, CalendarDays, Hourglass, LayoutGrid, List, Building2, ArrowUpDown, Briefcase, Download } from "lucide-react";
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
  MeasuringStrategy,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useApp } from "@context/AppContext";
import type { Application, AppStatus } from "@app-types/index";
import { APP_STATUSES } from "@content/taxonomy";
import { trackerUrlFor } from "@lib/tracker";
import { downloadText, toCsv } from "@lib/csv";
import { localDateKey } from "@lib/dates";
import { useLocalStorage } from "@lib/hooks/useLocalStorage";
import {
  CLOSED_STATUSES, QUIET_DAYS, filterApps, groupByCompany, isQuiet, nextInterview, pipelineStats, relativeDay, shortDate, sortApps,
  type AddedWithin, type SortKey,
} from "@lib/pipeline";
import { cx } from "@ui/index";
import p from "./Pipeline.module.css";

const STATUS_COLOR: Record<AppStatus, string> = {
  wishlist: "var(--text-muted)",
  applied: "var(--info)",
  referred: "var(--accent-light)",
  "interview-scheduled": "var(--warning)",
  "technical-round": "var(--warning)",
  "system-design-round": "var(--warning)",
  offer: "var(--success)",
  rejected: "var(--danger)",
  withdrawn: "var(--text-muted)",
};

const STATUSES = APP_STATUSES.map(s => ({ ...s, color: STATUS_COLOR[s.key] }));

/** A stable hue per company so the same company always gets the same badge colour. */
function hueFor(name: string): number {
  let h = 0;
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

function CompanyAvatar({ name, size = 28 }: { name: string; size?: number }) {
  const letter = (name.trim()[0] || "?").toUpperCase();
  const hue = hueFor(name);
  return (
    <span
      className={p.avatar}
      style={{ width: size, height: size, fontSize: size * 0.45, background: `hsl(${hue} 55% 45% / 0.18)`, color: `hsl(${hue} 65% 62%)` }}
      aria-hidden
    >
      {letter}
    </span>
  );
}

const statusInfo = (key: AppStatus) => STATUSES.find(s => s.key === key) ?? STATUSES[0];

function StatusPill({ status }: { status: AppStatus }) {
  const s = statusInfo(status);
  return (
    <span className={p.pill} style={{ color: s.color, borderColor: `color-mix(in srgb, ${s.color} 40%, transparent)` }}>
      <span className={p.dot} style={{ background: s.color }} />
      {s.label}
    </span>
  );
}

function TrackerButton({ app, compact = false }: { app: Application; compact?: boolean }) {
  const link = trackerUrlFor(app);
  if (!link) return null;
  return (
    <a
      className={cx("btn btn-secondary btn-sm", p.trackerBtn)}
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      title={link}
      aria-label={`Open tracker for ${app.company}`}
      onClick={e => e.stopPropagation()}
      onPointerDown={e => e.stopPropagation()}
      onKeyDown={e => e.stopPropagation()}
    >
      <ExternalLink size={11} />{!compact && " Tracker"}
    </a>
  );
}

function InterviewChip({ app }: { app: Application }) {
  const next = nextInterview(app);
  if (next === null) return null;
  const soon = next - Date.now() < 3 * 24 * 60 * 60 * 1000;
  return (
    <span className={cx(p.chip, soon && p.chipSoon)} title="Next interview">
      <CalendarDays size={11} /> {shortDate(next)}
    </span>
  );
}

function StatusSelect({ app, onChange }: { app: Application; onChange: (s: AppStatus) => void }) {
  return (
    <select
      className={cx("form-select", p.statusSelect)}
      value={app.status}
      aria-label={`Status for ${app.company}`}
      onClick={e => e.stopPropagation()}
      onPointerDown={e => e.stopPropagation()}
      onKeyDown={e => e.stopPropagation()}
      onChange={e => onChange(e.target.value as AppStatus)}
    >
      {STATUSES.map(s2 => <option key={s2.key} value={s2.key}>{s2.label}</option>)}
    </select>
  );
}

function SortableCard({
  app,
  onClick,
  onStatusChange,
  isOverlay = false
}: {
  app: Application;
  onClick: () => void;
  onStatusChange: (s: AppStatus) => void;
  isOverlay?: boolean;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: app.id });
  const style = { transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };
  const added = relativeDay(app.createdAt);
  const quiet = isQuiet(app);

  return (
    <div ref={setNodeRef} style={style}>
      <div
        className={cx("kanban-card", p.card, isOverlay && "is-overlay")}
        onClick={onClick}
        role="button"
        tabIndex={0}
        onKeyDown={e => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick();
          }
        }}
        aria-label={`${app.company}${app.role ? `, ${app.role}` : ""}`}
      >
        <div className={p.cardTop}>
          <CompanyAvatar name={app.company} />
          <div className={p.cardTitle}>
            <div className={p.company} title={app.company}>{app.company || "Untitled"}</div>
            <div className={p.role} title={app.role}>{app.role}</div>
          </div>
          <button
            ref={setActivatorNodeRef}
            type="button"
            className={cx("drag-handle", p.handle)}
            aria-label={`Move ${app.company}. Press space, then arrow keys to change column.`}
            onClick={e => e.stopPropagation()}
            {...attributes}
            {...listeners}
          >
            <GripVertical size={14} />
          </button>
        </div>
        {(app.location || added) && (
          <div className={p.meta}>
            {app.location && <span title={app.location}><MapPin size={11} /> {app.location}</span>}
            {added && <span title={`Added ${new Date(app.createdAt).toLocaleString()}`}><Clock size={11} /> {added}</span>}
          </div>
        )}
        {(app.comp || app.referral || quiet || nextInterview(app) !== null) && (
          <div className={p.chips}>
            <InterviewChip app={app} />
            {quiet && <span className={cx(p.chip, p.chipQuiet)} title={`No status change in ${QUIET_DAYS}+ days. Worth a follow-up, or close it.`}><Hourglass size={11} /> No update in 3+ weeks</span>}
            {app.comp && <span className={cx(p.chip, p.chipComp)} title="Comp">{app.comp}</span>}
            {app.referral && <span className={cx(p.chip, p.chipRef)} title={`Referral: ${app.referral}`}><UserRound size={11} /> {app.referral}</span>}
          </div>
        )}
        <div className={p.cardActions}>
          <StatusSelect app={app} onChange={onStatusChange} />
          <TrackerButton app={app} />
        </div>
      </div>
    </div>
  );
}

function DroppableColumn({
  status,
  apps,
  onAdd,
  onCardClick,
  onStatusChange
}: {
  status: typeof STATUSES[0];
  apps: Application[];
  onAdd: () => void;
  onCardClick: (a: Application) => void;
  onStatusChange: (id: string, s: AppStatus) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status.key });

  return (
    <div ref={setNodeRef} className={`kanban-col ${isOver ? 'drag-over' : ''}`}>
      <div className="kanban-col-header" style={{ color: status.color }}>
        <div className="flex items-center gap-8">
          {status.label}
          <span className="badge badge-muted">{apps.length}</span>
        </div>
        <button className="btn btn-ghost btn-icon" style={{ padding: 4 }} onClick={onAdd} aria-label={`Add to ${status.label}`}>
          <Plus size={14} />
        </button>
      </div>

      <div className="kanban-col-content">
        <SortableContext items={apps.map(a => a.id)} strategy={verticalListSortingStrategy}>
          {apps.map(app => (
            <SortableCard
              key={app.id}
              app={app}
              onClick={() => onCardClick(app)}
              onStatusChange={(s) => onStatusChange(app.id, s)}
            />
          ))}
        </SortableContext>
        {apps.length === 0 && <div className={p.emptyCol}>Nothing here</div>}
      </div>
    </div>
  );
}

function ListView({ apps, onOpen, onStatusChange }: {
  apps: Application[];
  onOpen: (a: Application) => void;
  onStatusChange: (id: string, s: AppStatus) => void;
}) {
  return (
    <div className={p.tableWrap}>
      <table className={p.table}>
        <thead>
          <tr>
            <th>Company</th>
            <th>Role</th>
            <th className={p.hideSm}>Location</th>
            <th>Status</th>
            <th className={p.hideSm}>Added</th>
            <th className={p.hideMd}>Next interview</th>
            <th className={p.hideMd}>Comp</th>
            <th aria-label="Tracker" />
          </tr>
        </thead>
        <tbody>
          {apps.map(a => {
            const next = nextInterview(a);
            return (
              <tr key={a.id} onClick={() => onOpen(a)} tabIndex={0}
                  onKeyDown={e => { if (e.key === "Enter") onOpen(a); }}>
                <td>
                  <div className={p.cellCompany}>
                    <CompanyAvatar name={a.company} size={24} />
                    <span title={a.company}>{a.company || "Untitled"}</span>
                  </div>
                </td>
                <td className={p.cellRole} title={a.role}>{a.role}</td>
                <td className={cx(p.hideSm, p.cellMuted)} title={a.location}>{a.location}</td>
                <td><StatusSelect app={a} onChange={s => onStatusChange(a.id, s)} /></td>
                <td className={cx(p.hideSm, p.cellMuted)} title={a.createdAt ? new Date(a.createdAt).toLocaleString() : ""}>
                  {relativeDay(a.createdAt)}
                  {isQuiet(a) && " "}
                  {isQuiet(a) && <Hourglass size={11} className={p.quietIcon} role="img" aria-label={`No update in ${QUIET_DAYS}+ days`} />}
                </td>
                <td className={cx(p.hideMd, p.cellMuted)}>{next !== null ? shortDate(next) : ""}</td>
                <td className={cx(p.hideMd, p.cellMuted)}>{a.comp}</td>
                <td className={p.cellTracker}><TrackerButton app={a} compact /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CompaniesView({ apps, sort, onOpen }: {
  apps: Application[];
  sort: SortKey;
  onOpen: (a: Application) => void;
}) {
  const groups = useMemo(() => {
    const g = groupByCompany(apps);
    if (sort === "company") g.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    if (sort === "oldest") g.reverse();
    return g;
  }, [apps, sort]);

  return (
    <div className={p.companyGrid}>
      {groups.map(g => (
        <section key={g.key} className={p.companyCard}>
          <header className={p.companyHead}>
            <CompanyAvatar name={g.name} size={32} />
            <div className={p.cardTitle}>
              <div className={p.company}>{g.name}</div>
              <div className={p.role}>
                {g.apps.length} {g.apps.length === 1 ? "application" : "applications"}
                {g.active > 0 && ` · ${g.active} active`}
                {g.lastAdded > 0 && ` · last ${relativeDay(new Date(g.lastAdded).toISOString())}`}
              </div>
            </div>
          </header>
          <ul className={p.companyApps}>
            {sortApps(g.apps, sort === "company" ? "newest" : sort).map(a => (
              <li key={a.id} onClick={() => onOpen(a)} tabIndex={0} onKeyDown={e => { if (e.key === "Enter") onOpen(a); }}>
                <div className={p.companyAppMain}>
                  <span className={p.companyAppRole} title={a.role}>{a.role || "Untitled role"}</span>
                  <span className={p.cellMuted}>{[a.location, relativeDay(a.createdAt)].filter(Boolean).join(" · ")}</span>
                </div>
                <StatusPill status={a.status} />
                <TrackerButton app={a} compact />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

type View = "board" | "list" | "companies";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "newest", label: "Newest first" },
  { key: "oldest", label: "Oldest first" },
  { key: "updated", label: "Recently updated" },
  { key: "company", label: "Company A-Z" },
  { key: "stage", label: "Furthest stage" },
  { key: "next-interview", label: "Next interview" },
];

const ADDED: { key: AddedWithin; label: string }[] = [
  { key: "any", label: "Any time" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
];

export default function Applications() {
  const { state, dispatch } = useApp();
  const navigate = useNavigate();
  // While a card is dragged its new column is kept here and saved once, on drop,
  // so hovering over columns doesn't write (or award XP for) every column passed.
  const [drag, setDrag] = useState<{ id: string; status: AppStatus } | null>(null);
  // Search and status chips last for this tab, so they survive opening a card and coming back.
  const [query, setQuery] = useLocalStorage("forge:career:query", "", sessionStorage);
  const [statuses, setStatuses] = useLocalStorage<AppStatus[]>("forge:career:statuses", [], sessionStorage);
  const [quietOnly, setQuietOnly] = useLocalStorage("forge:career:quiet", false, sessionStorage);
  // Today's "follow up" link opens the board with this filter on.
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (!params.has("quiet")) return;
    setQuietOnly(true);
    setParams({}, { replace: true });
  }, [params, setParams, setQuietOnly]);
  const [view, setView] = useLocalStorage<View>("forge:career:view", "board");
  const [sort, setSort] = useLocalStorage<SortKey>("forge:career:sort", "newest");
  const [addedWithin, setAddedWithin] = useLocalStorage<AddedWithin>("forge:career:added", "any");
  const [hideClosed, setHideClosed] = useLocalStorage<boolean>("forge:career:hideClosed", false);
  const searchRef = useRef<HTMLInputElement>(null);

  // "/" jumps to search, like most list apps.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const stats = useMemo(() => pipelineStats(state.applications), [state.applications]);
  const quietCount = useMemo(() => state.applications.filter(a => isQuiet(a)).length, [state.applications]);
  const counts = useMemo(() => {
    const c: Partial<Record<AppStatus, number>> = {};
    for (const a of state.applications) c[a.status] = (c[a.status] ?? 0) + 1;
    return c;
  }, [state.applications]);

  const visible = useMemo(
    () => sortApps(filterApps(state.applications, { query, statuses, addedWithin, hideClosed, quietOnly }), sort),
    [state.applications, query, statuses, addedWithin, hideClosed, quietOnly, sort],
  );

  const boardColumns = STATUSES.filter(s => {
    if (statuses.length) return statuses.includes(s.key);
    if (hideClosed) return !CLOSED_STATUSES.includes(s.key);
    return true;
  });

  const exportCsv = () => {
    const head = ["Company", "Role", "Location", "Comp", "Status", "Referral", "Added", "Status changed", "Tracker link", "Notes"];
    const rows = visible.map(a => [
      a.company, a.role, a.location, a.comp, statusInfo(a.status).label, a.referral,
      a.createdAt?.slice(0, 10), a.statusChangedAt?.slice(0, 10), trackerUrlFor(a), a.notes,
    ]);
    downloadText(toCsv([head, ...rows]), `applications-${localDateKey()}.csv`);
  };
  const filtersOn = !!query || statuses.length > 0 || addedWithin !== "any" || hideClosed || quietOnly;
  const clearAll = () => { setQuery(""); setStatuses([]); setAddedWithin("any"); setHideClosed(false); setQuietOnly(false); };
  const toggleStatus = (k: AppStatus) => setStatuses(list => list.includes(k) ? list.filter(x => x !== k) : [...list, k]);
  const open = (a: Application) => navigate(`/career/${a.id}`);
  const setStatus = (id: string, status: AppStatus) => dispatch({ type: "UPDATE_APPLICATION_STATUS", id, status });

  const statusOf = (a: Application) => (drag?.id === a.id ? drag.status : a.status);
  const columnFor = (overId: string | number) =>
    STATUSES.find(s => s.key === overId)?.key ?? (() => { const o = visible.find(a => a.id === overId); return o && statusOf(o); })();

  const handleDragStart = ({ active }: DragStartEvent) => {
    const a = state.applications.find(x => x.id === active.id);
    if (a) setDrag({ id: a.id, status: a.status });
  };
  const handleDragOver = ({ active, over }: DragOverEvent) => {
    const col = over && columnFor(over.id);
    if (col) setDrag({ id: String(active.id), status: col });
  };
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    const col = (over && columnFor(over.id)) || drag?.status;
    const a = state.applications.find(x => x.id === active.id);
    if (a && col && col !== a.status) setStatus(a.id, col);
    setDrag(null);
  };

  const activeApp = drag ? state.applications.find(a => a.id === drag.id) : null;

  return (
    <div className={p.page}>
      {/* Headline numbers */}
      <div className={p.header}>
        <div className={p.stats}>
          <Stat label="Total" value={stats.total} />
          <Stat label="Active" value={stats.active} />
          <Stat label="Added this week" value={stats.addedThisWeek} />
          <Stat label="Interviewing" value={stats.interviewing} tone="var(--warning)" />
          <Stat label="Offers" value={stats.offers} tone="var(--success)" />
          {stats.responseRate !== null && <Stat label="Response rate" value={`${stats.responseRate}%`} />}
        </div>
        <div className={p.headerActions}>
          {visible.length > 0 && (
            <button className="btn btn-secondary" onClick={exportCsv} title={filtersOn ? "Export the applications shown" : "Export all applications"}>
              <Download size={14} /> Export CSV
            </button>
          )}
          <button className="btn btn-primary" onClick={() => navigate("/career/new")}>
            <Plus size={14} /> Add application
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div className={p.toolbar}>
        <div className={cx("search-bar", p.search)}>
          <Search size={14} />
          <input
            ref={searchRef}
            placeholder="Search company, role, location, notes…  ( / )"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => { if (e.key === "Escape") { setQuery(""); e.currentTarget.blur(); } }}
            aria-label="Search applications"
          />
          {query && (
            <button className={p.clearSearch} onClick={() => setQuery("")} aria-label="Clear search"><X size={14} /></button>
          )}
        </div>

        <div className={p.segmented} role="tablist" aria-label="View">
          {([["board", "Board", LayoutGrid], ["list", "List", List], ["companies", "Companies", Building2]] as const).map(([k, label, Icon]) => (
            <button key={k} role="tab" aria-selected={view === k} className={cx(p.segment, view === k && p.segmentOn)} onClick={() => setView(k)}>
              <Icon size={14} /> <span>{label}</span>
            </button>
          ))}
        </div>

        <label className={p.control}>
          <ArrowUpDown size={13} />
          <select className="form-select" value={sort} onChange={e => setSort(e.target.value as SortKey)} aria-label="Sort by">
            {SORTS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>

        <label className={p.control}>
          <Clock size={13} />
          <select className="form-select" value={addedWithin} onChange={e => setAddedWithin(e.target.value as AddedWithin)} aria-label="Added within">
            {ADDED.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>

        <label className={p.toggle}>
          <input type="checkbox" checked={hideClosed} onChange={e => setHideClosed(e.target.checked)} />
          Hide offer, rejected and withdrawn
        </label>
      </div>

      {/* Status filter chips (pick several) */}
      <div className={p.statusChips}>
        {STATUSES.filter(s => counts[s.key]).map(s => {
          const on = statuses.includes(s.key);
          return (
            <button key={s.key} className={cx(p.statusChip, on && p.statusChipOn)} style={on ? { borderColor: s.color } : undefined}
                    onClick={() => toggleStatus(s.key)} aria-pressed={on}>
              <span className={p.dot} style={{ background: s.color }} />
              {s.label}
              <span className={p.count}>{counts[s.key]}</span>
            </button>
          );
        })}
        {(quietCount > 0 || quietOnly) && (
          <button className={cx(p.statusChip, quietOnly && p.statusChipOn)} onClick={() => setQuietOnly(!quietOnly)} aria-pressed={quietOnly}
                  title={`Applied or referred, with no status change in ${QUIET_DAYS}+ days`}>
            <Hourglass size={12} className={p.quietIcon} />
            No update in 3+ weeks
            <span className={p.count}>{quietCount}</span>
          </button>
        )}
        {filtersOn && (
          <span className={p.resultNote}>
            Showing {visible.length} of {state.applications.length}
            <button className="btn btn-ghost btn-sm" onClick={clearAll}>Clear filters</button>
          </span>
        )}
      </div>

      {state.applications.length === 0 ? (
        <div className={p.empty}>
          <Briefcase size={22} />
          <strong>No applications yet</strong>
          <span>Add the roles you're applying to and move them along as you hear back.</span>
          <button className="btn btn-primary btn-sm" onClick={() => navigate("/career/new")}><Plus size={14} /> Add application</button>
        </div>
      ) : visible.length === 0 && (
        <div className={p.empty}>
          <span>No applications match these filters.</span>
          <button className="btn btn-ghost btn-sm" onClick={clearAll}>Clear filters</button>
        </div>
      )}

      {view === "list" && visible.length > 0 && <ListView apps={visible} onOpen={open} onStatusChange={setStatus} />}
      {view === "companies" && visible.length > 0 && <CompaniesView apps={visible} sort={sort} onOpen={open} />}

      {view === "board" && state.applications.length > 0 && (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setDrag(null)}
        >
          <div className="kanban-board">
            {boardColumns.map(s => (
              <DroppableColumn
                key={s.key}
                status={s}
                apps={visible.filter(a => statusOf(a) === s.key)}
                onAdd={() => navigate(`/career/new?status=${s.key}`)}
                onCardClick={open}
                onStatusChange={setStatus}
              />
            ))}
          </div>

          <DragOverlay dropAnimation={null}>
            {activeApp ? (
              <SortableCard app={activeApp} onClick={() => {}} onStatusChange={() => {}} isOverlay />
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: string }) {
  return (
    <div className={p.stat}>
      <div className={p.statValue} style={tone && value ? { color: tone } : undefined}>{value}</div>
      <div className={p.statLabel}>{label}</div>
    </div>
  );
}
