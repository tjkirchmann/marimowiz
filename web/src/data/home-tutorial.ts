// Compiled deterministic timeline for the Home "Meet MarimoWiz" Socratic Slide Deck
// Drop an ElevenLabs .mp3 at web/public/assets/meet-marimowiz.mp3 (and set HOME_TUTORIAL_AUDIO_URL) anytime to add voice!

export interface TutorialCue {
  at_ms: number;
  type: "slide" | "set_value" | "highlight" | "click";
  target: string;
  value?: number | string;
}

export interface TutorialCaption {
  start_ms: number;
  end_ms: number;
  text: string;
}

export const HOME_TUTORIAL_AUDIO_URL: string | null = null;
export const HOME_TUTORIAL_DURATION_MS = 48000;

export const HOME_TUTORIAL_CUES: TutorialCue[] = [
  { at_ms: 0, type: "slide", target: "0" },
  { at_ms: 4200, type: "set_value", target: "#words-slider", value: 1300 },
  { at_ms: 8200, type: "slide", target: "1" },
  { at_ms: 17000, type: "slide", target: "2" },
  { at_ms: 21500, type: "set_value", target: "#demo-slider", value: 82 },
  { at_ms: 26500, type: "slide", target: "3" },
  { at_ms: 34500, type: "slide", target: "4" },
  { at_ms: 42500, type: "slide", target: "5" },
];

export const HOME_TUTORIAL_CAPTIONS: TutorialCaption[] = [
  {
    start_ms: 0,
    end_ms: 4100,
    text: "Ask an AI to explain something tricky and it hands you a wall of text.",
  },
  {
    start_ms: 4200,
    end_ms: 8100,
    text: "Drag the length up—by tomorrow, most passive reading fades away.",
  },
  {
    start_ms: 8200,
    end_ms: 12600,
    text: "MarimoWiz flips that script with two quick warm-up questions first.",
  },
  {
    start_ms: 12700,
    end_ms: 16900,
    text: "Answer what you feel like, or trash any question you want to skip.",
  },
  {
    start_ms: 17000,
    end_ms: 21400,
    text: "Next, your assistant builds playable slides right beside your chat.",
  },
  {
    start_ms: 21500,
    end_ms: 26400,
    text: "Watch the slider move—every picture reacts live as a calm voice guides you.",
  },
  {
    start_ms: 26500,
    end_ms: 30500,
    text: "Your warm-up answers stay private on your laptop and are never uploaded.",
  },
  {
    start_ms: 30600,
    end_ms: 34400,
    text: "Nothing shares until you click Confirm—and shared lessons replay for free.",
  },
  {
    start_ms: 34500,
    end_ms: 38600,
    text: "Ready to try it? Paste the one-click prompt into your AI assistant.",
  },
  {
    start_ms: 38700,
    end_ms: 42400,
    text: "It installs MarimoWiz in your chat thread and runs this tutorial with you.",
  },
  {
    start_ms: 42500,
    end_ms: 48000,
    text: "For the learning-by-doing research behind this, see the sources on this slide.",
  },
];
