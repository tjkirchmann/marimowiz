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
        """
        # PID Controllers: Taming Overshoot & Ringing

        Proportional gain **$K_p$** pulls a quadcopter toward its target altitude —
        but inertia carries it straight past the target. Add **Derivative damping ($K_d$)**
        to brake before arrival, and **Integral action ($K_i$)** to cancel steady downward wind.
        """
    )
    return


@app.cell
def _(mo):
    kp_slider = mo.ui.slider(start=0.0, stop=12.0, step=0.5, value=6.0, label="Proportional Kp")
    ki_slider = mo.ui.slider(start=0.0, stop=4.0, step=0.2, value=0.0, label="Integral Ki")
    kd_slider = mo.ui.slider(start=0.0, stop=6.0, step=0.2, value=0.0, label="Derivative Kd")
    wind_load = mo.ui.switch(value=True, label="Steady Downward Wind Load")
    mo.vstack(
        [
            mo.hstack([kp_slider, ki_slider, kd_slider], justify="start", gap=1.0),
            wind_load,
        ]
    )
    return kd_slider, ki_slider, kp_slider, wind_load


@app.cell
def _(kd_slider, ki_slider, kp_slider, math, mo, wind_load):
    _kp = float(kp_slider.value)
    _ki = float(ki_slider.value)
    _kd = float(kd_slider.value)
    _wind = 1.2 if wind_load.value else 0.0

    # Simulate 2nd-order quadcopter vertical dynamics: m*a = u - c*v - wind
    _setpoint = 1.0
    _dt = 0.02
    _steps = 400  # 8.0 seconds
    _y = 0.0
    _v = 0.0
    _integral = 0.0
    _drag = 0.35

    _traj = []
    for _step in range(_steps + 1):
        _t = _step * _dt
        _err = _setpoint - _y
        _integral = max(min(_integral + _err * _dt, 10.0), -10.0)
        _u = _kp * _err + _ki * _integral - _kd * _v
        _a = _u - _drag * _v - _wind
        _traj.append((_t, _y, _v, _u))
        _v += _a * _dt
        _y += _v * _dt

    _peak = max(p[1] for p in _traj)
    _overshoot = max(0.0, (_peak - _setpoint) * 100.0)
    _final_y = _traj[-1][1]
    _ss_err = (_setpoint - _final_y) * 100.0

    # Map trajectory onto SVG chart (x: 42..410, y: 205..28 for altitude -0.2..1.8)
    _pts = []
    for _t, _alt, _, _ in _traj[::2]:
        _px = 42.0 + (_t / 8.0) * 368.0
        _clamped = max(min(_alt, 1.85), -0.25)
        _py = 205.0 - ((_clamped + 0.25) / 2.10) * 176.0
        _pts.append(f"{_px:.1f},{_py:.1f}")

    _sp_y = 205.0 - ((1.0 + 0.25) / 2.10) * 176.0
    _drone_y = 205.0 - ((max(min(_final_y, 1.75), -0.15) + 0.25) / 2.10) * 176.0
    _tilt = max(min((_traj[60][2]) * 9.0, 18.0), -18.0)

    if _overshoot > 25.0 and _kd < 1.0:
        _regime = "UNDERDAMPED RINGING — raise Kd to add braking"
        _r_col = "#fbbf24"
    elif abs(_ss_err) > 6.0 and _ki < 0.2:
        _regime = "STEADY-STATE DROOP — raise Ki to cancel wind"
        _r_col = "#f87171"
    elif _kp == 0.0 and _ki == 0.0:
        _regime = "NO CONTROL AUTHORITY — raise Kp"
        _r_col = "#f87171"
    else:
        _regime = "CRITICALLY DAMPED — clean lock onto setpoint"
        _r_col = "var(--sm-accent, #34d399)"

    _svg = f"""
    <svg viewBox="0 0 640 245" width="100%" role="img" aria-label="PID step response curve and 3D isometric quadcopter">
      <!-- Response Chart Axes -->
      <line x1="42" y1="205" x2="414" y2="205" stroke="var(--sm-border, #1e2d3b)" stroke-width="1.5" />
      <line x1="42" y1="28" x2="42" y2="205" stroke="var(--sm-border, #1e2d3b)" stroke-width="1.5" />

      <!-- Target Setpoint Line (y = 1.0m) -->
      <line x1="42" y1="{_sp_y:.1f}" x2="414" y2="{_sp_y:.1f}" stroke="#6366f1" stroke-width="1.4" stroke-dasharray="5,4" />
      <text x="48" y="{_sp_y - 5:.1f}" fill="#6366f1" font-family="monospace" font-size="10">Target = 1.0m</text>

      <!-- Trajectory Curve -->
      <polyline fill="none" stroke="var(--sm-accent, #34d399)" stroke-width="2.5" points="{' '.join(_pts)}" />
      <text x="42" y="18" fill="var(--sm-text, #edf4f7)" font-family="monospace" font-size="11.5" font-weight="600">
        Altitude Step Response y(t) · 0 → 8s
      </text>
      <text x="380" y="222" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="10">t = 8s</text>

      <!-- 3D Isometric Quadcopter Frame (Right Panel) -->
      <rect x="436" y="24" width="188" height="184" rx="10"
        fill="var(--sm-surface, #111a23)" stroke="var(--sm-border, #1e2d3b)" stroke-width="1.5" />
      <!-- Target altitude plane -->
      <polygon points="462,{_sp_y:.1f} 530,{_sp_y - 12:.1f} 598,{_sp_y:.1f} 530,{_sp_y + 12:.1f}"
        fill="#6366f1" fill-opacity="0.14" stroke="#6366f1" stroke-width="1" stroke-dasharray="3,3" />

      <!-- Isometric Quadcopter -->
      <g transform="translate(530, {_drone_y:.1f}) rotate({_tilt:.1f})">
        <line x1="-32" y1="-10" x2="32" y2="10" stroke="var(--sm-text, #edf4f7)" stroke-width="2.4" />
        <line x1="-32" y1="10" x2="32" y2="-10" stroke="var(--sm-text, #edf4f7)" stroke-width="2.4" />
        <ellipse cx="-32" cy="-10" rx="14" ry="5" fill="var(--sm-accent, #34d399)" fill-opacity="0.35" stroke="var(--sm-accent, #34d399)" />
        <ellipse cx="32" cy="10" rx="14" ry="5" fill="var(--sm-accent, #34d399)" fill-opacity="0.35" stroke="var(--sm-accent, #34d399)" />
        <ellipse cx="-32" cy="10" rx="14" ry="5" fill="#fbbf24" fill-opacity="0.30" stroke="#fbbf24" />
        <ellipse cx="32" cy="-10" rx="14" ry="5" fill="#fbbf24" fill-opacity="0.30" stroke="#fbbf24" />
        <polygon points="0,-7 12,0 0,7 -12,0" fill="var(--sm-text, #edf4f7)" />
      </g>

      <text x="530" y="196" text-anchor="middle" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="10">
        Overshoot {_overshoot:.1f}% · Error {_ss_err:+.1f}%
      </text>

      <!-- Diagnosis Strip -->
      <rect x="42" y="218" width="582" height="22" rx="5"
        fill="var(--sm-surface, #111a23)" stroke="{_r_col}" stroke-width="1.2" />
      <text x="333" y="233" text-anchor="middle" fill="{_r_col}" font-family="monospace" font-size="11" font-weight="600">
        {_regime}
      </text>
    </svg>
    """
    mo.Html(_svg)
    return


@app.cell
def _(kd_slider, ki_slider, kp_slider, mo):
    mo.md(
        f"""
        **Control Law:**

        $$u(t) = {kp_slider.value:.1f}\\,e(t) + {ki_slider.value:.1f}\\int_0^t e(\\tau)\\,d\\tau + {kd_slider.value:.1f}\\,\\frac{{de(t)}}{{dt}}$$

        - **Proportional ($K_p$):** Stiffness of the spring pulling toward the target.
        - **Derivative ($K_d$):** Velocity-dependent friction that damps overshoot before arrival.
        - **Integral ($K_i$):** Accumulates persistent offset until constant loads like wind are eliminated.
        """
    )
    return


@app.cell
def _(mo):
    mo.md(
        """
        ## Primary Sources

        1. **Directional Stability of Automatically Steered Bodies** — Nicolas Minorsky (1922), *Journal of the American Society for Naval Engineers*, Vol. 34, pp. 280–309 · [onlinelibrary.wiley.com/doi/10.1111/j.1559-3584.1922.tb04958.x](https://onlinelibrary.wiley.com/doi/10.1111/j.1559-3584.1922.tb04958.x)
        2. **Feedback Systems: An Introduction for Scientists and Engineers** — Karl Johan Åström & Richard M. Murray (2021), *Princeton University Press*, Chapter 11 (PID Control) · [fbswiki.org/wiki/index.php/Main_Page](https://www.cds.caltech.edu/~murray/amwiki/index.php/Main_Page)
        """
    )
    return


if __name__ == "__main__":
    app.run()
