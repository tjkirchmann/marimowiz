import marimo

__generated_with = "0.13.0"
app = marimo.App(width="medium")


@app.cell
def _():
    import marimo as mo
    return (mo,)


@app.cell
def _(mo):
    words_slider = mo.ui.slider(
        start=100,
        stop=1500,
        step=100,
        value=900,
        label="Length of AI text explanation (words)",
    )
    hands_on = mo.ui.switch(value=True, label="Include hands-on interactive visuals")
    return hands_on, words_slider


@app.cell
def _(hands_on, mo, words_slider):
    reading_retention = max(12, int(68 - (words_slider.value / 1500) * 48))
    interactive_retention = min(92, reading_retention + (36 if hands_on.value else 0))

    bar_read = int(reading_retention * 2.6)
    bar_play = int(interactive_retention * 2.6)

    svg = f"""
    <svg viewBox="0 0 420 130" width="100%" style="max-width:420px;font-family:monospace;">
      <text x="10" y="24" fill="#94a3b8" font-size="12">Just reading text ({words_slider.value} words)</text>
      <rect x="10" y="34" width="280" height="18" rx="4" fill="#1e293b"/>
      <rect x="10" y="34" width="{bar_read}" height="18" rx="4" fill="#fbbf24"/>
      <text x="302" y="48" fill="#fde68a" font-size="12">{reading_retention}% sticks</text>

      <text x="10" y="80" fill="#94a3b8" font-size="12">With MarimoWiz interactive play</text>
      <rect x="10" y="90" width="280" height="18" rx="4" fill="#1e293b"/>
      <rect x="10" y="90" width="{bar_play}" height="18" rx="4" fill="#34d399"/>
      <text x="302" y="104" fill="#6ee7b7" font-size="12">{interactive_retention}% sticks</text>
    </svg>
    """

    mo.vstack(
        [
            mo.md("## 1. The Problem: Long AI Answers Fade Fast"),
            mo.md(
                "When you ask an AI to explain something tricky, you get a long wall of text. "
                "Drag the slider to see how passive reading compares to poking a live example."
            ),
            words_slider,
            hands_on,
            mo.Html(svg),
        ]
    )
    return


@app.cell
def _(mo):
    pace_slider = mo.ui.slider(
        start=10,
        stop=100,
        step=5,
        value=45,
        label="Try dragging this live control",
    )
    return (pace_slider,)


@app.cell
def _(mo, pace_slider):
    v = pace_slider.value
    points = []
    for i in range(0, 21):
        x = 16 + i * 19
        phase = (i / 20.0) * 6.28318 * (1 + v / 50.0)
        import math
        y = 75 - math.sin(phase) * (15 + v * 0.42)
        points.append(f"{x:.1f},{y:.1f}")
    poly = " ".join(points)

    wave_svg = f"""
    <svg viewBox="0 0 420 150" width="100%" style="max-width:420px;">
      <rect x="0" y="0" width="420" height="150" rx="8" fill="#0b1117" stroke="#1e2d3b"/>
      <line x1="16" y1="75" x2="404" y2="75" stroke="#1e2d3b" stroke-dasharray="4 4"/>
      <polyline fill="none" stroke="#34d399" stroke-width="3" points="{poly}"/>
      <text x="16" y="24" fill="#869eb0" font-size="12" font-family="monospace">Live visual response: {v}%</text>
    </svg>
    """

    mo.vstack(
        [
            mo.md("## 2. The Fix: Playable Slides + Calm Voice Guide"),
            mo.md(
                "MarimoWiz first asks two quick warm-up questions (you can skip any of them), "
                "then builds interactive slides you can play with while a calm voice walks you through each move."
            ),
            pace_slider,
            mo.Html(wave_svg),
        ]
    )
    return


@app.cell
def _(mo):
    mo.vstack(
        [
            mo.md("## 3. Private by Default, Free to Share"),
            mo.md(
                "- **Your answers stay on your laptop.** They are never uploaded.\n"
                "- **Nothing publishes automatically.** Only your click on *Confirm & Publish* shares a lesson.\n"
                "- **Free for anyone to replay.** Shared lessons include the interactive visuals and voice recording."
            ),
        ]
    )
    return


@app.cell
def _(mo):
    mo.vstack(
        [
            mo.md("## 4. Primary Sources"),
            mo.md(
                "- **Freeman et al. (2014)** — *Active learning increases student performance in science, engineering, and mathematics* (PNAS): https://www.pnas.org/doi/10.1073/pnas.1319030111\n"
                "- **Marimo Documentation** — *Reactive Python notebooks and interactive slides*: https://docs.marimo.io\n"
                "- **Paul & Elder (2006)** — *The Thinker's Guide to the Art of Socratic Questioning*: https://www.criticalthinking.org"
            ),
        ]
    )
    return


if __name__ == "__main__":
    app.run()
