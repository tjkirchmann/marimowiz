import type { LessonRecord } from "@/types/marimowiz";

export const SHOWCASE_LESSONS: LessonRecord[] = [
  {
    id: "showcase-postgres-rls-mvcc",
    author_id: "00000000-0000-0000-0000-000000000001",
    slug: "postgres-rls-mvcc",
    title: "How Postgres Row-Level Security & MVCC Actually Work",
    description:
      "Inspect 3D snapshot tuple visibility (xmin/xmax) and watch live Row-Level Security policies rewrite queries per auth.uid() without locking readers.",
    mode: "slides",
    tags: ["postgres", "supabase", "rls", "mvcc", "databases", "security"],
    notebook_url: "/api/lessons/postgres-rls-mvcc?format=py",
    wasm_url: null,
    audio_url: null,
    likes_count: 148,
    saves_count: 92,
    created_at: "2026-12-09T14:20:00.000Z",
    author: {
      id: "00000000-0000-0000-0000-000000000001",
      username: "pg_wizard",
      avatar_url: "https://avatars.githubusercontent.com/u/54469796?v=4",
      is_verified: true,
    },
    socratic_questions: [
      {
        id: "rls-q1",
        round: 1,
        prompt:
          "If User A updates a row inside an open transaction while User B runs SELECT on the same table, does User B wait for a lock in Postgres?",
        kind: "choice",
        options: [
          "Yes — User B blocks until User A commits",
          "No — User B reads the prior tuple version via MVCC snapshot",
          "User B sees uncommitted dirty writes",
        ],
        hint: "Think about what xmin and xmax tuple headers store on heap pages.",
      },
      {
        id: "rls-q2",
        round: 1,
        prompt:
          "When RLS is enabled on a table with a SELECT policy `auth.uid() = author_id`, where does Postgres enforce that predicate?",
        kind: "choice",
        options: [
          "Inside the client SDK before sending SQL",
          "Rewritten into the query plan as a security barrier filter",
          "Only during INSERT and UPDATE",
        ],
        hint: "Run EXPLAIN (COSTS OFF) as an authenticated role to see the injected filter.",
      },
      {
        id: "rls-q3",
        round: 2,
        prompt:
          "Why does an UPDATE RLS policy need BOTH `USING` and `WITH CHECK` to prevent privilege escalation?",
        kind: "short_text",
        hint: "Consider what happens if a user changes `author_id` or `is_verified` on their own row.",
      },
    ],
    primary_sources: [
      {
        title: "PostgreSQL Documentation: Concurrency Control (MVCC)",
        author_or_org: "The PostgreSQL Global Development Group",
        url: "https://www.postgresql.org/docs/current/mvcc.html",
        note: "Authoritative reference on snapshot isolation, xmin/xmax visibility, and vacuum.",
      },
      {
        title: "The Design of Postgres",
        author_or_org: "Michael Stonebraker & Lawrence A. Rowe (1986)",
        url: "https://dsf.berkeley.edu/papers/ERL-M85-95.pdf",
        note: "Foundational architecture paper introducing Postgres storage and rule-based rewrites.",
      },
      {
        title: "Supabase Row Level Security Architecture",
        author_or_org: "Supabase Docs",
        url: "https://supabase.com/docs/guides/database/postgres/row-level-security",
        note: "Practical guide to JWT-scoped policies, auth.uid(), and security barrier performance.",
      },
    ],
    deck_json: {
      version: 1,
      title: "How Postgres Row-Level Security & MVCC Actually Work",
      mode: "slides",
      duration_ms: 48000,
      cues: [
        { at_ms: 0, type: "slide", target: "0" },
        { at_ms: 4000, type: "highlight", target: "cell_0" },
        { at_ms: 12000, type: "slide", target: "1" },
        { at_ms: 16000, type: "set_value", target: "#tx-snapshot", value: 104 },
        { at_ms: 24000, type: "slide", target: "2" },
        { at_ms: 29000, type: "highlight", target: "cell_2" },
        { at_ms: 36000, type: "click", target: "Simulate auth.uid()" },
        { at_ms: 41000, type: "slide", target: "3" },
      ],
      captions: [
        {
          start_ms: 0,
          end_ms: 11500,
          text: "In Postgres, an UPDATE never overwrites a row in place. It marks the old tuple's xmax and appends a fresh tuple with the new xmin.",
        },
        {
          start_ms: 12000,
          end_ms: 23500,
          text: "Watch snapshot txid 104: concurrent readers inspect tuple headers directly, so readers never block writers and writers never block readers.",
        },
        {
          start_ms: 24000,
          end_ms: 40500,
          text: "Now flip Row-Level Security on. Postgres splices your USING and WITH CHECK predicates directly into the planner as a security barrier.",
        },
        {
          start_ms: 41000,
          end_ms: 48000,
          text: "Locking down both USING and WITH CHECK guarantees a user cannot mutate is_verified or reassign ownership to another account.",
        },
      ],
      socratic_questions: [],
      primary_sources: [],
    },
    fallback_notebook_code: `import marimo

__generated_with = "0.11.0"
app = marimo.App(width="medium")


@app.cell
def _():
    import marimo as mo
    return (mo,)


@app.cell
def _(mo):
    tx_snapshot = mo.ui.slider(101, 106, value=104, label="Reader Snapshot (txid)")
    active_uid = mo.ui.dropdown(["alice", "bob", "anon"], value="alice", label="auth.uid()")
    mo.hstack([tx_snapshot, active_uid], gap=1.5)
    return active_uid, tx_snapshot


@app.cell
def _(active_uid, mo, tx_snapshot):
    tuples = [
        {"row": 1, "owner": "alice", "title": "Draft v1", "xmin": 100, "xmax": 103},
        {"row": 1, "owner": "alice", "title": "Published v2", "xmin": 103, "xmax": 999},
        {"row": 2, "owner": "bob", "title": "Bob's Notes", "xmin": 102, "xmax": 999},
    ]
    visible = [
        t for t in tuples
        if t["xmin"] <= tx_snapshot.value < t["xmax"]
        and t["owner"] == active_uid.value
    ]
    mo.md(f"### Visible Rows for \`{active_uid.value}\` at txid \`{tx_snapshot.value}\`\\n" + str(visible))
    return tuples, visible


if __name__ == "__main__":
    app.run()
`,
  },
  {
    id: "showcase-attention-sqrt-dk",
    author_id: "00000000-0000-0000-0000-000000000002",
    slug: "attention-sqrt-dk",
    title: "Why Attention Divides by sqrt(d_k) — And What Breaks Without It",
    description:
      "Drag d_k from 8 to 512 and watch unscaled dot-product variance explode, pushing Softmax into near-zero gradient saturation in real time.",
    mode: "app",
    tags: ["transformers", "attention", "ml", "deep-learning", "math", "softmax"],
    notebook_url: "/api/lessons/attention-sqrt-dk?format=py",
    wasm_url: null,
    audio_url: null,
    likes_count: 214,
    saves_count: 137,
    created_at: "2026-12-09T18:45:00.000Z",
    author: {
      id: "00000000-0000-0000-0000-000000000002",
      username: "tensor_pond",
      avatar_url: "https://avatars.githubusercontent.com/u/1024025?v=4",
      is_verified: true,
    },
    socratic_questions: [
      {
        id: "attn-q1",
        round: 1,
        prompt:
          "If components of q and k are independent with mean 0 and variance 1, what is the variance of the dot product q · k in dimension d_k?",
        kind: "choice",
        options: ["1", "sqrt(d_k)", "d_k", "d_k^2"],
        hint: "Sum of d_k independent product terms, each with variance 1.",
      },
      {
        id: "attn-q2",
        round: 1,
        prompt:
          "How confident are you predicting what happens to Softmax gradients when logits grow to ±30?",
        kind: "scale",
        scale_labels: ["Guessing", "Can derive the Jacobian"],
      },
      {
        id: "attn-q3",
        round: 2,
        prompt:
          "Why divide by sqrt(d_k) instead of d_k?",
        kind: "short_text",
        hint: "Remember Var(c * X) = c^2 * Var(X).",
      },
    ],
    primary_sources: [
      {
        title: "Attention Is All You Need (Section 3.2.1)",
        author_or_org: "Vaswani et al. (2017)",
        url: "https://arxiv.org/abs/1706.03762",
        note: "Original derivation of scaled dot-product attention and variance stability.",
      },
      {
        title: "PyTorch scaled_dot_product_attention Documentation",
        author_or_org: "PyTorch Contributors",
        url: "https://pytorch.org/docs/stable/generated/torch.nn.functional.scaled_dot_product_attention.html",
        note: "Modern FlashAttention & memory-efficient kernel interface.",
      },
    ],
    deck_json: {
      version: 1,
      title: "Why Attention Divides by sqrt(d_k)",
      mode: "app",
      duration_ms: 45000,
      cues: [
        { at_ms: 0, type: "slide", target: "0" },
        { at_ms: 7000, type: "set_value", target: "#dk-slider", value: 64 },
        { at_ms: 17000, type: "set_value", target: "#dk-slider", value: 512 },
        { at_ms: 25000, type: "highlight", target: "cell_2" },
        { at_ms: 34000, type: "click", target: "Enable 1/sqrt(d_k)" },
      ],
      captions: [
        {
          start_ms: 0,
          end_ms: 16000,
          text: "Each term q_i * k_i has variance 1. Summing d_k independent terms makes the dot product variance grow linearly with d_k.",
        },
        {
          start_ms: 16500,
          end_ms: 33000,
          text: "At d_k = 512 without scaling, standard deviation hits 22.6. Softmax collapses onto a single one-hot spike and its Jacobian vanishes.",
        },
        {
          start_ms: 33500,
          end_ms: 45000,
          text: "Dividing by sqrt(d_k) rescales variance right back to 1, restoring smooth probability mass and healthy backpropagation gradients.",
        },
      ],
      socratic_questions: [],
      primary_sources: [],
    },
    fallback_notebook_code: `import marimo

__generated_with = "0.11.0"
app = marimo.App(width="medium")


@app.cell
def _():
    import marimo as mo
    import numpy as np
    return mo, np


@app.cell
def _(mo):
    dk = mo.ui.slider(8, 512, step=8, value=64, label="Embedding dimension d_k")
    scaled = mo.ui.switch(value=True, label="Scale by 1 / sqrt(d_k)")
    mo.hstack([dk, scaled], gap=1.5)
    return dk, scaled


@app.cell
def _(dk, mo, np, scaled):
    rng = np.random.default_rng(7)
    q = rng.standard_normal(dk.value)
    K = rng.standard_normal((8, dk.value))
    logits = (K @ q) / (np.sqrt(dk.value) if scaled.value else 1.0)
    exps = np.exp(logits - logits.max())
    probs = exps / exps.sum()
    entropy = float(-(probs * np.log(probs + 1e-12)).sum())
    mo.md(f"**Max prob:** \`{probs.max():.4f}\` · **Entropy:** \`{entropy:.3f} nats\`")
    return K, entropy, exps, logits, probs, q, rng


if __name__ == "__main__":
    app.run()
`,
  },
  {
    id: "showcase-gimbal-lock-quaternions",
    author_id: "00000000-0000-0000-0000-000000000003",
    slug: "gimbal-lock-quaternions",
    title: "Gimbal Lock vs. Quaternions in 3D Space",
    description:
      "Pitch nested 3D gimbal rings to 90 degrees to watch yaw and roll collapse onto a single axis, then compare against smooth unit-quaternion SLERP.",
    mode: "slides",
    tags: ["3d-graphics", "robotics", "quaternions", "linear-algebra", "geometry"],
    notebook_url: "/api/lessons/gimbal-lock-quaternions?format=py",
    wasm_url: null,
    audio_url: null,
    likes_count: 173,
    saves_count: 118,
    created_at: "2026-12-08T21:10:00.000Z",
    author: {
      id: "00000000-0000-0000-0000-000000000003",
      username: "hamilton_slerp",
      avatar_url: "https://avatars.githubusercontent.com/u/583231?v=4",
      is_verified: true,
    },
    socratic_questions: [
      {
        id: "gimbal-q1",
        round: 1,
        prompt:
          "If yaw, pitch, and roll are controlled by three separate angles, can two rotation axes ever align and lose a degree of freedom?",
        kind: "choice",
        options: [
          "No — three numbers always span 3D rotations",
          "Yes — when the middle gimbal reaches ±90°, outer and inner axes align",
          "Only when all three angles equal 0°",
        ],
        hint: "Think about how nested physical rings carry the inner ring along with them.",
      },
      {
        id: "gimbal-q2",
        round: 2,
        prompt:
          "Why does SLERP interpolate along a great circle on the 4D unit hypersphere S³ instead of linearly averaging Euler angles?",
        kind: "short_text",
      },
    ],
    primary_sources: [
      {
        title: "On Quaternions; or on a new System of Imaginaries in Algebra",
        author_or_org: "William Rowan Hamilton (1843)",
        url: "https://www.maths.tcd.ie/pub/HistMath/People/Hamilton/OnQuat/",
        note: "Hamilton's original Broom Bridge discovery of i² = j² = k² = ijk = -1.",
      },
      {
        title: "Animating Rotation with Quaternion Curves (SIGGRAPH 1985)",
        author_or_org: "Ken Shoemake",
        url: "https://dl.acm.org/doi/10.1145/325334.325242",
        note: "Introduced SLERP to 3D computer graphics and robotics animation.",
      },
    ],
    deck_json: {
      version: 1,
      title: "Gimbal Lock vs. Quaternions in 3D Space",
      mode: "slides",
      duration_ms: 42000,
      cues: [
        { at_ms: 0, type: "slide", target: "0" },
        { at_ms: 10000, type: "set_value", target: "#pitch-deg", value: 90 },
        { at_ms: 21000, type: "highlight", target: "cell_1" },
        { at_ms: 30000, type: "slide", target: "2" },
      ],
      captions: [
        {
          start_ms: 0,
          end_ms: 13000,
          text: "Euler angles apply three sequential rotations. Because each ring carries the next, pitching the middle ring to 90 degrees aligns yaw with roll.",
        },
        {
          start_ms: 13500,
          end_ms: 29000,
          text: "Right here at pitch = 90°, turning yaw or roll spins the exact same world axis. You just lost a full degree of freedom.",
        },
        {
          start_ms: 29500,
          end_ms: 42000,
          text: "Unit quaternions encode axis-angle orientation directly on S³, so SLERP traces the shortest geodesic arc with zero gimbal singularities.",
        },
      ],
      socratic_questions: [],
      primary_sources: [],
    },
    fallback_notebook_code: `import marimo

__generated_with = "0.11.0"
app = marimo.App(width="medium")


@app.cell
def _():
    import marimo as mo
    import math
    return math, mo


@app.cell
def _(mo):
    pitch = mo.ui.slider(-90, 90, value=90, label="Pitch (deg)")
    yaw = mo.ui.slider(-180, 180, value=30, label="Yaw (deg)")
    roll = mo.ui.slider(-180, 180, value=15, label="Roll (deg)")
    mo.hstack([yaw, pitch, roll], gap=1.0)
    return pitch, roll, yaw


@app.cell
def _(math, mo, pitch, roll, yaw):
    locked = abs(abs(pitch.value) - 90) < 1e-6
    status = "GIMBAL LOCKED (Yaw and Roll coplanar)" if locked else "3 Degrees of Freedom"
    mo.md(f"**Status:** {status} · cos(pitch) = \`{math.cos(math.radians(pitch.value)):.4f}\`")
    return locked, status


if __name__ == "__main__":
    app.run()
`,
  },
  {
    id: "showcase-pid-controllers",
    author_id: "00000000-0000-0000-0000-000000000004",
    slug: "pid-controllers",
    title: "PID Controllers: Taming Overshoot & Ringing",
    description:
      "Tune Kp, Ki, and Kd live on a simulated quadcopter altitude loop to see why proportional gain oscillates and how derivative damping stabilizes settling time.",
    mode: "notebook",
    tags: ["control-theory", "pid", "robotics", "hardware", "differential-equations"],
    notebook_url: "/api/lessons/pid-controllers?format=py",
    wasm_url: null,
    audio_url: null,
    likes_count: 131,
    saves_count: 89,
    created_at: "2026-12-08T10:30:00.000Z",
    author: {
      id: "00000000-0000-0000-0000-000000000004",
      username: "damped_loop",
      avatar_url: "https://avatars.githubusercontent.com/u/9919?v=4",
      is_verified: false,
    },
    socratic_questions: [
      {
        id: "pid-q1",
        round: 1,
        prompt:
          "If proportional control always pushes in the direction of the target, why does high Kp make a physical system overshoot and ring?",
        kind: "choice",
        options: [
          "Momentum carries the system past the setpoint when error hits zero",
          "Proportional control ignores the sign of the error",
          "Gravity reverses above the setpoint",
        ],
        hint: "What is the velocity of the drone the exact instant error reaches 0?",
      },
      {
        id: "pid-q2",
        round: 2,
        prompt:
          "Which term eliminates persistent steady-state offset under constant wind or payload weight?",
        kind: "choice",
        options: ["Proportional (Kp)", "Integral (Ki)", "Derivative (Kd)"],
      },
    ],
    primary_sources: [
      {
        title: "Directional Stability of Automatically Steered Bodies",
        author_or_org: "Nicolas Minorsky (1922)",
        url: "https://onlinelibrary.wiley.com/doi/abs/10.1111/j.1559-3584.1922.tb04958.x",
        note: "First formal mathematical formulation of three-term PID control for ship steering.",
      },
      {
        title: "Feedback Systems: An Introduction for Scientists and Engineers",
        author_or_org: "Karl Johan Åström & Richard M. Murray",
        url: "https://www.cds.caltech.edu/~murray/amwiki/",
        note: "Open-access textbook covering PID stability, windup, and phase margin.",
      },
    ],
    deck_json: {
      version: 1,
      title: "PID Controllers: Taming Overshoot & Ringing",
      mode: "notebook",
      duration_ms: 40000,
      cues: [
        { at_ms: 0, type: "slide", target: "0" },
        { at_ms: 9000, type: "set_value", target: "#kp-slider", value: 4.5 },
        { at_ms: 20000, type: "set_value", target: "#kd-slider", value: 2.2 },
        { at_ms: 31000, type: "set_value", target: "#ki-slider", value: 0.6 },
      ],
      captions: [
        {
          start_ms: 0,
          end_ms: 14000,
          text: "With pure proportional gain Kp = 4.5, thrust only stops when error hits zero — right when upward velocity is at its peak.",
        },
        {
          start_ms: 14500,
          end_ms: 28000,
          text: "Dialing in derivative gain Kd adds virtual friction proportional to velocity, braking smoothly before the target altitude.",
        },
        {
          start_ms: 28500,
          end_ms: 40000,
          text: "Finally, a modest integral term Ki cancels constant gravity droop without introducing integrator windup.",
        },
      ],
      socratic_questions: [],
      primary_sources: [],
    },
    fallback_notebook_code: `import marimo

__generated_with = "0.11.0"
app = marimo.App(width="medium")


@app.cell
def _():
    import marimo as mo
    return (mo,)


@app.cell
def _(mo):
    kp = mo.ui.slider(0.0, 6.0, step=0.1, value=2.4, label="Kp")
    ki = mo.ui.slider(0.0, 2.0, step=0.1, value=0.5, label="Ki")
    kd = mo.ui.slider(0.0, 4.0, step=0.1, value=1.8, label="Kd")
    mo.hstack([kp, ki, kd], gap=1.0)
    return kd, ki, kp


@app.cell
def _(kd, ki, kp, mo):
    y, v, integral, dt = 0.0, 0.0, 0.0, 0.05
    peak = 0.0
    for _ in range(120):
        err = 1.0 - y
        integral += err * dt
        u = kp.value * err + ki.value * integral - kd.value * v
        v += (u - 0.15 * v) * dt
        y += v * dt
        peak = max(peak, y)
    mo.md(f"**Peak altitude:** \`{peak:.3f}\` · **Final altitude:** \`{y:.3f}\`")
    return dt, err, integral, peak, u, v, y


if __name__ == "__main__":
    app.run()
`,
  },
];

export function getShowcaseLessonBySlug(slug: string): LessonRecord | undefined {
  return SHOWCASE_LESSONS.find((l) => l.slug === slug);
}

export function searchShowcaseLessons(params: {
  query?: string;
  mode?: string | null;
  verifiedOnly?: boolean;
}): LessonRecord[] {
  const q = (params.query || "").trim().toLowerCase();
  const tokens = q.split(/[^a-z0-9_]+/).filter((t) => t.length > 1);

  return SHOWCASE_LESSONS.filter((lesson) => {
    if (params.mode && params.mode !== "all" && lesson.mode !== params.mode) {
      return false;
    }
    if (params.verifiedOnly && !lesson.author?.is_verified) {
      return false;
    }
    return true;
  })
    .map((lesson) => {
      if (tokens.length === 0) {
        return { ...lesson };
      }
      const haystack = [
        lesson.title,
        lesson.description,
        lesson.slug,
        ...lesson.tags,
        ...lesson.socratic_questions.map((sq) => sq.prompt),
      ]
        .join(" ")
        .toLowerCase();

      let hits = 0;
      for (const token of tokens) {
        if (haystack.includes(token)) hits += 1;
      }
      const similarity = hits > 0 ? Math.min(0.96, 0.58 + (hits / tokens.length) * 0.36) : 0;
      return { ...lesson, similarity };
    })
    .filter((lesson) => (tokens.length === 0 ? true : (lesson.similarity ?? 0) > 0))
    .sort((a, b) => (b.similarity ?? 0) - (a.similarity ?? 0) || b.likes_count - a.likes_count);
}
