import marimo

__generated_with = "0.11.0"
app = marimo.App(width="medium")


@app.cell
def _():
    import math
    import marimo as mo
    return math, mo


@app.cell
def _(mo):
    mo.md(
        r"""
        # Why Attention Divides by `sqrt(d_k)` — And What Breaks Without It

        If query and key coordinates are independent with zero mean and unit variance,
        their dot product $q \cdot k = \sum_{i=1}^{d_k} q_i k_i$ has variance **$d_k$** and standard
        deviation **$\sqrt{d_k}$**. Without dividing by $\sqrt{d_k}$, large key dimensions push
        Softmax straight into saturation where gradients vanish to zero.
        """
    )
    return


@app.cell
def _(mo):
    dk_slider = mo.ui.slider(
        start=8,
        stop=512,
        step=8,
        value=64,
        label="Key Dimension d_k",
    )
    use_scaling = mo.ui.switch(
        value=True,
        label="Apply 1 / sqrt(d_k) Scaling",
    )
    mo.vstack(
        [
            mo.md("## 1. Live Q · K Tensor & Softmax Saturation Lab"),
            mo.hstack([dk_slider, use_scaling], justify="start", gap=1.5),
        ]
    )
    return dk_slider, use_scaling


@app.cell
def _(dk_slider, math, mo, use_scaling):
    _dk = int(dk_slider.value)
    _scaled = bool(use_scaling.value)

    # Unit-variance base draws for 5 candidate key tokens (representing standardized q . k / sqrt(d_k))
    _tokens = ["The", "cat", "sat", "on", "mat"]
    _z_unit = [1.45, 0.35, -0.40, 0.92, -0.88]

    _scale_factor = 1.0 if _scaled else math.sqrt(_dk)
    _logits = [z * _scale_factor for z in _z_unit]

    _max_logit = max(_logits)
    _exps = [math.exp(max(min(x - _max_logit, 60.0), -60.0)) for x in _logits]
    _sum_exp = sum(_exps)
    _probs = [e / _sum_exp for e in _exps]

    # Softmax peak self-gradient: dp_max / dz_max = p_max * (1 - p_max)
    _p_max = max(_probs)
    _grad_peak = _p_max * (1.0 - _p_max)
    _entropy = -sum(p * math.log(max(p, 1e-15)) for p in _probs)
    _variance = 1.0 if _scaled else float(_dk)

    # Isometric Q/K tensor depth scales smoothly with log2(d_k)
    _depth = int(26 + (math.log2(_dk) - 3.0) * 16)
    _bar_svg = []
    for _idx, (_tok, _p, _lg) in enumerate(zip(_tokens, _probs, _logits)):
        _y = 46 + _idx * 34
        _w = max(2, int(_p * 195))
        _fill = "var(--sm-accent, #34d399)" if _idx == 0 else "#6366f1"
        _bar_svg.append(
            f'<text x="330" y="{_y + 14}" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="11">{_tok}</text>'
            f'<rect x="372" y="{_y}" width="195" height="20" rx="4" fill="var(--sm-border, #1e2d3b)" fill-opacity="0.45" />'
            f'<rect x="372" y="{_y}" width="{_w}" height="20" rx="4" fill="{_fill}" />'
            f'<text x="575" y="{_y + 14}" fill="var(--sm-text, #edf4f7)" font-family="monospace" font-size="11">{_p:.3f}</text>'
        )

    _grad_color = "#fbbf24" if _grad_peak < 0.02 else "var(--sm-accent, #34d399)"
    _status_txt = "GRADIENT COLLAPSED" if _grad_peak < 0.01 else ("SHARP" if _grad_peak < 0.08 else "HEALTHY GRADIENT")

    _svg = f"""
    <svg viewBox="0 0 640 240" width="100%" role="img" aria-label="3D isometric Q K tensor and softmax bar chart">
      <!-- 3D Isometric Q/K Tensor Block -->
      <text x="145" y="24" text-anchor="middle" fill="var(--sm-text, #edf4f7)" font-family="monospace" font-size="12" font-weight="600">
        Q · Kᵀ Tensor (d_k = {_dk})
      </text>
      <!-- Top face -->
      <polygon points="56,92 {56 + _depth},{92 - int(_depth * 0.45)} {156 + _depth},{92 - int(_depth * 0.45)} 156,92"
        fill="#6366f1" fill-opacity="0.28" stroke="#6366f1" stroke-width="1.6" />
      <!-- Front face -->
      <rect x="56" y="92" width="100" height="82"
        fill="var(--sm-accent, #34d399)" fill-opacity="0.18" stroke="var(--sm-accent, #34d399)" stroke-width="1.6" />
      <!-- Right side face -->
      <polygon points="156,92 {156 + _depth},{92 - int(_depth * 0.45)} {156 + _depth},{174 - int(_depth * 0.45)} 156,174"
        fill="#fbbf24" fill-opacity="0.22" stroke="#fbbf24" stroke-width="1.6" />

      <text x="106" y="130" text-anchor="middle" fill="var(--sm-text, #edf4f7)" font-family="monospace" font-size="11">Var(z)</text>
      <text x="106" y="148" text-anchor="middle" fill="var(--sm-accent, #34d399)" font-family="monospace" font-size="14" font-weight="700">{_variance:.1f}</text>
      <text x="145" y="205" text-anchor="middle" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="11">
        Divisor: {'√d_k = ' + f'{math.sqrt(_dk):.2f}' if _scaled else '1.00 (UNSCALED)'}
      </text>

      <!-- Softmax Distribution Bars -->
      <text x="468" y="24" text-anchor="middle" fill="var(--sm-text, #edf4f7)" font-family="monospace" font-size="12" font-weight="600">
        Softmax Attention Weights
      </text>
      {''.join(_bar_svg)}

      <!-- Gradient Health Pill -->
      <rect x="330" y="212" width="295" height="22" rx="5"
        fill="var(--sm-surface, #111a23)" stroke="{_grad_color}" stroke-width="1.2" />
      <text x="478" y="227" text-anchor="middle" fill="{_grad_color}" font-family="monospace" font-size="11" font-weight="600">
        ∂p/∂z = {_grad_peak:.2e} · H = {_entropy:.2f} · {_status_txt}
      </text>
    </svg>
    """
    mo.Html(_svg)
    return


@app.cell
def _(dk_slider, math, mo):
    _cur_dk = int(dk_slider.value)
    _z_ref = [1.45, 0.35, -0.40, 0.92, -0.88]

    def _peak_grad(dk_val, scaled):
        _s = 1.0 if scaled else math.sqrt(dk_val)
        _lg = [z * _s for z in _z_ref]
        _m = max(_lg)
        _ex = [math.exp(max(min(x - _m, 60.0), -60.0)) for x in _lg]
        _p = max(_ex) / sum(_ex)
        return _p * (1.0 - _p)

    _dims = list(range(8, 520, 16))
    _pts_scaled = []
    _pts_unscaled = []
    for _d in _dims:
        _x = 56 + (_d - 8) / (512 - 8) * 540
        _gs = _peak_grad(_d, True)
        _gu = _peak_grad(_d, False)
        _ys = 162 - (_gs / 0.25) * 124
        _yu = 162 - (_gu / 0.25) * 124
        _pts_scaled.append(f"{_x:.1f},{_ys:.1f}")
        _pts_unscaled.append(f"{_x:.1f},{_yu:.1f}")

    _cur_x = 56 + (_cur_dk - 8) / (512 - 8) * 540
    _cur_yu = 162 - (_peak_grad(_cur_dk, False) / 0.25) * 124
    _cur_ys = 162 - (_peak_grad(_cur_dk, True) / 0.25) * 124

    _curve_svg = f"""
    <svg viewBox="0 0 640 198" width="100%" role="img" aria-label="Gradient norm collapse curve across d_k">
      <line x1="56" y1="162" x2="604" y2="162" stroke="var(--sm-border, #1e2d3b)" stroke-width="1.5" />
      <line x1="56" y1="30" x2="56" y2="162" stroke="var(--sm-border, #1e2d3b)" stroke-width="1.5" />

      <polyline fill="none" stroke="var(--sm-accent, #34d399)" stroke-width="2.5" points="{' '.join(_pts_scaled)}" />
      <polyline fill="none" stroke="#fbbf24" stroke-width="2.5" stroke-dasharray="6,4" points="{' '.join(_pts_unscaled)}" />

      <!-- Current d_k vertical marker -->
      <line x1="{_cur_x:.1f}" y1="32" x2="{_cur_x:.1f}" y2="162" stroke="#6366f1" stroke-width="1.2" stroke-dasharray="3,3" />
      <circle cx="{_cur_x:.1f}" cy="{_cur_ys:.1f}" r="4.5" fill="var(--sm-accent, #34d399)" />
      <circle cx="{_cur_x:.1f}" cy="{_cur_yu:.1f}" r="4.5" fill="#fbbf24" />

      <text x="58" y="22" fill="var(--sm-text, #edf4f7)" font-family="monospace" font-size="11" font-weight="600">
        Peak Softmax Gradient ∂p/∂z vs. Key Dimension d_k
      </text>
      <text x="412" y="22" fill="var(--sm-accent, #34d399)" font-family="monospace" font-size="10">━ Scaled (1/√d_k)</text>
      <text x="524" y="22" fill="#fbbf24" font-family="monospace" font-size="10">┅ Unscaled</text>
      <text x="56" y="182" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="10">d_k = 8</text>
      <text x="308" y="182" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="10">d_k = 256</text>
      <text x="560" y="182" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="10">d_k = 512</text>
    </svg>
    """
    mo.vstack(
        [
            mo.md("## 2. Gradient Collapse Curve Across Dimension `d_k`"),
            mo.Html(_curve_svg),
        ]
    )
    return


@app.cell
def _(mo):
    mo.md(
        """
        ## Primary Sources

        1. **Attention Is All You Need** — Ashish Vaswani et al. (2017), *NeurIPS*, Section 3.2.1 (Scaled Dot-Product Attention) · [arxiv.org/abs/1706.03762](https://arxiv.org/abs/1706.03762)
        2. **PyTorch `scaled_dot_product_attention` Documentation** — PyTorch Core Team · [pytorch.org/docs/stable/generated/torch.nn.functional.scaled_dot_product_attention.html](https://pytorch.org/docs/stable/generated/torch.nn.functional.scaled_dot_product_attention.html)
        3. **Neural Machine Translation by Jointly Learning to Align and Translate** — Dzmitry Bahdanau, Kyunghyun Cho, Yoshua Bengio (2015), *ICLR* · [arxiv.org/abs/1409.0473](https://arxiv.org/abs/1409.0473)
        """
    )
    return


if __name__ == "__main__":
    app.run()
