import { useState, useMemo, useEffect, useRef } from "react";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
import { Plus, Search, X, GripVertical, ExternalLink, MapPin, Clock, UserRound, CalendarDays, LayoutGrid, List, Building2, ArrowUpDown } from "lucide-react";
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragOverEvent,
  DragEndEvent,
  defaultDropAnimationSideEffects,
  MeasuringStrategy,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { useDroppable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { uid, useApp } from "@context/AppContext";
import type { Application, AppStatus, InterviewDate } from "@app-types/index";
import { useNavigate } from "react-router-dom";
import { trackerUrlFor } from "@lib/tracker";
import { useLocalStorage } from "@lib/hooks/useLocalStorage";
import {
  CLOSED_STATUSES, filterApps, groupByCompany, nextInterview, pipelineStats, relativeDay, shortDate, sortApps,
  type AddedWithin, type SortKey,
} from "@lib/pipeline";
import { cx } from "@ui/index";
import p from "./Pipeline.module.css";

const STATUSES: { key: AppStatus; label: string; color: string }[] = [
  { key: "wishlist", label: "Wishlist", color: "var(--text-muted)" },
  { key: "applied", label: "Applied", color: "var(--info)" },
  { key: "referred", label: "Referred", color: "var(--accent-light)" },
  { key: "interview-scheduled", label: "Interview", color: "var(--warning)" },
  { key: "technical-round", label: "Technical Round", color: "var(--warning)" },
  { key: "system-design-round", label: "SD Round", color: "var(--warning)" },
  { key: "offer", label: "Offer 🎉", color: "var(--success)" },
  { key: "rejected", label: "Rejected", color: "var(--danger)" },
  { key: "withdrawn", label: "Withdrawn", color: "var(--text-muted)" },
];

const emptyApp = (): Omit<Application, "id" | "createdAt"> => ({
  company: "", role: "", location: "", comp: "", status: "wishlist", notes: "", referral: "", trackerUrl: "", dates: []
});

function AppModal({ app, onClose, onSave }: {
  app: Partial<Application> & { id?: string };
  onClose: () => void;
  onSave: (a: any) => void
}) {
  const [form, setForm] = useState<any>({ ...emptyApp(), ...app });
  const [dateForm, setDateForm] = useState({ date: "", type: "Technical", notes: "" });
  const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));

  const addDate = () => {
    if (!dateForm.date) return;
    set("dates", [...(form.dates || []), { ...dateForm, id: uid() }]);
    setDateForm({ date: "", type: "Technical", notes: "" });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="modal-overlay"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="modal modal-lg"
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 className="modal-title">{form.id ? "Edit Application" : "Add Application"}</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="grid-2" style={{ gap: 12 }}>
          <div className="form-group"><label className="form-label">Company</label>
            <input className="form-input" value={form.company} onChange={e => set("company", e.target.value)}
                   placeholder="Stripe, Google…" />
          </div>
          <div className="form-group"><label className="form-label">Role</label>
            <input className="form-input" value={form.role} onChange={e => set("role", e.target.value)}
                   placeholder="Senior Backend Engineer…" />
          </div>
          <div className="form-group"><label className="form-label">Location</label>
            <input className="form-input" value={form.location} onChange={e => set("location", e.target.value)}
                   placeholder="Bangalore / Remote…" />
          </div>
          <div className="form-group"><label className="form-label">Comp Target</label>
            <input className="form-input" value={form.comp} onChange={e => set("comp", e.target.value)}
                   placeholder="₹40–50 LPA" />
          </div>
          <div className="form-group"><label className="form-label">Status</label>
            <select className="form-select" value={form.status} onChange={e => set("status", e.target.value)}>
              {STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </div>
          <div className="form-group"><label className="form-label">Referral Info</label>
            <input className="form-input" value={form.referral} onChange={e => set("referral", e.target.value)}
                   placeholder="Name, relationship…" />
          </div>
        </div>
        <div className="form-group"><label className="form-label">Notes</label>
          <textarea className="form-textarea" value={form.notes} onChange={e => set("notes", e.target.value)}
                    placeholder="Key info, culture notes, team…" />
        </div>
        {/* Interview dates */}
        <div className="divider" />
        <div className="section-title" style={{ fontSize: "0.85rem" }}>Interview Dates</div>
        {(form.dates || []).map((d: InterviewDate) => (
          <div key={d.id} className="flex items-center gap-8 mb-8"
               style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
            <span className="badge badge-warning">{d.type}</span>
            <span>{d.date}</span>
            {d.notes && <span style={{ color: "var(--text-muted)" }}>— {d.notes}</span>}
            <button className="btn btn-ghost btn-icon" style={{ marginLeft: "auto" }}
                    onClick={() => set("dates", form.dates.filter((x: InterviewDate) => x.id !== d.id))}>
              <X size={12} />
            </button>
          </div>
        ))}
        <div className="flex gap-8">
          <input type="date" className="form-input" style={{ flex: 1 }} value={dateForm.date}
                 onChange={e => setDateForm(f => ({ ...f, date: e.target.value }))} />
          <select className="form-select" style={{ flex: 1 }} value={dateForm.type}
                  onChange={e => setDateForm(f => ({ ...f, type: e.target.value }))}>
            {["Technical", "System Design", "Behavioral", "HR", "Final"].map(t => <option key={t}>{t}</option>)}
          </select>
          <button className="btn btn-secondary" onClick={addDate}><Plus size={14} /></button>
        </div>
        <div className="flex gap-8 mt-16" style={{ justifyContent: "flex-end" }}>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={() => {
            if (form.company.trim()) {
              onSave(form);
              onClose();
            }
          }}>Save
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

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
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: app.id });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    touchAction: 'none'
  };
  const added = relativeDay(app.createdAt);

  return (
    <div ref={setNodeRef} style={style} {...attributes}>
      <motion.div
        className={`kanban-card ${p.card} ${isOverlay ? 'is-overlay' : ''}`}
        onClick={onClick}
        role="button"
        tabIndex={0}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        }}
        aria-label={`View details for ${app.company}`}
        whileHover={!isOverlay ? { y: -2, boxShadow: "0 8px 16px rgba(0,0,0,0.1)" } : {}}
      >
        <div className={p.cardTop}>
          <CompanyAvatar name={app.company} />
          <div className={p.cardTitle}>
            <div className={p.company} title={app.company}>{app.company || "Untitled"}</div>
            <div className={p.role} title={app.role}>{app.role}</div>
          </div>
          <div {...listeners} className="drag-handle" style={{ cursor: 'grab', color: 'var(--text-muted)' }}>
            <GripVertical size={14} />
          </div>
        </div>
        {(app.location || added) && (
          <div className={p.meta}>
            {app.location && <span title={app.location}><MapPin size={11} /> {app.location}</span>}
            {added && <span title={`Added ${new Date(app.createdAt).toLocaleString()}`}><Clock size={11} /> {added}</span>}
          </div>
        )}
        {(app.comp || app.referral || nextInterview(app) !== null) && (
          <div className={p.chips}>
            <InterviewChip app={app} />
            {app.comp && <span className={cx(p.chip, p.chipComp)} title="Comp">{app.comp}</span>}
            {app.referral && <span className={cx(p.chip, p.chipRef)} title={`Referral: ${app.referral}`}><UserRound size={11} /> {app.referral}</span>}
          </div>
        )}
        <div className={p.cardActions}>
          <StatusSelect app={app} onChange={onStatusChange} />
          <TrackerButton app={app} />
        </div>
      </motion.div>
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
                <td className={cx(p.hideSm, p.cellMuted)} title={a.createdAt ? new Date(a.createdAt).toLocaleString() : ""}>{relativeDay(a.createdAt)}</td>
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
  const [modal, setModal] = useState<(Partial<Application> & { id?: string }) | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statuses, setStatuses] = useState<AppStatus[]>([]);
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

  const save = (a: any) => {
    const now = new Date().toISOString();
    if (a.id) dispatch({ type: "UPDATE_APPLICATION", app: { ...a, createdAt: a.createdAt || now } });
    else dispatch({ type: "ADD_APPLICATION", app: { ...a, id: uid(), createdAt: now } });
  };

  const stats = useMemo(() => pipelineStats(state.applications), [state.applications]);
  const counts = useMemo(() => {
    const c: Partial<Record<AppStatus, number>> = {};
    for (const a of state.applications) c[a.status] = (c[a.status] ?? 0) + 1;
    return c;
  }, [state.applications]);

  const visible = useMemo(
    () => sortApps(filterApps(state.applications, { query, statuses, addedWithin, hideClosed }), sort),
    [state.applications, query, statuses, addedWithin, hideClosed, sort],
  );

  const boardColumns = STATUSES.filter(s => {
    if (statuses.length) return statuses.includes(s.key);
    if (hideClosed) return !CLOSED_STATUSES.includes(s.key);
    return true;
  });

  const filtersOn = !!query || statuses.length > 0 || addedWithin !== "any" || hideClosed;
  const clearAll = () => { setQuery(""); setStatuses([]); setAddedWithin("any"); setHideClosed(false); };
  const toggleStatus = (k: AppStatus) => setStatuses(list => list.includes(k) ? list.filter(x => x !== k) : [...list, k]);
  const open = (a: Application) => navigate(`/career/${a.id}`);
  const setStatus = (id: string, status: AppStatus) => dispatch({ type: "UPDATE_APPLICATION_STATUS", id, status });

  const handleDragStart = (event: DragStartEvent) => setActiveId(event.active.id as string);

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;
    const activeApp = state.applications.find(a => a.id === active.id);
    if (!activeApp) return;
    const overStatus = STATUSES.find(s => s.key === over.id);
    if (overStatus) {
      if (activeApp.status !== overStatus.key) setStatus(activeApp.id, overStatus.key);
    } else {
      const overApp = state.applications.find(a => a.id === over.id);
      if (overApp && activeApp.status !== overApp.status) setStatus(activeApp.id, overApp.status);
    }
  };

  const handleDragEnd = (_event: DragEndEvent) => setActiveId(null);

  const activeApp = activeId ? state.applications.find(a => a.id === activeId) : null;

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
        </div>
        <button className="btn btn-primary" onClick={() => navigate("/career/new")}>
          <Plus size={14} /> Add Application
        </button>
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
        {filtersOn && (
          <span className={p.resultNote}>
            Showing {visible.length} of {state.applications.length}
            <button className="btn btn-ghost btn-sm" onClick={clearAll}>Clear filters</button>
          </span>
        )}
      </div>

      {visible.length === 0 && state.applications.length > 0 && (
        <div className={p.empty}>No applications match these filters.</div>
      )}

      {view === "list" && visible.length > 0 && <ListView apps={visible} onOpen={open} onStatusChange={setStatus} />}
      {view === "companies" && visible.length > 0 && <CompaniesView apps={visible} sort={sort} onOpen={open} />}

      {view === "board" && (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
        >
          <div className="kanban-board">
            {boardColumns.map(s => (
              <DroppableColumn
                key={s.key}
                status={s}
                apps={visible.filter(a => a.status === s.key)}
                onAdd={() => navigate(`/career/new?status=${s.key}`)}
                onCardClick={open}
                onStatusChange={setStatus}
              />
            ))}
          </div>

          <DragOverlay dropAnimation={{
            sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: '0.4' } } }),
          }}>
            {activeApp ? (
              <SortableCard app={activeApp} onClick={() => {}} onStatusChange={() => {}} isOverlay />
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      <AnimatePresence>
        {modal && <AppModal app={modal} onClose={() => setModal(null)} onSave={save} />}
      </AnimatePresence>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className={p.stat}>
      <div className={p.statValue} style={tone && value ? { color: tone } : undefined}>{value}</div>
      <div className={p.statLabel}>{label}</div>
    </div>
  );
}
