import React, { useCallback, useEffect, useMemo, useState } from "react";
import { StudioBridge } from "./bridge";
import { LessonPlayer, formatMs } from "./components/LessonPlayer";
import { PublishModal } from "./components/PublishModal";
import { SocraticQueue } from "./components/SocraticQueue";
import { TopBar } from "./components/TopBar";
import type { CompanionState, SocraticResponse } from "./types";

const INITIAL_STATE: CompanionState = {
  view: "idle",
  auth: { logged_in: false, hub_url: "http://localhost:3000" },
  config: {
    hub_url: "http://localhost:3000",
    has_api_key: false,
    masked_api_key: "",
    voice_id: "JBFqnCBsd6RMkjVDRZzb",
    max_chars_budget: 25000,
    chars_used: 0,
  },
  socratic: null,
  lesson: null,
  publish_modal: null,
  device_login_pending: null,
};

export const App: React.FC = () => {
  const bridge = useMemo(() => new StudioBridge(), []);
  const [state, setState] = useState<CompanionState>(INITIAL_STATE);
  const [hostThemeVars, setHostThemeVars] = useState<Record<string, string>>({});
  const [timecode, setTimecode] = useState<{ cur: number; total: number }>({
    cur: 0,
    total: 0,
  });
  const [bannerError, setBannerError] = useState<string | null>(null);

  useEffect(() => {
    const unsubState = bridge.onState((next) => {
      setState(next);
    });
    const unsubTheme = bridge.onTheme((vars) => {
      setHostThemeVars(vars);
    });
    const stop = bridge.start();
    return () => {
      unsubState();
      unsubTheme();
      stop();
    };
  }, [bridge]);

  const showError = useCallback((err: unknown) => {
    const msg = (err as Error)?.message || "Unexpected error";
    setBannerError(msg);
    window.setTimeout(() => setBannerError(null), 5000);
  }, []);

  const handleOpenVanillaMarimo = useCallback(
    async (slug: string) => {
      try {
        await bridge.callTool("open_vanilla_marimo", { slug });
      } catch (err) {
        showError(err);
      }
    },
    [bridge, showError]
  );

  const handleRequestPublish = useCallback(
    async (slug: string) => {
      try {
        const res = (await bridge.callTool("prepare_publish", { slug })) as {
          status?: string;
          message?: string;
        };
        if (res?.status === "auth_required") {
          showError(res.message || "Sign in with GitHub first to publish.");
        }
      } catch (err) {
        showError(err);
      }
    },
    [bridge, showError]
  );

  const handleConfirmPublish = useCallback(
    async (slug: string) => {
      try {
        await bridge.callTool("confirm_publish", { slug });
      } catch (err) {
        showError(err);
      }
    },
    [bridge, showError]
  );

  const handleClosePublishModal = useCallback(() => {
    void bridge.callTool("close_publish_modal", {}).catch(() => {});
  }, [bridge]);

  const handleSubmitSocratic = useCallback(
    async (payload: {
      session_id: string;
      round: number;
      ready_to_build: boolean;
      responses: SocraticResponse[];
    }) => {
      try {
        await bridge.callTool("submit_socratic_answers", payload);
      } catch (err) {
        showError(err);
      }
    },
    [bridge, showError]
  );

  const handleStartDeviceLogin = useCallback(async () => {
    try {
      await bridge.callTool("start_device_login", {});
    } catch (err) {
      showError(err);
    }
  }, [bridge, showError]);

  const handleSignOut = useCallback(async () => {
    try {
      await bridge.callTool("sign_out", {});
    } catch (err) {
      showError(err);
    }
  }, [bridge, showError]);

  const handleSaveConfig = useCallback(
    async (payload: {
      api_key?: string;
      voice_id?: string;
      max_chars_budget?: number;
    }) => {
      await bridge.callTool("save_elevenlabs_config", payload);
    },
    [bridge]
  );

  const activeSlug =
    state.view === "lesson" && state.lesson
      ? state.lesson.slug
      : state.lesson?.slug ?? null;

  const statusLabel = useMemo(() => {
    if (state.view === "socratic" && state.socratic) {
      return `Socratic · R${state.socratic.round}`;
    }
    if (state.view === "lesson" && state.lesson) {
      const modeName =
        state.lesson.mode.charAt(0).toUpperCase() + state.lesson.mode.slice(1);
      if (timecode.total > 0) {
        return `${modeName} · ${formatMs(timecode.cur)} / ${formatMs(timecode.total)}`;
      }
      return `${modeName} · ${state.lesson.slug}`;
    }
    return "Ready · MarimoWiz";
  }, [state.view, state.socratic, state.lesson, timecode]);

  const handleTimeChange = useCallback((cur: number, total: number) => {
    setTimecode((prev) =>
      Math.floor(prev.cur / 500) === Math.floor(cur / 500) &&
      prev.total === total
        ? prev
        : { cur, total }
    );
  }, []);

  return (
    <div className="studio-shell">
      <TopBar
        activeSlug={activeSlug}
        statusLabel={statusLabel}
        auth={state.auth}
        config={state.config}
        deviceLoginPending={state.device_login_pending}
        onOpenVanillaMarimo={handleOpenVanillaMarimo}
        onRequestPublish={
          state.lesson ? handleRequestPublish : undefined
        }
        onStartDeviceLogin={handleStartDeviceLogin}
        onSignOut={handleSignOut}
        onSaveConfig={handleSaveConfig}
      />

      {bannerError && (
        <div
          style={{
            padding: "6px 12px",
            background: "rgba(248, 113, 113, 0.14)",
            borderBottom: "1px solid rgba(248, 113, 113, 0.35)",
            color: "#fecaca",
            fontSize: 12,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>{bannerError}</span>
          <button
            type="button"
            className="btn-ghost"
            style={{ height: 22, fontSize: 11 }}
            onClick={() => setBannerError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <main className="studio-main">
        {state.view === "socratic" && state.socratic ? (
          <SocraticQueue
            batch={state.socratic}
            onSubmit={handleSubmitSocratic}
          />
        ) : state.view === "lesson" && state.lesson ? (
          <LessonPlayer
            iframeSrc={state.lesson.iframe_url}
            fallbackNotebookCode={state.lesson.notebook_code}
            audioUrl={state.lesson.audio_url}
            deck={state.lesson.deck}
            hostThemeVars={hostThemeVars}
            marimoWarning={state.lesson.marimo_error}
            onTimeChange={handleTimeChange}
            onRequestPublish={() =>
              void handleRequestPublish(state.lesson!.slug)
            }
          />
        ) : (
          <div className="idle-view">
            <pre className="idle-ascii">{`      /\\
     /__\\   ~ MarimoWiz Pond ~
    (o  o)  Socratic + Interactive Marimo
   _( -- )_
~~~~~~~~~~~~~~`}</pre>
            <h1 className="idle-title">MarimoWiz Studio Connected</h1>
            <p className="idle-sub">
              Ask your coding agent to teach a concept with a Socratic warm-up or
              pull a community lesson from MarimoWiz Hub. Everything caches
              cleanly in <code>~/.marimowiz/</code> with zero repo clutter.
            </p>
          </div>
        )}
      </main>

      {state.publish_modal && (
        <PublishModal
          modal={state.publish_modal}
          onConfirm={handleConfirmPublish}
          onClose={handleClosePublishModal}
        />
      )}
    </div>
  );
};
