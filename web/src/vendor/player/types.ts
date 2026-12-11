import type React from "react";

export type LessonMode = "slides" | "app" | "notebook";

export interface SocraticQuestion {
  id: string;
  round?: number;
  prompt: string;
  kind: "scale" | "choice" | "short_text" | "code_predict";
  options?: string[];
  scale_labels?: [string, string];
  hint?: string;
}

export interface CueEvent {
  at_ms: number;
  type: "slide" | "highlight" | "click" | "set_value";
  target: string;
  value?: string | number | boolean;
}

export interface CaptionChunk {
  start_ms: number;
  end_ms: number;
  text: string;
}

export interface PrimarySource {
  title: string;
  author_or_org: string;
  url: string;
  note?: string;
}

export interface DeckJson {
  version?: number;
  title?: string;
  mode: LessonMode;
  duration_ms: number;
  cues: CueEvent[];
  captions: CaptionChunk[];
  socratic_questions: SocraticQuestion[];
  primary_sources: PrimarySource[];
}

export interface ProfileSummary {
  id: string;
  username: string;
  avatar_url: string | null;
  is_verified: boolean;
  is_admin?: boolean;
}

export interface LessonRecord {
  id: string;
  author_id: string;
  slug: string;
  title: string;
  description: string;
  mode: LessonMode;
  tags: string[];
  notebook_url: string;
  wasm_url: string | null;
  audio_url: string | null;
  deck_json: DeckJson;
  socratic_questions: SocraticQuestion[];
  primary_sources: PrimarySource[];
  likes_count: number;
  saves_count: number;
  created_at: string;
  author?: ProfileSummary;
  similarity?: number;
}

export interface LessonPlayerProps {
  iframeSrc?: string | null;
  wasmBaseUrl?: string | null;
  fallbackNotebookCode?: string | null;
  audioUrl?: string | null;
  deck: DeckJson;
  hostThemeVars?: Record<string, string>;
  topBarLeft?: React.ReactNode;
  topBarRight?: React.ReactNode;
  onRequestPublish?: () => void;
  className?: string;
}

export interface ResolvedDirectorState {
  slide: number | null;
  highlight: string | null;
  widgets: Record<string, string | number | boolean>;
}

export interface DirectorThemeMessage {
  source: "socratic-player";
  type: "theme";
  vars: Record<string, string>;
}

export interface DirectorApplyStateMessage {
  source: "socratic-player";
  type: "applyState";
  slide: number | null;
  highlight: string | null;
  widgets: Record<string, string | number | boolean>;
  pulseClick: string | null;
}

export interface DirectorReadyMessage {
  source: "socratic-director" | "marimowiz-director";
  type: "ready";
}
