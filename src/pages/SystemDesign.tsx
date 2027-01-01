import { useState } from "react";
import { BookOpen, CheckCircle2, Circle, Clock, Edit3, Layout, Network, Plus, Trash2 } from "lucide-react";
import { useApp } from "@context/AppContext";
import { useConfirm } from "@context/ConfirmationContext";
import type { SDStatus, SystemDesignTopic } from "@app-types/index";
import { useNavigate } from "react-router-dom";
import { exercisePath } from "@content/system-design/exerciseMeta";

const STATUS_LABELS: Record<SDStatus, string> = {
  "not-started": "Not Started",
  "in-progress": "In Progress",
  done: "Done",
};
const STATUS_BADGE: Record<SDStatus, string> = {
  "not-started": "badge-muted",
  "in-progress": "badge-warning",
  done: "badge-success",
};

function StatusIcon({ status }: { status: SDStatus }) {
  if (status === "done") return <CheckCircle2 size={16} style={{ color: "var(--success)" }} />;
  if (status === "in-progress") return <Clock size={16} style={{ color: "var(--warning)" }} />;
  return <Circle size={16} style={{ color: "var(--text-muted)" }} />;
}

export default function SystemDesign() {
  const { state, dispatch } = useApp();
  const { confirm } = useConfirm();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<"exercise" | "core">("exercise");

  const topics = state.sdTopics.filter(t => t.category === activeTab);
  const cycleStatus = (t: SystemDesignTopic) => {
    const order: SDStatus[] = ["not-started", "in-progress", "done"];
    const next = order[(order.indexOf(t.status) + 1) % 3];
    dispatch({ type: "UPDATE_SD_TOPIC", topic: { ...t, status: next } });
  };

  return (
    <div>
      <div className="page-header" style={{ justifyContent: "flex-end", marginBottom: 20 }}>
        <button className="btn btn-primary" onClick={() => navigate("/learn/system-design/topics/new")}>
          <Plus size={14} /> Add Topic
        </button>
      </div>

      {/* Stats */}
      {(() => {
        const total = state.sdTopics.length;
        const counts: Record<SDStatus, number> = {
          "not-started": state.sdTopics.filter(t => t.status === "not-started").length,
          "in-progress": state.sdTopics.filter(t => t.status === "in-progress").length,
          done: state.sdTopics.filter(t => t.status === "done").length,
        };
        const statusColors: Record<SDStatus, string> = {
          "not-started": "var(--text-muted)",
          "in-progress": "var(--warning)",
          done: "var(--success)",
        };
        return (
          <div className="stats-grid" style={{ marginBottom: 24 }}>
            {(["not-started", "in-progress", "done"] as SDStatus[]).map(s => (
              <div key={s} className="stat-card">
                <div className="stat-card-value" style={{ color: statusColors[s] }}>
                  {counts[s]}
                </div>
                <div className="stat-card-label">{STATUS_LABELS[s]}</div>
                <div style={{ marginTop: 8 }}>
                  <div
                    style={{
                      height: 4,
                      borderRadius: 99,
                      background: "var(--border)",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        width: total > 0 ? `${Math.round((counts[s] / total) * 100)}%` : "0%",
                        background: statusColors[s],
                        borderRadius: 99,
                        transition: "width 0.4s ease",
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        );
      })()}

      {/* Tabs */}
      <div className="tab-group">
        {(["exercise", "core"] as const).map(tab => (
          <button key={tab} className={`tab-btn ${activeTab === tab ? "active" : ""}`} onClick={() => setActiveTab(tab)}>
            {tab === "exercise" ? <Layout size={14} /> : <BookOpen size={14} />}
            {tab === "exercise" ? "Design Exercises" : "Core Concepts"}
          </button>
        ))}
      </div>

      <div className="grid-auto">
        {topics.map(t => {
          const borderColors: Record<SDStatus, string> = {
            "not-started": "var(--text-muted)",
            "in-progress": "var(--warning)",
            done: "var(--success)",
          };
          return (
            <div
              key={t.id}
              className="card"
              style={{ display: "flex", flexDirection: "column", gap: 12, cursor: "pointer", borderLeft: `3px solid ${borderColors[t.status]}` }}
              onClick={() => navigate(t.exerciseId ? exercisePath(t.exerciseId) : `/learn/system-design/topics/${t.id}`)}
            >
              <div className="flex justify-between items-start">
                <h3 style={{ fontSize: "0.9rem", fontWeight: 700, flex: 1, lineHeight: 1.4 }}>{t.title}</h3>
                <div className="flex gap-4">
                  <button
                    className="btn btn-ghost btn-icon"
                    aria-label="Open"
                    onClick={e => {
                      e.stopPropagation();
                      navigate(t.exerciseId ? exercisePath(t.exerciseId) : `/learn/system-design/topics/${t.id}`);
                    }}
                  >
                    <Edit3 size={13} />
                  </button>
                  <button
                    className="btn btn-ghost btn-icon"
                    aria-label="Delete topic"
                    onClick={e => {
                      e.stopPropagation();
                      confirm({
                        title: "Delete Topic",
                        message: `Are you sure you want to delete "${t.title}"? This action cannot be undone.`,
                        type: "danger",
                        confirmText: "Delete",
                        onConfirm: () => dispatch({ type: "DELETE_SD_TOPIC", id: t.id }),
                      });
                    }}
                  >
                    <Trash2 size={13} style={{ color: "var(--danger)" }} />
                  </button>
                </div>
              </div>
              <button
                className={`badge ${STATUS_BADGE[t.status]}`}
                style={{ cursor: "pointer", border: "none", alignSelf: "flex-start" }}
                onClick={e => {
                  e.stopPropagation();
                  cycleStatus(t);
                }}
                title="Click to advance status"
              >
                <StatusIcon status={t.status} /> {STATUS_LABELS[t.status]}
              </button>
              {t.tradeoffs && (
                <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                  <strong>Tradeoffs:</strong> {t.tradeoffs.slice(0, 120)}
                  {t.tradeoffs.length > 120 ? "…" : ""}
                </div>
              )}
              {t.notes && (
                <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", lineHeight: 1.6 }}>
                  {t.notes.slice(0, 150)}
                  {t.notes.length > 150 ? "…" : ""}
                </div>
              )}
              {t.diagramRef && <div style={{ fontSize: "0.72rem", color: "var(--accent-light)" }}>Diagram: {t.diagramRef}</div>}
            </div>
          );
        })}
        {topics.length === 0 && (
          <div className="empty-state" style={{ gridColumn: "1/-1" }}>
            <div className="empty-state-icon"><Network size={36} /></div>
            <h3>No {activeTab === "exercise" ? "exercises" : "core topics"} yet</h3>
          </div>
        )}
      </div>

    </div>
  );
}
