import React, { useState } from "react";
import type { PublishModalState } from "../types";

interface PublishModalProps {
  modal: PublishModalState;
  onConfirm: (slug: string) => Promise<void>;
  onClose: () => void;
}

export const PublishModal: React.FC<PublishModalProps> = ({
  modal,
  onConfirm,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!modal.open) return null;

  const handleCopy = async () => {
    if (!modal.published_url) return;
    try {
      await navigator.clipboard.writeText(modal.published_url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="publish-modal-title"
    >
      <div className="modal-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 8,
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: "var(--mw-muted)", fontFamily: "var(--mw-font-mono)" }}>
              HUMAN-GATED PUBLISH
            </div>
            <h2 id="publish-modal-title" style={{ margin: "2px 0 0", fontSize: 15 }}>
              {modal.title}
            </h2>
          </div>
          <button
            type="button"
            className="btn-ghost"
            onClick={onClose}
            disabled={modal.publishing}
          >
            ✕
          </button>
        </div>

        <div className="badge-row">
          <span className="pill-badge">{modal.mode}</span>
          {modal.wasm_ready ? (
            <span className="pill-badge emerald">
              ✓ WASM Ready ({modal.wasm_file_count} files)
            </span>
          ) : (
            <span className="pill-badge gold">
              ⚠ WASM Fallback (pure .py only)
            </span>
          )}
          <span className="pill-badge">
            {modal.has_audio ? "♪ Voiceover audio.mp3" : "Silent timeline"}
          </span>
          <span className="pill-badge">
            {modal.primary_source_count} Primary Sources
          </span>
        </div>

        {/* Mandatory Green Privacy Reassurance Badge */}
        <div className="privacy-banner">
          ✓ {modal.socratic_question_count} Socratic question
          {modal.socratic_question_count === 1 ? "" : "s"} included · Your
          personal answers are stripped
        </div>

        {modal.wasm_warnings && modal.wasm_warnings.length > 0 && (
          <ul className="modal-warnings">
            {modal.wasm_warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        )}

        {modal.error && (
          <div
            style={{
              padding: "8px 10px",
              borderRadius: 7,
              border: "1px solid rgba(248, 113, 113, 0.4)",
              background: "rgba(248, 113, 113, 0.1)",
              color: "#fecaca",
              fontSize: 12,
            }}
          >
            {modal.error}
          </div>
        )}

        {modal.published_url ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div className="privacy-banner">
              Published live to{" "}
              <a
                href={modal.published_url}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "#6ee7b7", textDecoration: "underline" }}
              >
                {modal.published_url}
              </a>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn-ghost" onClick={handleCopy}>
                {copied ? "Copied!" : "Copy URL"}
              </button>
              <button type="button" className="btn-primary" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="modal-actions">
            <button
              type="button"
              className="btn-ghost"
              onClick={onClose}
              disabled={modal.publishing}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={modal.publishing}
              onClick={() => void onConfirm(modal.slug)}
            >
              {modal.publishing ? "Publishing..." : "Confirm & Publish"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
