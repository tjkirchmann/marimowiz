// Compiled deterministic timeline for the Home "Meet MarimoWiz" slideshow.
// Once ElevenLabs key quota is raised above 160 credits, running the audio compiler
// writes web/public/assets/meet-marimowiz.mp3 and sets HOME_TUTORIAL_AUDIO_URL automatically.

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
export const HOME_TUTORIAL_DURATION_MS = 42000;

export const HOME_TUTORIAL_CUES: TutorialCue[] = [
  { at_ms: 0, type: "slide", target: "0" },
  { at_ms: 3500, type: "set_value", target: "#words-slider", value: 1300 },
  { at_ms: 7200, type: "slide", target: "1" },
  { at_ms: 14500, type: "slide", target: "2" },
  { at_ms: 18500, type: "set_value", target: "#demo-slider", value: 82 },
  { at_ms: 23000, type: "slide", target: "3" },
  { at_ms: 30000, type: "slide", target: "4" },
  { at_ms: 36500, type: "slide", target: "5" },
];

export const HOME_TUTORIAL_CAPTIONS: TutorialCaption[] = [
  {
    start_ms: 0,
    end_ms: 3400,
    text: "Ask an AI to explain something new and you usually get a wall of text.",
  },
  {
    start_ms: 3500,
    end_ms: 7100,
    text: "Drag the length up and watch how little passive reading sticks the next day.",
  },
  {
    start_ms: 7200,
    end_ms: 10900,
    text: "MarimoWiz starts with two quick check-in questions so your assistant knows your level.",
  },
  {
    start_ms: 11000,
    end_ms: 14400,
    text: "Answer what helps, or skip any question you do not want to answer.",
  },
  {
    start_ms: 14500,
    end_ms: 18400,
    text: "Then it builds playable slides right next to your chat.",
  },
  {
    start_ms: 18500,
    end_ms: 22900,
    text: "Watch the slider move while the curve responds live to every change.",
  },
  {
    start_ms: 23000,
    end_ms: 26500,
    text: "Your practice answers stay on your laptop and are never uploaded.",
  },
  {
    start_ms: 26600,
    end_ms: 29900,
    text: "When a lesson clicks, hit Confirm so anyone else can learn from it for free.",
  },
  {
    start_ms: 30000,
    end_ms: 36400,
    text: "Copy the prompt on this slide into your assistant to install and run this tutorial in your chat.",
  },
  {
    start_ms: 36500,
    end_ms: 42000,
    text: "Every lesson closes with real sources so you can go deeper on your own.",
  },
];
