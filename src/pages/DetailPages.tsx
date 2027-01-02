import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ExternalLink, Plus, Save, Trash2, X } from "lucide-react";
import { uid, useApp } from "@context/AppContext";
import { useConfirm } from "@context/ConfirmationContext";
import { useToast } from "@context/ToastContext";
import { APP_STATUSES, APP_STATUS_LABEL, RESOURCE_CATEGORIES, RESOURCE_TYPES } from "@content/taxonomy";
import { LinkedNotes } from "@features/library/LinkedNotes";
import { formatShort, localDateKey } from "@lib/dates";
import { companyKey, relativeDay } from "@lib/pipeline";
import { normalizeUrl, trackerUrlFromNotes } from "@lib/tracker";
import type { Application, AppStatus, InterviewDate, NoteCategory, Resource, SDStatus, SystemDesignTopic } from "@app-types/index";

const SD_STATUS: Record<SDStatus, string> = { "not-started": "Not started", "in-progress": "In progress", done: "Done" };
const INTERVIEW_TYPES = ["Technical", "System Design", "Behavioral", "HR", "Final"];
const SD_HOME = "/learn/system-design?tab=topics";

const emptySd = (): Omit<SystemDesignTopic, "id"> => ({
  title: "",
  status: "not-started",
  tradeoffs: "",
  notes: "",
  diagramRef: "",
  category: "exercise",
  linkedNoteIds: []
});

const emptyApp = (status: AppStatus = "wishlist"): Omit<Application, "id" | "createdAt"> => ({
  company: "",
  role: "",
  location: "",
  comp: "",
  status,
  notes: "",
  referral: "",
  trackerUrl: "",
  dates: [],
  linkedNoteIds: []
});

const emptyResource = (): Omit<Resource, "id" | "createdAt"> => ({
  title: "",
  url: "",
  type: "article",
  category: "general",
  tags: [],
  notes: "",
  isPinned: false,
  linkedNoteIds: []
});

/**
 * Header, Back/Save/Delete toolbar and the page body. Ctrl/Cmd+S saves, and Back
 * asks before throwing away unsaved edits.
 */
function DetailShell({
  title,
  subtitle,
  backTo,
  children,
  onSave,
  onDelete,
  canSave = true,
  dirty = false,
  saveLabel = "Save",
  extraAction
}: {
  title: string;
  subtitle?: string;
  backTo: string;
  children: ReactNode;
  onSave: () => void;
  onDelete?: () => void;
  canSave?: boolean;
  dirty?: boolean;
  saveLabel?: string;
  extraAction?: ReactNode;
}) {
  const navigate = useNavigate();
  const { confirm } = useConfirm();
  const saveRef = useRef(onSave);
  saveRef.current = canSave ? onSave : () => {};

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const back = () =>
    dirty
      ? confirm({ title: "Discard changes?", message: "Your edits on this page aren't saved yet.", type: "warning", confirmText: "Discard", onConfirm: () => navigate(backTo) })
      : navigate(backTo);

  return (
    <div className="detail-page">
      <div className="detail-toolbar">
        <button className="btn btn-ghost" onClick={back}>
          <ArrowLeft size={14} /> Back
        </button>
        <div className="flex gap-8">
          {onDelete && (
            <button className="btn btn-ghost btn-danger-hover" onClick={onDelete}>
              <Trash2 size={14} /> Delete
            </button>
          )}
          {extraAction}
          <button className="btn btn-primary" disabled={!canSave} onClick={onSave} title="Ctrl+S">
            <Save size={14} /> {saveLabel}
          </button>
        </div>
      </div>
      <div className="detail-header">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

function NotFound({ label, backTo }: { label: string; backTo: string }) {
  const navigate = useNavigate();
  return (
    <div className="empty-state">
      <h3>{label} not found</h3>
      <p>It may have been deleted, or the link is old.</p>
      <button className="btn btn-primary" onClick={() => navigate(backTo)}>
        <ArrowLeft size={14} /> Back
      </button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="form-group"><span className="form-label">{label}</span>{children}</label>;
}

/** Linked notes for a saved record. Links are saved straight away, apart from the form's Save. */
function NotesSide({ saved, ids, title, category, onChange }: {
  saved: boolean;
  ids: string[] | undefined;
  title: string;
  category: NoteCategory;
  onChange: (ids: string[]) => void;
}) {
  if (!saved) return <div className="card detail-section text-muted">Save this first to attach notes.</div>;
  return <LinkedNotes linkedIds={ids} onChange={onChange} title={title} category={category} />;
}

/** Whether the form differs from what it started as. */
function useDirty<T>(form: T): boolean {
  const initial = useRef(JSON.stringify(form));
  return JSON.stringify(form) !== initial.current;
}

export function SystemDesignDetail() {
  const { id } = useParams();
  const isNew = id === "new";
  const { state, dispatch } = useApp();
  const { confirm } = useConfirm();
  const navigate = useNavigate();
  const existing = !isNew ? state.sdTopics.find(t => t.id === id) : null;
  const [form, setForm] = useState<SystemDesignTopic>(() => ({ ...emptySd(), ...(existing || {}), id: existing?.id || "" }));
  const dirty = useDirty({ ...form, linkedNoteIds: undefined });
  if (!isNew && !existing) return <NotFound label="System design topic" backTo={SD_HOME} />;
  const set = (k: keyof SystemDesignTopic, v: any) => setForm(f => ({ ...f, [k]: v }));
  const save = () => {
    if (!form.title.trim()) return;
    if (isNew) {
      const topic = { ...form, id: uid() };
      dispatch({ type: "ADD_SD_TOPIC", topic });
      navigate(`/learn/system-design/topics/${topic.id}`, { replace: true });
    } else {
      dispatch({ type: "UPDATE_SD_TOPIC", topic: form });
      navigate(SD_HOME);
    }
  };
  const linkNotes = (ids: string[]) => {
    setForm(f => ({ ...f, linkedNoteIds: ids }));
    if (existing) dispatch({ type: "UPDATE_SD_TOPIC", topic: { ...existing, linkedNoteIds: ids } });
  };
  return (
    <DetailShell title={isNew ? "New design topic" : form.title || "Design topic"} backTo={SD_HOME} onSave={save} canSave={!!form.title.trim()} dirty={dirty} saveLabel={isNew ? "Create" : "Save"} onDelete={!isNew ? () => confirm({ title: "Delete topic?", message: `"${form.title}" will be removed.`, type: "danger", confirmText: "Delete", onConfirm: () => { dispatch({ type: "DELETE_SD_TOPIC", id: form.id }); navigate(SD_HOME); } }) : undefined}>
      <div className="detail-grid">
        <div className="card detail-section">
          <Field label="Title"><input className="form-input" value={form.title} onChange={e => set("title", e.target.value)} autoFocus={isNew} /></Field>
          <div className="grid-2" style={{ gap: 12 }}>
            <Field label="Status"><select className="form-select" value={form.status} onChange={e => set("status", e.target.value)}>{Object.entries(SD_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Category"><select className="form-select" value={form.category} onChange={e => set("category", e.target.value)}><option value="exercise">Exercise</option><option value="core">Core concept</option></select></Field>
          </div>
          <Field label="Tradeoffs learned"><textarea className="form-textarea" value={form.tradeoffs} onChange={e => set("tradeoffs", e.target.value)} /></Field>
          <Field label="Architecture notes"><textarea className="form-textarea detail-notes" value={form.notes} onChange={e => set("notes", e.target.value)} /></Field>
          <Field label="Diagram link"><input className="form-input" value={form.diagramRef} onChange={e => set("diagramRef", e.target.value)} /></Field>
        </div>
        <div className="detail-side">
          <NotesSide saved={!!existing} ids={form.linkedNoteIds} title={form.title} category="systemdesign" onChange={linkNotes} />
        </div>
      </div>
    </DetailShell>
  );
}

/** "Tue, 6 Jan" for a YYYY-MM-DD day. */
const dayLabel = (key: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(key) ? new Date(`${key}T00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) : key;

export function ApplicationDetail() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const isNew = id === "new";
  const { state, dispatch } = useApp();
  const { confirm } = useConfirm();
  const { toast } = useToast();
  const navigate = useNavigate();
  const existing = !isNew ? state.applications.find(a => a.id === id) : null;
  const statusParam = params.get("status") as AppStatus | null;
  const initialStatus = statusParam && statusParam in APP_STATUS_LABEL ? statusParam : "wishlist";
  const [form, setForm] = useState<Application>(() => ({
    ...emptyApp(initialStatus),
    company: params.get("company") ?? "",
    location: params.get("location") ?? "",
    ...(existing || {}),
    id: existing?.id || "",
    createdAt: existing?.createdAt || "",
  }));
  const [dateForm, setDateForm] = useState({ date: "", type: "Technical", notes: "" });
  const dirty = useDirty({ ...form, linkedNoteIds: undefined }) || !!dateForm.date;
  if (!isNew && !existing) return <NotFound label="Application" backTo="/career" />;

  const set = (k: keyof Application, v: any) => setForm(f => ({ ...f, [k]: v }));
  const pendingDate = (): InterviewDate[] => (dateForm.date ? [{ ...dateForm, id: uid() }] : []);
  const addDate = () => {
    if (!dateForm.date) return;
    set("dates", [...form.dates, ...pendingDate()]);
    setDateForm({ date: "", type: "Technical", notes: "" });
  };
  const trackerTyped = (form.trackerUrl || "").trim();
  const trackerLink = normalizeUrl(trackerTyped);
  const notesLink = trackerTyped ? "" : trackerUrlFromNotes(form.notes);
  const key = companyKey(form.company);
  const sameCompany = key ? state.applications.filter(a => a.id !== form.id && companyKey(a.company) === key) : [];
  const roleKey = form.role.trim().toLowerCase().replace(/\s+/g, " ");
  const sameRole = isNew && roleKey ? sameCompany.find(a => a.role.trim().toLowerCase().replace(/\s+/g, " ") === roleKey) : undefined;
  const today = localDateKey();
  const dates = [...form.dates].sort((a, b) => a.date.localeCompare(b.date));

  const save = (another = false) => {
    if (!form.company.trim()) return;
    const now = new Date().toISOString();
    // Keep what was typed if it isn't a valid link, so nothing is lost. A date
    // that was filled in but not added yet is saved too.
    const cleaned = { ...form, trackerUrl: trackerLink || trackerTyped, dates: [...form.dates, ...pendingDate()] };
    if (isNew) {
      const app = { ...cleaned, id: uid(), createdAt: now };
      dispatch({ type: "ADD_APPLICATION", app });
      if (another) {
        // Logging several roles at one company: start the next one with the same company, status and location.
        toast(`Added ${app.company}${app.role ? `, ${app.role}` : ""}`, "success");
        const next = new URLSearchParams({ company: app.company, status: app.status, location: app.location });
        navigate(`/career/new?${next}`, { replace: true });
      } else navigate(`/career/${app.id}`, { replace: true });
    } else {
      dispatch({ type: "UPDATE_APPLICATION", app: { ...cleaned, createdAt: form.createdAt || now } });
      navigate("/career");
    }
  };
  const linkNotes = (ids: string[]) => {
    setForm(f => ({ ...f, linkedNoteIds: ids }));
    if (existing) dispatch({ type: "UPDATE_APPLICATION", app: { ...existing, linkedNoteIds: ids } });
  };

  const subtitle = isNew
    ? undefined
    : [
        form.role,
        form.createdAt && `added ${relativeDay(form.createdAt)}`,
        existing?.statusChangedAt && `status changed ${relativeDay(existing.statusChangedAt)}`,
      ].filter(Boolean).join(" · ");

  return (
    <DetailShell title={isNew ? "New application" : form.company || "Application"} subtitle={subtitle} backTo="/career" onSave={() => save()} canSave={!!form.company.trim()} dirty={dirty} saveLabel={isNew ? "Create" : "Save"} extraAction={isNew && <button className="btn btn-secondary" disabled={!form.company.trim()} onClick={() => save(true)} title="Create this one and start another at the same company"><Plus size={14} /> Add another</button>} onDelete={!isNew ? () => confirm({ title: "Delete application?", message: `${form.company}${form.role ? `, ${form.role}` : ""} will be removed from your pipeline.`, type: "danger", confirmText: "Delete", onConfirm: () => { dispatch({ type: "DELETE_APPLICATION", id: form.id }); navigate("/career"); } }) : undefined}>
      <div className="detail-grid">
        <div className="card detail-section">
          <div className="grid-2" style={{ gap: 12 }}>
            <Field label="Company"><input className="form-input" value={form.company} onChange={e => set("company", e.target.value)} autoFocus={isNew && !params.has("company")} /></Field>
            <Field label="Role"><input className="form-input" value={form.role} onChange={e => set("role", e.target.value)} autoFocus={isNew && params.has("company")} /></Field>
          </div>
          {sameRole && (
            <p className="detail-dup" role="status">
              You already have this role here, added {relativeDay(sameRole.createdAt)} ({APP_STATUS_LABEL[sameRole.status]}).{" "}
              <Link to={`/career/${sameRole.id}`}>Open it</Link>, or save this one if it's a separate application.
            </p>
          )}
          {sameCompany.length > 0 && (
            <div className="detail-related">
              <span className="text-muted">Also at {form.company.trim()}:</span>
              {sameCompany.slice(0, 5).map(a => (
                <Link key={a.id} to={`/career/${a.id}`}>
                  {a.role || "Untitled role"} <span className="text-muted">({APP_STATUS_LABEL[a.status]}, {relativeDay(a.createdAt)})</span>
                </Link>
              ))}
              {sameCompany.length > 5 && <span className="text-muted">and {sameCompany.length - 5} more</span>}
            </div>
          )}
          <div className="grid-2" style={{ gap: 12 }}>
            <Field label="Location"><input className="form-input" value={form.location} onChange={e => set("location", e.target.value)} /></Field>
            <Field label="Comp target"><input className="form-input" value={form.comp} onChange={e => set("comp", e.target.value)} /></Field>
            <Field label="Status"><select className="form-select" value={form.status} onChange={e => set("status", e.target.value)}>{APP_STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select></Field>
            <Field label="Referral"><input className="form-input" value={form.referral} onChange={e => set("referral", e.target.value)} /></Field>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="tracker-link">Tracker link</label>
            <div className="flex gap-8">
              <input
                id="tracker-link"
                className="form-input"
                type="url"
                inputMode="url"
                value={form.trackerUrl || ""}
                onChange={e => set("trackerUrl", e.target.value)}
                placeholder="Status page link (Workday, portal, mail thread)"
              />
              {trackerLink && (
                <a className="btn btn-secondary" href={trackerLink} target="_blank" rel="noopener noreferrer" title={trackerLink}>
                  <ExternalLink size={14} /> Open
                </a>
              )}
            </div>
            {trackerTyped && !trackerLink && (
              <div className="text-muted" style={{ fontSize: "0.75rem", marginTop: 6 }}>This doesn't look like a web link yet.</div>
            )}
            {notesLink && (
              <div className="flex items-center gap-8" style={{ fontSize: "0.75rem", marginTop: 6, flexWrap: "wrap" }}>
                <span className="text-muted">Found a status page link in Notes.</span>
                <a className="btn btn-ghost btn-sm" href={notesLink} target="_blank" rel="noopener noreferrer" title={notesLink}>
                  <ExternalLink size={12} /> Open
                </a>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => set("trackerUrl", notesLink)}>Use as tracker link</button>
              </div>
            )}
          </div>
          <Field label="Notes"><textarea className="form-textarea detail-notes" value={form.notes} onChange={e => set("notes", e.target.value)} /></Field>
        </div>
        <div className="detail-side">
          <div className="card detail-section">
            <div className="section-title">Interviews</div>
            {dates.length === 0 && <p className="text-muted" style={{ fontSize: "0.82rem", marginBottom: 10 }}>No interviews yet.</p>}
            {dates.map(d => (
              <div key={d.id} className={`linked-note-row${d.date < today ? " is-past" : ""}`}>
                <span className="interview-day">{dayLabel(d.date)}</span>
                <span className="badge badge-muted">{d.type}</span>
                <span className="text-muted interview-note" title={d.notes}>{d.notes}</span>
                <button type="button" className="btn btn-ghost btn-icon" aria-label={`Remove ${d.type} interview on ${formatShort(d.date)}`} onClick={() => set("dates", form.dates.filter(x => x.id !== d.id))}><X size={13} /></button>
              </div>
            ))}
            <div className="grid-2" style={{ gap: 8, marginTop: 8 }}>
              <input type="date" className="form-input" aria-label="Interview date" value={dateForm.date} onChange={e => setDateForm(f => ({ ...f, date: e.target.value }))} />
              <select className="form-select" aria-label="Interview type" value={dateForm.type} onChange={e => setDateForm(f => ({ ...f, type: e.target.value }))}>{INTERVIEW_TYPES.map(t => <option key={t}>{t}</option>)}</select>
            </div>
            <div className="flex gap-8 mt-8">
              <input className="form-input" aria-label="Interview notes" value={dateForm.notes} onChange={e => setDateForm(f => ({ ...f, notes: e.target.value }))} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addDate(); } }} placeholder="Who, link, prep" />
              <button type="button" className="btn btn-secondary" onClick={addDate} disabled={!dateForm.date}><Plus size={14} /> Add</button>
            </div>
          </div>
          <NotesSide saved={!!existing} ids={form.linkedNoteIds} title={form.company} category="company" onChange={linkNotes} />
        </div>
      </div>
    </DetailShell>
  );
}

const RESOURCE_NOTE_CATEGORY: Partial<Record<Resource["category"], NoteCategory>> = { "system-design": "systemdesign", behavioral: "interview", dsa: "dsa" };

export function ResourceDetail() {
  const { id } = useParams();
  const isNew = id === "new";
  const { state, dispatch } = useApp();
  const { confirm } = useConfirm();
  const navigate = useNavigate();
  const existing = !isNew ? (state.resources || []).find(r => r.id === id) : null;
  const [form, setForm] = useState<Resource>(() => ({ ...emptyResource(), ...(existing || {}), id: existing?.id || "", createdAt: existing?.createdAt || "" }));
  const [tagInput, setTagInput] = useState("");
  const dirty = useDirty({ ...form, linkedNoteIds: undefined });
  if (!isNew && !existing) return <NotFound label="Resource" backTo="/resources" />;
  const set = (k: keyof Resource, v: any) => setForm(f => ({ ...f, [k]: v }));
  const addTag = () => {
    const t = tagInput.trim();
    if (t && !form.tags.includes(t)) set("tags", [...form.tags, t]);
    setTagInput("");
  };
  const link = normalizeUrl(form.url);
  const save = () => {
    if (!form.title.trim() || !form.url.trim()) return;
    const now = new Date().toISOString();
    if (isNew) dispatch({ type: "ADD_RESOURCE", resource: { ...form, id: uid(), createdAt: now } });
    else dispatch({ type: "UPDATE_RESOURCE", resource: { ...form, createdAt: form.createdAt || now } });
    navigate("/resources");
  };
  const linkNotes = (ids: string[]) => {
    setForm(f => ({ ...f, linkedNoteIds: ids }));
    if (existing) dispatch({ type: "UPDATE_RESOURCE", resource: { ...existing, linkedNoteIds: ids } });
  };
  return (
    <DetailShell title={isNew ? "New resource" : form.title || "Resource"} backTo="/resources" onSave={save} canSave={!!form.title.trim() && !!form.url.trim()} dirty={dirty} saveLabel={isNew ? "Create" : "Save"} onDelete={!isNew ? () => confirm({ title: "Delete resource?", message: `"${form.title}" will be removed from your library.`, type: "danger", confirmText: "Delete", onConfirm: () => { dispatch({ type: "DELETE_RESOURCE", id: form.id }); navigate("/resources"); } }) : undefined}>
      <div className="detail-grid">
        <div className="card detail-section">
          <Field label="Title"><input className="form-input" value={form.title} onChange={e => set("title", e.target.value)} autoFocus={isNew} /></Field>
          <div className="form-group">
            <label className="form-label" htmlFor="resource-url">URL</label>
            <div className="flex gap-8">
              <input id="resource-url" className="form-input" type="url" inputMode="url" value={form.url} onChange={e => set("url", e.target.value)} />
              {link && <a className="btn btn-secondary btn-icon" href={link} target="_blank" rel="noopener noreferrer" aria-label="Open link"><ExternalLink size={16} /></a>}
            </div>
          </div>
          <div className="grid-2" style={{ gap: 12 }}>
            <Field label="Type"><select className="form-select" value={form.type} onChange={e => set("type", e.target.value)}>{RESOURCE_TYPES.map(t => <option key={t}>{t}</option>)}</select></Field>
            <Field label="Category"><select className="form-select" value={form.category} onChange={e => set("category", e.target.value)}>{RESOURCE_CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select></Field>
          </div>
          <label className="detail-check"><input type="checkbox" checked={form.isPinned} onChange={e => set("isPinned", e.target.checked)} /> Pin to the top of the library</label>
          <Field label="Notes"><textarea className="form-textarea detail-notes" value={form.notes} onChange={e => set("notes", e.target.value)} /></Field>
          <div className="form-group">
            <label className="form-label" htmlFor="resource-tag">Tags</label>
            {form.tags.length > 0 && (
              <div className="flex gap-8 mb-8" style={{ flexWrap: "wrap" }}>
                {form.tags.map(t => (
                  <span key={t} className="tag">
                    {t}
                    <button type="button" className="tag-remove" aria-label={`Remove tag ${t}`} onClick={() => set("tags", form.tags.filter(x => x !== t))}><X size={10} /></button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex gap-8">
              <input id="resource-tag" className="form-input" value={tagInput} onChange={e => setTagInput(e.target.value)} onKeyDown={e => e.key === "Enter" && (e.preventDefault(), addTag())} />
              <button type="button" className="btn btn-secondary" onClick={addTag}>Add</button>
            </div>
          </div>
        </div>
        <div className="detail-side">
          <NotesSide saved={!!existing} ids={form.linkedNoteIds} title={form.title} category={RESOURCE_NOTE_CATEGORY[form.category] ?? "weekly"} onChange={linkNotes} />
        </div>
      </div>
    </DetailShell>
  );
}
