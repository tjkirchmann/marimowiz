import React, { useEffect, useRef, useState } from "react";
import type { PublicAuthState, PublicConfigSummary } from "../types";

const VOICE_PRESETS = [
  { id: "JBFqnCBsd6RMkjVDRZzb", label: "George (Calm, Crisp)" },
  { id: "21m00Tcm4TlvDq8ikWAM", label: "Rachel (Clear, Warm)" },
  { id: "ErXwobaYiN019PkySvjV", label: "Antoni (Focused)" },
  { id: "pNInz6obpgDQGcFmaJgB", label: "Adam (Deep, Studio)" },
  { id: "EXAVITQu4vr4xnSDxMaL", label: "Bella (Conversational)" },
];

interface TopBarProps {
  activeSlug: string | null;
  statusLabel: string;
  auth: PublicAuthState;
  config: PublicConfigSummary;
  deviceLoginPending?: { code: string; verify_url: string } | null;
  onOpenVanillaMarimo: (slug: string) => Promise<void>;
  onRequestPublish?: (slug: string) => Promise<void>;
  onStartDeviceLogin: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveConfig: (payload: {
    api_key?: string;
    voice_id?: string;
    max_chars_budget?: number;
  }) => Promise<void>;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeSlug,
  statusLabel,
  auth,
  config,
  deviceLoginPending,
  onOpenVanillaMarimo,
  onRequestPublish,
  onStartDeviceLogin,
  onSignOut,
  onSaveConfig,
}) => {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [voiceId, setVoiceId] = useState(config.voice_id);
  const [budgetInput, setBudgetInput] = useState(String(config.max_chars_budget));
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [openingMarimo, setOpeningMarimo] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVoiceId(config.voice_id);
    setBudgetInput(String(config.max_chars_budget));
  }, [config.voice_id, config.max_chars_budget]);

  useEffect(() => {
    if (!popoverOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [popoverOpen]);

  const budgetPct =
    config.max_chars_budget > 0
      ? Math.min(100, Math.round((config.chars_used / config.max_chars_budget) * 100))
      : 0;
  const budgetClass =
    budgetPct >= 90 ? "danger" : budgetPct >= 70 ? "warn" : "";

  const handleSave = async () => {
    setSaving(true);
    setSaveFeedback(null);
    try {
      const payload: {
        api_key?: string;
        voice_id?: string;
        max_chars_budget?: number;
      } = {
        voice_id: voiceId,
      };
      if (apiKeyInput.trim()) {
        payload.api_key = apiKeyInput.trim();
      }
      const parsedBudget = parseInt(budgetInput, 10);
      if (Number.isFinite(parsedBudget) && parsedBudget > 0) {
        payload.max_chars_budget = parsedBudget;
      }
      await onSaveConfig(payload);
      setApiKeyInput("");
      setSaveFeedback("Saved to ~/.marimowiz/config.json");
      window.setTimeout(() => setSaveFeedback(null), 2500);
    } catch (err) {
      setSaveFeedback((err as Error).message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleOpenVanilla = async () => {
    if (!activeSlug || openingMarimo) return;
    setOpeningMarimo(true);
    try {
      await onOpenVanillaMarimo(activeSlug);
    } finally {
      setOpeningMarimo(false);
    }
  };

  const handleAvatarClick = () => {
    setPopoverOpen((prev) => !prev);
  };

  return (
    <header className="topbar">
      <div className="topbar-left">
        {activeSlug ? (
          <button
            type="button"
            className="btn-ghost"
            onClick={handleOpenVanilla}
            disabled={openingMarimo}
            title="Open pure notebook.py in plain vanilla marimo edit"
          >
            <span>↗</span>
            <span>{openingMarimo ? "Opening..." : "Open Marimo"}</span>
          </button>
        ) : (
          <span className="brand-mark">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <rect x="4" y="2" width="8" height="3" fill="#6366f1" />
              <rect x="2" y="5" width="12" height="2" fill="#818cf8" />
              <rect x="3" y="7" width="10" height="6" rx="2" fill="#34d399" />
              <rect x="5" y="9" width="2" height="2" fill="#050a0f" />
              <rect x="9" y="9" width="2" height="2" fill="#050a0f" />
            </svg>
            <span>MarimoWiz</span>
          </span>
        )}
      </div>

      <div className="status-pill" title={statusLabel}>
        <span className="status-dot" />
        <span>{statusLabel}</span>
      </div>

      <div className="topbar-right" ref={popoverRef}>
        {activeSlug && onRequestPublish && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() => void onRequestPublish(activeSlug)}
            title="Prepare WASM export and open Confirm & Publish modal"
          >
            <span>↑ Publish</span>
          </button>
        )}

        <button
          type="button"
          className="avatar-btn"
          onClick={handleAvatarClick}
          aria-label={auth.logged_in ? `Account @${auth.username}` : "Sign in or settings"}
          title={auth.logged_in ? `@${auth.username}` : "Sign in with GitHub / Settings"}
        >
          {auth.logged_in ? (
            <>
              {auth.avatar_url ? (
                <img
                  src={auth.avatar_url}
                  alt={auth.username || "GitHub avatar"}
                  className="avatar-img"
                />
              ) : (
                <span className="avatar-initials">
                  {(auth.username || "U").slice(0, 1).toUpperCase()}
                </span>
              )}
              {auth.is_verified && (
                <span className="verified-dot" title="Verified creator">
                  ✓
                </span>
              )}
            </>
          ) : (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#869eb0" strokeWidth="1.8">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
            </svg>
          )}
        </button>

        {popoverOpen && (
          <div className="avatar-popover" role="dialog" aria-label="Account and ElevenLabs settings">
            <div className="popover-section">
              {auth.logged_in ? (
                <div className="popover-user-row">
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>
                      @{auth.username}{" "}
                      {auth.is_verified && (
                        <span style={{ color: "#34d399", fontSize: 11 }}>✓ Verified</span>
                      )}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--mw-muted)" }}>
                      {auth.hub_url}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => void onSignOut()}
                  >
                    Sign out
                  </button>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ fontSize: 12, color: "var(--mw-muted)" }}>
                    Sign in with GitHub to publish lessons to MarimoWiz Hub.
                  </div>
                  {deviceLoginPending ? (
                    <div className="hint-box">
                      Code: <strong>{deviceLoginPending.code}</strong> — approve in browser.
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => void onStartDeviceLogin()}
                    >
                      Sign in with GitHub
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="popover-section">
              <label className="popover-label" htmlFor="mw-el-key">
                ElevenLabs API Key{" "}
                {config.has_api_key ? (
                  <span style={{ color: "#34d399" }}>({config.masked_api_key})</span>
                ) : (
                  <span>(silent fallback active)</span>
                )}
              </label>
              <input
                id="mw-el-key"
                type="password"
                className="popover-input"
                placeholder={
                  config.has_api_key
                    ? "Enter new key to replace..."
                    : "sk_... (TTS-only, credit-capped)"
                }
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                autoComplete="off"
              />

              <label
                className="popover-label"
                htmlFor="mw-el-voice"
                style={{ marginTop: 8 }}
              >
                Voice
              </label>
              <select
                id="mw-el-voice"
                className="popover-select"
                value={voiceId}
                onChange={(e) => setVoiceId(e.target.value)}
              >
                {VOICE_PRESETS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
                {!VOICE_PRESETS.some((v) => v.id === voiceId) && (
                  <option value={voiceId}>Custom ({voiceId.slice(0, 12)})</option>
                )}
              </select>

              <div style={{ marginTop: 8 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 11,
                    color: "var(--mw-muted)",
                  }}
                >
                  <span>Local char budget</span>
                  <span style={{ fontFamily: "var(--mw-font-mono)" }}>
                    {config.chars_used.toLocaleString()} /{" "}
                    {config.max_chars_budget.toLocaleString()}
                  </span>
                </div>
                <div className="budget-bar-track">
                  <div
                    className={`budget-bar-fill ${budgetClass}`}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 6,
                  marginTop: 8,
                  alignItems: "center",
                }}
              >
                <input
                  type="number"
                  min={1000}
                  step={1000}
                  className="popover-input"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  aria-label="Max character budget"
                />
                <button
                  type="button"
                  className="btn-primary"
                  disabled={saving}
                  onClick={() => void handleSave()}
                >
                  {saving ? "..." : "Save"}
                </button>
              </div>

              {saveFeedback && (
                <div
                  style={{
                    marginTop: 6,
                    fontSize: 11,
                    color: "#6ee7b7",
                  }}
                >
                  {saveFeedback}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
