# 9 Showcase Lesson Topics (≤ 20 Slides Each)

Designed to flex every strength of **Socratic Marimo Studio**: adaptive Socratic intuition checks, 3D isometric visuals, live timed widget orchestration, clean readable Python cells, and real **Primary Sources** at the end.

> **Recommended 3–4 for the Codex + Supabase Hackathon Demo:**
> Start with **#1 (Postgres RLS & MVCC)** for the Supabase flex, **#2 (Attention `1/√d_k`)** for the AI crowd, and **#4 (Gimbal Lock)** or **#5 (PID Controllers)** for an unmistakable visual/interactive wow moment.

---

### 1. Databases & Security *(Supabase Flex)*
- **Title:** How Postgres Row-Level Security & MVCC Actually Work *(12 slides)*
- **Socratic Hook:** *"If User A updates a row while User B is reading it, does User B wait for a lock?"*
- **Visual / App Orchestration:** **3D isometric stacked snapshot layers** showing tuple `xmin`/`xmax` visibility + interactive RLS policy simulator (`auth.uid() = author_id`) where timed voiceover flips policies and runs test queries live.
- **Primary Sources:** PostgreSQL Official Docs (MVCC & Row Security Policies), Stonebraker & Rowe (1986) *The Design of Postgres*, Supabase RLS Architecture Docs.

---

### 2. AI / Machine Learning
- **Title:** Why Attention Divides by `sqrt(d_k)` — And What Breaks Without It *(14 slides)*
- **Socratic Hook:** *"If you double vector dimension `d_k`, what happens to the variance of the dot product `q · k`?"*
- **Visual / App Orchestration:** **3D isometric Q/K/V tensor block** + interactive `d_k` slider (`8 → 512`) where timed narration removes the scaling factor and watches Softmax saturate and gradients collapse to zero in real time.
- **Primary Sources:** Vaswani et al. (2017) *Attention Is All You Need* (Section 3.2.1), PyTorch `scaled_dot_product_attention` Docs.

---

### 3. Quant Finance *(Jane Street Nod)*
- **Title:** The Kelly Criterion: Why Optimal Betting Feels Terrifying *(13 slides)*
- **Socratic Hook:** *"You have a 60% edge on even-money coin flips. Should you bet 20%, 50%, or 100% of your bankroll?"*
- **Visual / App Orchestration:** Interactive Monte Carlo log-wealth paths + bet-fraction slider where timed voiceover pushes past `2f*` and shows median wealth crashing toward \$0 despite positive expected value.
- **Primary Sources:** J.L. Kelly Jr. (1956) *A New Interpretation of Information Rate* (Bell System Technical Journal), Edward O. Thorp (2006) *The Kelly Criterion in Blackjack, Sports Betting, and the Stock Market*.

---

### 4. 3D Graphics & Robotics
- **Title:** Gimbal Lock vs. Quaternions in 3D Space *(15 slides)*
- **Socratic Hook:** *"If yaw, pitch, and roll are controlled independently, can two axes ever collapse into the exact same rotation?"*
- **Visual / App Orchestration:** **Interactive 3D isometric nested gimbal rings** (SVG/Three.js) where voiceover drags Pitch to `90°` and clicks Yaw & Roll buttons to prove they spin the identical axis—then switches to smooth Quaternion SLERP.
- **Primary Sources:** William Rowan Hamilton (1843) *On Quaternions*, Ken Shoemake (1985) *Animating Rotation with Quaternion Curves* (SIGGRAPH).

---

### 5. Control Theory / Hardware
- **Title:** PID Controllers: Taming Overshoot & Ringing *(14 slides)*
- **Socratic Hook:** *"If proportional error always pushes toward the target, why does high `Kp` make the system oscillate forever?"*
- **Visual / App Orchestration:** Live interactive altitude response curve + **3D isometric quadcopter tilt graphic** where timed cues dial `Kp`, `Ki`, and `Kd` sliders one by one to calm a wild oscillation.
- **Primary Sources:** Nicolas Minorsky (1922) *Directional Stability of Automatically Steered Bodies*, Karl Johan Åström & Richard M. Murray *Feedback Systems: An Introduction for Scientists and Engineers*.

---

### 6. DSP & Music Theory
- **Title:** Fourier Series: Building Any Wave from Spinning Circles *(16 slides)*
- **Socratic Hook:** *"How can smooth, infinitely curved sine waves add up to a razor-sharp square wave corner?"*
- **Visual / App Orchestration:** Animated epicycle circles tracing a square/sawtooth wave + harmonic count slider (`N = 1 → 25`) + tiny **Web Audio API** tone toggle (`mo.Html`) so the pupil can *hear* Gibbs ringing.
- **Primary Sources:** Joseph Fourier (1822) *Théorie analytique de la chaleur*, Julius O. Smith III *Mathematics of the Discrete Fourier Transform* (Stanford CCRMA).

---

### 7. Economics & Game Theory
- **Title:** Second-Price (Vickrey) Auctions: Why Lying Always Hurts You *(12 slides)*
- **Socratic Hook:** *"In a sealed-bid auction where the winner pays the second-highest bid, should you bid slightly below your true valuation?"*
- **Visual / App Orchestration:** **3D isometric bid-stack bars** + interactive payoff simulator where timed clicks walk through "Underbid" and "Overbid" cases to prove truthful bidding weakly dominates every alternative.
- **Primary Sources:** William Vickrey (1961) *Counterspeculation, Auctions, and Competitive Sealed Tenders* (Journal of Finance), Paul Milgrom (2004) *Putting Auction Theory to Work*.

---

### 8. Epidemiology & Complex Systems
- **Title:** SIR Dynamics: Why Flattening the Curve Changes the Final Total *(13 slides)*
- **Socratic Hook:** *"If you slow transmission without changing total contacts, does the exact same fraction of the population still get infected?"*
- **Visual / App Orchestration:** Interactive phase-plane + **3D isometric contact grid** (`S`/`I`/`R` nodes) with a live `R₀` slider showing epidemic overshoot past the herd immunity threshold.
- **Primary Sources:** W.O. Kermack & A.G. McKendrick (1927) *A Contribution to the Mathematical Theory of Epidemics* (Proc. R. Soc. A), Roy M. Anderson & Robert M. May *Infectious Diseases of Humans*.

---

### 9. Cryptography & Security
- **Title:** Diffie-Hellman: Mixing Secrets in Plain Sight *(14 slides)*
- **Socratic Hook:** *"If an eavesdropper sees every message exchanged between Alice and Bob, how can they still agree on a secret key?"*
- **Visual / App Orchestration:** **3D isometric modular clock ring** + interactive `g^a mod p` explorer where timed clicks reveal what Eve sees vs. why inverting discrete logs explodes as prime size grows.
- **Primary Sources:** Whitfield Diffie & Martin E. Hellman (1976) *New Directions in Cryptography* (IEEE Transactions on Information Theory), IETF RFC 3526 (*More Modular Exponential Diffie-Hellman Groups*).
