import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useParams } from "react-router-dom";
import { Plus, Search, Tag, Trash2, X, Wand2 } from "lucide-react";
import { uid, useApp } from "@context/AppContext";
import { useConfirm } from "@context/ConfirmationContext";
import { useToast } from "@context/ToastContext";
import type { Note, NoteCategory } from "@app-types/index";
import { aiSummarize, aiTags } from "@lib/legacyAi";
import { ImageUploadError, uploadNoteImage } from "@lib/imageUpload";
import { htmlToText, searchNotes, searchTerms } from "@lib/noteSearch";

const CATEGORIES: { key: NoteCategory; label: string; color: string }[] = [
  { key: "weekly", label: "Weekly", color: "var(--accent)" },
  { key: "dsa", label: "DSA", color: "var(--success)" },
  { key: "systemdesign", label: "System Design", color: "var(--info)" },
  { key: "interview", label: "Interview", color: "var(--warning)" },
  { key: "company", label: "Company", color: "var(--danger)" },
];

const catColor = (k: NoteCategory) => CATEGORIES.find(c => c.key === k)?.color ?? "var(--accent)";

/** ~110 characters of text around the first match, with every search term highlighted. */
function Snippet({ text, terms }: { text: string; terms: string[] }) {
  const lower = text.toLowerCase();
  const hits = terms.map(t => lower.indexOf(t)).filter(i => i >= 0);
  if (hits.length === 0) return null;

  const first = Math.min(...hits);
  const start = Math.max(0, first - 40);
  const end = Math.min(text.length, first + 70);
  const escaped = terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = text.slice(start, end).split(new RegExp(`(${escaped.join("|")})`, "gi"));
  const nodes: ReactNode[] = parts.map((part, i) =>
    terms.includes(part.toLowerCase()) ? <mark key={i}>{part}</mark> : part,
  );

  return (
    <div className="note-search-snippet">
      {start > 0 && "…"}
      {nodes}
      {end < text.length && "…"}
    </div>
  );
}

const emptyNote = (): Omit<Note, "id" | "createdAt" | "updatedAt"> => ({
  title: "", content: "", category: "dsa", tags: []
});

import Editor from "@components/Editor";

export default function Notes() {
  const { state, dispatch } = useApp();
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const [category, setCategory] = useState<NoteCategory | "all">("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(emptyNote());
  const [tagInput, setTagInput] = useState("");
  const saveTimer = useRef<any>(null);

  // Plain text of every note, rebuilt only when notes change (search ignores HTML tags).
  const plainText = useMemo(() => new Map(state.notes.map(n => [n.id, htmlToText(n.content)])), [state.notes]);
  const terms = searchTerms(search);
  const filtered = searchNotes(
    state.notes.filter(n => category === "all" || n.category === category),
    terms,
    plainText,
  );

  const handleUploadImage = async (file: File): Promise<string | null> => {
    try {
      return await uploadNoteImage(file);
    } catch (error) {
      toast(error instanceof ImageUploadError ? error.message : "Image upload failed.", "error");
      return null;
    }
  };

  const selectedNote = selected ? state.notes.find(n => n.id === selected) : null;

  const startCreate = () => {
    setForm(emptyNote());
    setCreating(true);
    setSelected(null);
  };

  const save = () => {
    if (!form.title.trim()) return;
    const now = new Date().toISOString();
    if (creating) {
      const note: Note = { ...form, id: uid(), createdAt: now, updatedAt: now };
      dispatch({ type: "ADD_NOTE", note });
      setSelected(note.id);
      setCreating(false);
    } else if (selected) {
      const orig = state.notes.find(n => n.id === selected);
      if (!orig) return;
      // Opening a note must not count as editing it.
      const unchanged =
        orig.title === form.title &&
        orig.content === form.content &&
        orig.category === form.category &&
        orig.tags.join("|") === form.tags.join("|");
      if (unchanged) return;
      dispatch({ type: "UPDATE_NOTE", note: { ...orig, ...form, updatedAt: now } });
    }
  };

  // Autosave on content change
  useEffect(() => {
    if (!selected && !creating) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(save, 600);
    return () => clearTimeout(saveTimer.current);
  }, [form]);

  const openNote = (note: Note) => {
    setSelected(note.id);
    setCreating(false);
    setForm({ title: note.title, content: note.content, category: note.category, tags: note.tags });
  };

  // Deep link: /notes/:id opens that note.
  const { id: routeNoteId } = useParams<{ id: string }>();
  useEffect(() => {
    if (!routeNoteId || routeNoteId === selected) return;
    const note = state.notes.find(n => n.id === routeNoteId);
    if (note) openNote(note);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeNoteId, state.notes.length]);

  const addTag = () => {
    const t = tagInput.trim();
    if (t && !form.tags.includes(t)) setForm(f => ({ ...f, tags: [...f.tags, t] }));
    setTagInput("");
  };

  const removeTag = (t: string) => setForm(f => ({ ...f, tags: f.tags.filter(x => x !== t) }));

  const [isGeneratingTags, setIsGeneratingTags] = useState(false);
  const handleGenerateTags = async () => {
    if (!form.content || form.content.length < 20) return alert("Note is too short for tagging.");
    setIsGeneratingTags(true);
    try {
      const prompt = `Extract 2-4 highly relevant, single-word or short-phrase keywords from this note content to use as tags. 
Content: ${form.content.replace(/<[^>]+>/g, '')}
Return a JSON array of strings.`;
      void prompt;
      const tags = await aiTags(form.content.replace(/<[^>]+>/g, " "));
      {
        setForm(f => {
          const newTags = tags.filter(t => !f.tags.includes(t.toLowerCase())).map(t => t.toLowerCase());
          return { ...f, tags: [...f.tags, ...newTags] };
        });
      }
    } catch (e) {
      console.error(e);
      alert("Failed to generate tags.");
    } finally {
      setIsGeneratingTags(false);
    }
  };

  const [isSummarizing, setIsSummarizing] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  
  const handleSummarize = async () => {
    if (!form.content || form.content.length < 50) return alert("Note is too short to summarize.");
    setIsSummarizing(true);
    try {
      const prompt = `Summarize the following note into 3-4 concise bullet points. Return ONLY the bullet points, starting each with a dash (-).
Note Content: ${form.content.replace(/<[^>]+>/g, '')}`;
      void prompt;
      const summary = await aiSummarize(form.content.replace(/<[^>]+>/g, " "), form.title);
      setAiSummary(summary);
    } catch (e) {
      console.error(e);
      alert("Failed to summarize note.");
    } finally {
      setIsSummarizing(false);
    }
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "220px 1fr", gap: 20, minHeight: "70vh" }}>
      {/* Sidebar */}
      <div>
        <button className="btn btn-primary w-full mb-16" onClick={startCreate}><Plus size={14} /> New Note</button>
        <div className="search-bar mb-16">
          <Search size={14} />
          <input
            placeholder="Search title, tags, text…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.key === "Escape" && setSearch("")}
            aria-label="Search notes"
          />
          {search && (
            <button className="btn btn-ghost btn-icon" onClick={() => setSearch("")} aria-label="Clear search">
              <X size={12} />
            </button>
          )}
        </div>
        {terms.length > 0 && (
          <div className="text-muted" style={{ fontSize: "0.72rem", margin: "-8px 4px 12px" }}>
            {filtered.length} {filtered.length === 1 ? "match" : "matches"}
          </div>
        )}
        <div className="mb-16">
          <div className="nav-section-label">Categories</div>
          {[{ key: "all" as const, label: "All Notes" }, ...CATEGORIES].map(c => (
            <button
              key={c.key}
              className={`nav-item ${category === c.key ? "active" : ""}`}
              onClick={() => setCategory(c.key)}
              style={{ width: "100%" }}
            >
              <span style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: c.key === "all" ? "var(--text-muted)" : catColor(c.key as NoteCategory),
                flexShrink: 0
              }} />
              {c.label}
              <span style={{ marginLeft: "auto", fontSize: "0.72rem", color: "var(--text-muted)" }}>
                {c.key === "all" ? state.notes.length : state.notes.filter(n => n.category === c.key).length}
              </span>
            </button>
          ))}
        </div>
        <div>
          {filtered.length === 0 &&
            <div className="text-muted" style={{ padding: "8px 4px", fontSize: "0.8rem" }}>No notes</div>}
          {filtered.map(n => (
            <div
              key={n.id}
              className={`card ${selected === n.id ? "active" : ""}`}
              style={{
                padding: "10px 12px",
                cursor: "pointer",
                marginBottom: 8,
                borderColor: selected === n.id ? "var(--accent)" : undefined
              }}
              onClick={() => openNote(n)}
              role="button"
              tabIndex={0}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openNote(n);
                }
              }}
              aria-label={`Open note: ${n.title}`}
            >
              <div style={{ fontWeight: 600, fontSize: "0.82rem", marginBottom: 2 }}
                   className="truncate">{n.title}</div>
              {terms.length > 0 ? (
                <Snippet text={plainText.get(n.id) ?? ""} terms={terms} />
              ) : n.content && (
                <div style={{
                  fontSize: "0.72rem",
                  color: "var(--text-secondary)",
                  marginBottom: 3,
                  overflow: "hidden",
                  display: "-webkit-box",
                  WebkitLineClamp: 1,
                  WebkitBoxOrient: "vertical"
                }}>
                  {(plainText.get(n.id) ?? "").slice(0, 80)}
                </div>
              )}
              <div style={{ fontSize: "0.68rem", color: "var(--text-muted)" }}>{n.updatedAt.slice(0, 10)}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Editor */}
      <div className="card" style={{ display: "flex", flexDirection: "column", padding: "16px", minWidth: 0 }}>
        {(creating || selectedNote) ? (
          <>
            <div className="flex justify-between items-center mb-16">
              <select className="form-select" style={{ width: 160 }} value={form.category}
                      onChange={e => setForm(f => ({ ...f, category: e.target.value as NoteCategory }))}>
                {CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
              {selected && (
                <div className="flex gap-8">
                  {state.aiEnabled && (
                    <button className="btn btn-ghost btn-sm" onClick={handleSummarize} disabled={isSummarizing}>
                      {isSummarizing ? "Summarizing..." : <><Wand2 size={13} style={{ color: "var(--accent)" }} /> Summarize</>}
                    </button>
                  )}
                  <button 
                    className="btn btn-danger btn-sm" 
                    onClick={() => confirm({
                      title: "Delete Note",
                      message: `Are you sure you want to delete this note? This action cannot be undone.`,
                      type: "danger",
                      confirmText: "Delete",
                      onConfirm: () => {
                        dispatch({ type: "DELETE_NOTE", id: selected });
                        setSelected(null);
                        setAiSummary(null);
                      }
                    })}
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              )}
            </div>
            <input
              className="form-input mb-8"
              style={{
                fontSize: "1.25rem",
                fontWeight: 800,
                background: "transparent",
                border: "none",
                borderRadius: 0,
                padding: "0"
              }}
              placeholder="Note title…"
              value={form.title}
              onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
            />
            
            <Editor 
              content={form.content} 
              onChange={(html) => setForm(f => ({ ...f, content: html }))}
              placeholder="Write your note here… Paste or drop images, add tables and code blocks."
              onUploadImage={handleUploadImage}
            />

            {aiSummary && (
              <div className="mt-16 p-12" style={{ background: "var(--bg-secondary)", border: "1px solid var(--accent-dim)", borderRadius: 8, position: "relative" }}>
                <button className="btn btn-ghost btn-icon" style={{ position: "absolute", top: 8, right: 8 }} onClick={() => setAiSummary(null)}>
                  <X size={14} />
                </button>
                <div className="flex items-center gap-8 mb-8">
                  <Wand2 size={14} style={{ color: "var(--accent)" }} />
                  <strong style={{ fontSize: "0.85rem", color: "var(--accent)" }}>AI Summary</strong>
                </div>
                <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)", whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                  {aiSummary}
                </div>
              </div>
            )}

            <div className="flex items-center gap-8 mt-16" style={{ flexWrap: "wrap" }}>
              <Tag size={14} style={{ color: "var(--text-muted)" }} />

              {form.tags.map(t => (
                <span key={t} className="tag">
                  {t}
                  <X size={10} style={{ marginLeft: 4, cursor: "pointer" }} onClick={() => removeTag(t)} />
                </span>
              ))}
              <input
                className="form-input"
                style={{ width: 120, padding: "3px 8px", fontSize: "0.78rem" }}
                placeholder="Add tag…"
                value={tagInput}
                onChange={e => setTagInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && (e.preventDefault(), addTag())}
              />
              {state.aiEnabled && (
                <button className="btn btn-ghost btn-sm" onClick={handleGenerateTags} disabled={isGeneratingTags}>
                  {isGeneratingTags ? "Generating..." : <><Wand2 size={12} /> Auto-Tag</>}
                </button>
              )}
            </div>
            <div style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginTop: 8 }}>Auto-saved · Press Enter to
              add tags
            </div>
          </>
        ) : (
          <div className="empty-state">
            <div className="empty-state-icon">📝</div>
            <h3>Select a note or create one</h3>
            <p>Your notes are searchable, taggable, and auto-saved.</p>
            <button className="btn btn-primary" onClick={startCreate}><Plus size={14} /> New Note</button>
          </div>
        )}
      </div>
    </div>
  );
}
