import React, { useEffect, useMemo, useRef, useState } from "react";
import type {
  SocraticBatchState,
  SocraticQuestion,
  SocraticResponse,
} from "../types";

interface SocraticQueueProps {
  batch: SocraticBatchState;
  onSubmit: (payload: {
    session_id: string;
    round: number;
    ready_to_build: boolean;
    responses: SocraticResponse[];
  }) => Promise<void>;
}

interface QueueEntry {
  key: string;
  round: number;
  isHistorical: boolean;
  question: SocraticQuestion;
  historicalResponse?: SocraticResponse;
}

export const SocraticQueue: React.FC<SocraticQueueProps> = ({
  batch,
  onSubmit,
}) => {
  const [answers, setAnswers] = useState<Record<string, string | number>>({});
  const [refusedIds, setRefusedIds] = useState<string[]>([]);
  const [activeKey, setActiveKey] = useState<string>("");
  const [showHint, setShowHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [undoToast, setUndoToast] = useState<{
    id: string;
    prompt: string;
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  // Reset local draft state when a new round arrives
  useEffect(() => {
    setAnswers({});
    setRefusedIds([]);
    setShowHint(false);
    setSubmitting(false);
    if (batch.questions.length > 0) {
      setActiveKey(`r${batch.round}:${batch.questions[0].id}`);
    }
  }, [batch.session_id, batch.round]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  const visibleEntries = useMemo<QueueEntry[]>(() => {
    const entries: QueueEntry[] = [];

    // Previous rounds (reviewable in rail)
    for (const h of batch.history || []) {
      if (h.round === batch.round) continue;
      for (const q of h.questions) {
        const resp = h.responses.find((r) => r.id === q.id);
        entries.push({
          key: `r${h.round}:${q.id}`,
          round: h.round,
          isHistorical: true,
          question: q,
          historicalResponse: resp,
        });
      }
    }

    // Active round questions (excluding trashed/refused items)
    for (const q of batch.questions) {
      if (refusedIds.includes(q.id)) continue;
      entries.push({
        key: `r${batch.round}:${q.id}`,
        round: batch.round,
        isHistorical: false,
        question: q,
      });
    }

    return entries;
  }, [batch.history, batch.questions, batch.round, refusedIds]);

  const activeIdx = Math.max(
    0,
    visibleEntries.findIndex((e) => e.key === activeKey)
  );
  const activeEntry = visibleEntries[activeIdx] || null;

  // Keep activeKey valid if list shrinks
  useEffect(() => {
    if (
      visibleEntries.length > 0 &&
      !visibleEntries.some((e) => e.key === activeKey)
    ) {
      const nextCurrent =
        visibleEntries.find((e) => !e.isHistorical) || visibleEntries[0];
      setActiveKey(nextCurrent.key);
    }
  }, [visibleEntries, activeKey]);

  // Keyboard surfing with ↑ / ↓
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT") return;
      if (visibleEntries.length === 0) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        const next = Math.min(visibleEntries.length - 1, activeIdx + 1);
        setActiveKey(visibleEntries[next].key);
        setShowHint(false);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const prev = Math.max(0, activeIdx - 1);
        setActiveKey(visibleEntries[prev].key);
        setShowHint(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visibleEntries, activeIdx]);

  const isAnswered = (entry: QueueEntry): boolean => {
    if (entry.isHistorical) {
      return entry.historicalResponse?.status === "answered";
    }
    const v = answers[entry.question.id];
    return v !== undefined && String(v).trim().length > 0;
  };

  const handleTrashQuestion = (q: SocraticQuestion, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const currentIndexInVisible = visibleEntries.findIndex(
      (item) => !item.isHistorical && item.question.id === q.id
    );
    const nextVisible =
      visibleEntries[currentIndexInVisible + 1] ||
      visibleEntries[currentIndexInVisible - 1] ||
      null;

    setRefusedIds((prev) => (prev.includes(q.id) ? prev : [...prev, q.id]));
    if (nextVisible) {
      setActiveKey(nextVisible.key);
    }

    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoToast({ id: q.id, prompt: q.prompt });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
    }, 4000);
  };

  const handleUndoTrash = () => {
    if (!undoToast) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    const restoredId = undoToast.id;
    setRefusedIds((prev) => prev.filter((id) => id !== restoredId));
    setActiveKey(`r${batch.round}:${restoredId}`);
    setUndoToast(null);
  };

  const buildSubmissionResponses = (): SocraticResponse[] => {
    return batch.questions.map((q) => {
      if (refusedIds.includes(q.id)) {
        return { id: q.id, status: "refused" };
      }
      const val = answers[q.id];
      if (val === undefined || String(val).trim() === "") {
        return { id: q.id, status: "refused" };
      }
      return { id: q.id, status: "answered", value: val };
    });
  };

  const handleSubmit = async (readyToBuild: boolean) => {
    if (submitting || !batch.awaiting_submission) return;
    setSubmitting(true);
    try {
      await onSubmit({
        session_id: batch.session_id,
        round: batch.round,
        ready_to_build: readyToBuild,
        responses: buildSubmissionResponses(),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const activeRoundEntries = visibleEntries.filter((e) => !e.isHistorical);
  const answeredCount = activeRoundEntries.filter((e) => isAnswered(e)).length;

  return (
    <div className="socratic-layout">
      {/* Left 104px vertical rail (>=560px) -> collapses to horizontal pill strip (<560px) */}
      <aside className="socratic-rail" aria-label="Socratic question queue">
        {batch.history.filter((h) => h.round !== batch.round).length > 0 && (
          <div className="rail-section-label">Prev</div>
        )}

        {visibleEntries.map((entry, idx) => {
          const answered = isAnswered(entry);
          const active = activeEntry?.key === entry.key;
          const icon = answered ? "✓" : active ? "●" : "○";
          const shortLabel = entry.isHistorical
            ? `R${entry.round}·Q${idx + 1}`
            : `Q${batch.questions.findIndex((q) => q.id === entry.question.id) + 1}`;

          return (
            <div
              key={entry.key}
              role="button"
              tabIndex={0}
              className={`rail-item ${active ? "active" : ""} ${
                answered ? "answered" : ""
              }`}
              onClick={() => {
                setActiveKey(entry.key);
                setShowHint(false);
              }}
              onKeyDown={(ev) => {
                if (ev.key === "Enter" || ev.key === " ") {
                  ev.preventDefault();
                  setActiveKey(entry.key);
                  setShowHint(false);
                }
              }}
            >
              <span className="rail-item-label">
                <span>{icon}</span>
                <span>{shortLabel}</span>
              </span>

              {!entry.isHistorical && batch.awaiting_submission && (
                <button
                  type="button"
                  className="rail-trash-btn"
                  title="Refuse / drop this question"
                  aria-label={`Refuse ${shortLabel}`}
                  onClick={(e) => handleTrashQuestion(entry.question, e)}
                >
                  🗑
                </button>
              )}
            </div>
          );
        })}
      </aside>

      {/* Main Question Card */}
      <section className="socratic-pane">
        <div className="socratic-card-scroll">
          {!batch.awaiting_submission ? (
            <div className="idle-view">
              <div className="pill-badge emerald">
                ✓ Round {batch.round} submitted (stored strictly locally)
              </div>
              <p className="idle-sub">
                Your coding agent is synthesizing the next step or building your
                interactive Marimo lesson...
              </p>
            </div>
          ) : !activeEntry ? (
            <div className="idle-view">
              <h3 className="idle-title">All questions cleared</h3>
              <p className="idle-sub">
                Click <strong>Skip to Lesson →</strong> or{" "}
                <strong>Submit</strong> to continue straight to the lesson.
              </p>
            </div>
          ) : (
            <>
              <div className="question-meta">
                <span className="question-badge">
                  Round {activeEntry.round} · {activeEntry.question.kind.replace("_", " ")}
                  {activeEntry.isHistorical ? " (review)" : ""}
                </span>

                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  {activeEntry.question.hint && (
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setShowHint((v) => !v)}
                    >
                      {showHint ? "Hide hint" : "Hint"}
                    </button>
                  )}
                  {!activeEntry.isHistorical && (
                    <button
                      type="button"
                      className="btn-ghost"
                      title="Skip / refuse this question"
                      onClick={() => handleTrashQuestion(activeEntry.question)}
                    >
                      🗑 Drop
                    </button>
                  )}
                </div>
              </div>

              <h2 className="question-prompt">{activeEntry.question.prompt}</h2>

              {showHint && activeEntry.question.hint && (
                <div className="hint-box">{activeEntry.question.hint}</div>
              )}

              {/* Read-only view for previous rounds */}
              {activeEntry.isHistorical ? (
                <div className="pill-badge">
                  {activeEntry.historicalResponse?.status === "answered"
                    ? `Your answer: ${String(activeEntry.historicalResponse.value ?? "")}`
                    : "Skipped / refused"}
                </div>
              ) : activeEntry.question.kind === "scale" ? (
                <div className="scale-group">
                  <div className="scale-buttons">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`scale-btn ${
                          answers[activeEntry.question.id] === n ? "selected" : ""
                        }`}
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [activeEntry.question.id]: n,
                          }))
                        }
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  {activeEntry.question.scale_labels && (
                    <div className="scale-labels">
                      <span>{activeEntry.question.scale_labels[0]}</span>
                      <span>{activeEntry.question.scale_labels[1]}</span>
                    </div>
                  )}
                </div>
              ) : activeEntry.question.kind === "choice" ? (
                <div className="choice-list">
                  {(activeEntry.question.options || []).map((opt) => {
                    const selected = answers[activeEntry.question.id] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        className={`choice-option ${selected ? "selected" : ""}`}
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [activeEntry.question.id]: opt,
                          }))
                        }
                      >
                        <span style={{ color: selected ? "#34d399" : "var(--mw-muted)" }}>
                          {selected ? "●" : "○"}
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <textarea
                  className={`answer-textarea ${
                    activeEntry.question.kind === "code_predict" ? "mono" : ""
                  }`}
                  placeholder={
                    activeEntry.question.kind === "code_predict"
                      ? "Predict the output or behavior..."
                      : "Write your intuition (stays 100% local in ~/.marimowiz/sessions/)..."
                  }
                  value={String(answers[activeEntry.question.id] ?? "")}
                  onChange={(e) =>
                    setAnswers((prev) => ({
                      ...prev,
                      [activeEntry.question.id]: e.target.value,
                    }))
                  }
                />
              )}

              <div style={{ fontSize: 11, color: "var(--mw-muted)" }}>
                🔒 Personal answers stay strictly local in{" "}
                <code style={{ fontFamily: "var(--mw-font-mono)" }}>
                  ~/.marimowiz/sessions/
                </code>{" "}
                and are never uploaded. Use ↑/↓ to surf questions.
              </div>
            </>
          )}
        </div>

        {/* Bottom Action Row */}
        <footer className="socratic-footer">
          <div className="socratic-footer-group">
            <button
              type="button"
              className="btn-ghost"
              disabled={activeIdx <= 0}
              onClick={() => {
                if (activeIdx > 0) {
                  setActiveKey(visibleEntries[activeIdx - 1].key);
                  setShowHint(false);
                }
              }}
            >
              ← Prev
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={activeIdx >= visibleEntries.length - 1}
              onClick={() => {
                if (activeIdx < visibleEntries.length - 1) {
                  setActiveKey(visibleEntries[activeIdx + 1].key);
                  setShowHint(false);
                }
              }}
            >
              Next →
            </button>
          </div>

          <div className="socratic-footer-group">
            <button
              type="button"
              className="btn-ghost"
              disabled={submitting || !batch.awaiting_submission}
              onClick={() => void handleSubmit(true)}
            >
              Skip to Lesson →
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={submitting || !batch.awaiting_submission}
              onClick={() => void handleSubmit(false)}
            >
              {submitting
                ? "Submitting..."
                : `Submit (${answeredCount}/${activeRoundEntries.length})`}
            </button>
          </div>
        </footer>
      </section>

      {/* 4-second Undo Toast on Trash/Refuse */}
      {undoToast && (
        <div className="undo-toast" role="status">
          <span>Question dropped</span>
          <button
            type="button"
            className="btn-primary"
            style={{ height: 24, padding: "0 8px", fontSize: 11 }}
            onClick={handleUndoTrash}
          >
            Undo
          </button>
        </div>
      )}
    </div>
  );
};
