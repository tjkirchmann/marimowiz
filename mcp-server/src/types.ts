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

export interface AuthState {
  hub_url: string;
  token: string;
  username: string;
  avatar_url: string | null;
  is_verified: boolean;
}

export interface PublicAuthState {
  logged_in: boolean;
  hub_url: string;
  username?: string;
  avatar_url?: string | null;
  is_verified?: boolean;
}

export interface AppConfig {
  hub_url: string;
  elevenlabs_api_key: string;
  voice_id: string;
  max_chars_budget: number;
  chars_used: number;
}

export interface PublicConfigSummary {
  hub_url: string;
  has_api_key: boolean;
  masked_api_key: string;
  voice_id: string;
  max_chars_budget: number;
  chars_used: number;
}

export interface SocraticResponse {
  id: string;
  status: "answered" | "refused";
  value?: string | number | boolean;
}

export interface SocraticSubmission {
  session_id: string;
  round: number;
  ready_to_build: boolean;
  responses: SocraticResponse[];
}

export interface SocraticBatchState {
  session_id: string;
  slug?: string;
  round: number;
  questions: SocraticQuestion[];
  history: Array<{
    round: number;
    questions: SocraticQuestion[];
    responses: SocraticResponse[];
  }>;
  awaiting_submission: boolean;
}

export interface LessonMeta {
  slug: string;
  title: string;
  description: string;
  mode: LessonMode;
  tags: string[];
  updated_at: string;
}

export interface ActiveLessonState {
  slug: string;
  title: string;
  description: string;
  mode: LessonMode;
  tags: string[];
  iframe_url: string | null;
  audio_url: string | null;
  deck: DeckJson;
  notebook_code: string;
  narration_source?: "elevenlabs" | "cache" | "silent-fallback" | "remote";
  marimo_error?: string | null;
}

export interface PublishModalState {
  open: boolean;
  slug: string;
  title: string;
  description: string;
  mode: LessonMode;
  tags: string[];
  wasm_ready: boolean;
  wasm_warnings: string[];
  wasm_file_count: number;
  socratic_question_count: number;
  primary_source_count: number;
  has_audio: boolean;
  hub_url: string;
  publishing?: boolean;
  published_url?: string | null;
  error?: string | null;
}

export interface CompanionState {
  view: "idle" | "socratic" | "lesson";
  auth: PublicAuthState;
  config: PublicConfigSummary;
  socratic: SocraticBatchState | null;
  lesson: ActiveLessonState | null;
  publish_modal: PublishModalState | null;
  device_login_pending?: {
    code: string;
    verify_url: string;
  } | null;
}

export interface CachedNarration {
  hash: string;
  voice_id: string;
  model_id: string;
  clean_text: string;
  audio_base64: string;
  duration_ms: number;
  characters: string[];
  char_start_ms: number[];
  char_end_ms: number[];
  created_at: string;
}

export interface WasmUploadFile {
  path: string;
  content_base64: string;
  content_type: string;
}
