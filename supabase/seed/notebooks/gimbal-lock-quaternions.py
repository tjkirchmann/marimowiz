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
        # Gimbal Lock vs. Quaternions in 3D Space

        Euler angles stack three mechanical rings: **Yaw → Pitch → Roll**.
        Drag Pitch to **90°** below and watch the inner Roll ring rotate directly onto the
        outer Yaw ring — collapsing 3 degrees of freedom down to 2.
        """
    )
    return


@app.cell
def _(mo):
    yaw_slider = mo.ui.slider(start=-180, stop=180, step=5, value=25, label="Yaw (Z deg)")
    pitch_slider = mo.ui.slider(start=-90, stop=90, step=5, value=20, label="Pitch (Y deg)")
    roll_slider = mo.ui.slider(start=-180, stop=180, step=5, value=15, label="Roll (X deg)")
    rot_mode = mo.ui.radio(
        options=["Euler (Z-Y-X Gimbals)", "Quaternion SLERP"],
        value="Euler (Z-Y-X Gimbals)",
        label="Rotation Engine",
    )
    mo.vstack(
        [
            mo.hstack([yaw_slider, pitch_slider, roll_slider], justify="start", gap=1.0),
            rot_mode,
        ]
    )
    return pitch_slider, roll_slider, rot_mode, yaw_slider


@app.cell
def _(math, mo, pitch_slider, roll_slider, rot_mode, yaw_slider):
    _yaw = math.radians(float(yaw_slider.value))
    _pitch = math.radians(float(pitch_slider.value))
    _roll = math.radians(float(roll_slider.value))

    def _rot_z(v, a):
        c, s = math.cos(a), math.sin(a)
        return (c * v[0] - s * v[1], s * v[0] + c * v[1], v[2])

    def _rot_y(v, a):
        c, s = math.cos(a), math.sin(a)
        return (c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2])

    def _rot_x(v, a):
        c, s = math.cos(a), math.sin(a)
        return (v[0], c * v[1] - s * v[2], s * v[1] + c * v[2])

    # Isometric orthographic projection onto 2D SVG canvas
    def _iso(v, cx=205.0, cy=142.0, scale=96.0):
        px = cx + (v[0] - v[1]) * 0.866025 * scale
        py = cy + (v[0] + v[1]) * 0.42 * scale - v[2] * scale
        return (px, py)

    def _ring_path(radius, plane, transform_fn):
        pts = []
        for k in range(49):
            th = (k / 48.0) * 2.0 * math.pi
            if plane == "xy":
                p = (radius * math.cos(th), radius * math.sin(th), 0.0)
            elif plane == "xz":
                p = (radius * math.cos(th), 0.0, radius * math.sin(th))
            else:
                p = (0.0, radius * math.cos(th), radius * math.sin(th))
            p_rot = transform_fn(p)
            x2, y2 = _iso(p_rot)
            pts.append(f"{x2:.1f},{y2:.1f}")
        return " ".join(pts)

    # Nested gimbal frames: outer Yaw -> middle Pitch -> inner Roll
    _outer = _ring_path(1.02, "xy", lambda v: _rot_z(v, _yaw))
    _middle = _ring_path(0.82, "xz", lambda v: _rot_z(_rot_y(v, _pitch), _yaw))
    _inner = _ring_path(0.62, "yz", lambda v: _rot_z(_rot_y(_rot_x(v, _roll), _pitch), _yaw))

    # Nose arrow along local +X axis after full rotation
    _nose_tip = _iso(_rot_z(_rot_y(_rot_x((0.58, 0.0, 0.0), _roll), _pitch), _yaw))
    _wing_l = _iso(_rot_z(_rot_y(_rot_x((-0.24, 0.34, 0.0), _roll), _pitch), _yaw))
    _wing_r = _iso(_rot_z(_rot_y(_rot_x((-0.24, -0.34, 0.0), _roll), _pitch), _yaw))

    # Alignment between world Yaw axis (0,0,1) and rotated Roll axis Rz(y)*Ry(p)*(1,0,0)
    _roll_axis_world = _rot_z(_rot_y((1.0, 0.0, 0.0), _pitch), _yaw)
    _alignment = abs(_roll_axis_world[2])  # equals |sin(pitch)|
    _locked = _alignment >= 0.985 and rot_mode.value == "Euler (Z-Y-X Gimbals)"

    # Equivalent unit quaternion (Z-Y-X intrinsic)
    _cy, _sy = math.cos(_yaw * 0.5), math.sin(_yaw * 0.5)
    _cp, _sp = math.cos(_pitch * 0.5), math.sin(_pitch * 0.5)
    _cr, _sr = math.cos(_roll * 0.5), math.sin(_roll * 0.5)
    _qw = _cr * _cp * _cy + _sr * _sp * _sy
    _qx = _sr * _cp * _cy - _cr * _sp * _sy
    _qy = _cr * _sp * _cy + _sr * _cp * _sy
    _qz = _cr * _cp * _sy - _sr * _sp * _cy

    _lock_color = "#f87171" if _locked else "var(--sm-accent, #34d399)"
    _lock_text = (
        "GIMBAL LOCK (2 DOF ONLY)"
        if _locked
        else ("QUATERNION: SINGULARITY-FREE" if rot_mode.value == "Quaternion SLERP" else "3 INDEPENDENT AXES")
    )

    _svg = f"""
    <svg viewBox="0 0 640 278" width="100%" role="img" aria-label="3D isometric nested gimbal rings and quaternion readout">
      <!-- Outer Yaw Ring (Indigo) -->
      <polyline fill="none" stroke="#6366f1" stroke-width="3" points="{_outer}" />
      <!-- Middle Pitch Ring (Gold) -->
      <polyline fill="none" stroke="#fbbf24" stroke-width="2.6" points="{_middle}" />
      <!-- Inner Roll Ring (Emerald or Red on lock) -->
      <polyline fill="none" stroke="{_lock_color}" stroke-width="2.6" points="{_inner}" />

      <!-- Inner Craft Pointer -->
      <polygon points="{_nose_tip[0]:.1f},{_nose_tip[1]:.1f} {_wing_l[0]:.1f},{_wing_l[1]:.1f} {_wing_r[0]:.1f},{_wing_r[1]:.1f}"
        fill="var(--sm-accent, #34d399)" fill-opacity="0.45" stroke="var(--sm-text, #edf4f7)" stroke-width="1.6" />

      <!-- Telemetry Panel -->
      <rect x="378" y="24" width="246" height="226" rx="10"
        fill="var(--sm-surface, #111a23)" stroke="var(--sm-border, #1e2d3b)" stroke-width="1.5" />
      <text x="396" y="50" fill="var(--sm-text, #edf4f7)" font-family="monospace" font-size="12" font-weight="700">
        ROTATION TELEMETRY
      </text>
      <rect x="396" y="62" width="210" height="26" rx="5"
        fill="{_lock_color}" fill-opacity="0.16" stroke="{_lock_color}" stroke-width="1.2" />
      <text x="501" y="79" text-anchor="middle" fill="{_lock_color}" font-family="monospace" font-size="10.5" font-weight="700">
        {_lock_text}
      </text>

      <text x="396" y="112" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="11">Yaw/Roll Axis Overlap:</text>
      <text x="396" y="130" fill="var(--sm-text, #edf4f7)" font-family="monospace" font-size="14" font-weight="700">{_alignment * 100:.1f}%  (|sin(pitch)|)</text>

      <text x="396" y="160" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="11">Unit Quaternion q ∈ S³:</text>
      <text x="396" y="179" fill="var(--sm-accent, #34d399)" font-family="monospace" font-size="11.5">w = {_qw:+.3f}   x = {_qx:+.3f}</text>
      <text x="396" y="197" fill="var(--sm-accent, #34d399)" font-family="monospace" font-size="11.5">y = {_qy:+.3f}   z = {_qz:+.3f}</text>

      <text x="396" y="227" fill="#6366f1" font-family="monospace" font-size="10">■ Yaw</text>
      <text x="454" y="227" fill="#fbbf24" font-family="monospace" font-size="10">■ Pitch</text>
      <text x="524" y="227" fill="{_lock_color}" font-family="monospace" font-size="10">■ Roll</text>
    </svg>
    """
    mo.Html(_svg)
    return


@app.cell
def _(mo):
    slerp_t = mo.ui.slider(
        start=0.0,
        stop=1.0,
        step=0.05,
        value=0.5,
        label="SLERP Interpolation t",
    )
    mo.vstack(
        [
            mo.md("## 2. Shortest-Arc Geodesic on the Unit 3-Sphere (`SLERP`)"),
            slerp_t,
        ]
    )
    return (slerp_t,)


@app.cell
def _(math, mo, slerp_t):
    _t = float(slerp_t.value)
    # Visualize geodesic arc vs. Euler wobble across t in [0, 1]
    _slerp_pts = []
    _euler_pts = []
    for _k in range(41):
        _u = _k / 40.0
        _ang = math.pi * (0.85 - 0.70 * _u)
        _sx = 320 + 180 * math.cos(_ang)
        _sy = 148 - 110 * math.sin(_ang)
        _slerp_pts.append(f"{_sx:.1f},{_sy:.1f}")

        # Euler interpolation dips & twists off the great-circle geodesic
        _wobble = 34.0 * math.sin(math.pi * _u) * math.sin(2.0 * math.pi * _u)
        _euler_pts.append(f"{_sx:.1f},{_sy + _wobble:.1f}")

    _ang_t = math.pi * (0.85 - 0.70 * _t)
    _cx = 320 + 180 * math.cos(_ang_t)
    _cy = 148 - 110 * math.sin(_ang_t)
    _ey = _cy + 34.0 * math.sin(math.pi * _t) * math.sin(2.0 * math.pi * _t)

    _arc_svg = f"""
    <svg viewBox="0 0 640 175" width="100%" role="img" aria-label="Quaternion SLERP geodesic vs Euler wobble">
      <polyline fill="none" stroke="var(--sm-accent, #34d399)" stroke-width="2.5" points="{' '.join(_slerp_pts)}" />
      <polyline fill="none" stroke="#fbbf24" stroke-width="2" stroke-dasharray="5,4" points="{' '.join(_euler_pts)}" />
      <circle cx="{_cx:.1f}" cy="{_cy:.1f}" r="5.5" fill="var(--sm-accent, #34d399)" />
      <circle cx="{_cx:.1f}" cy="{_ey:.1f}" r="4.5" fill="#fbbf24" />
      <text x="128" y="138" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="11">q₀ (start)</text>
      <text x="472" y="138" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="11">q₁ (target)</text>
      <text x="320" y="24" text-anchor="middle" fill="var(--sm-text, #edf4f7)" font-family="monospace" font-size="11">
        SLERP t = {_t:.2f} · Constant angular velocity along S³ great circle
      </text>
    </svg>
    """
    mo.Html(_arc_svg)
    return


@app.cell
def _(mo):
    mo.md(
        """
        ## Primary Sources

        1. **On Quaternions; or on a New System of Imaginaries in Algebra** — William Rowan Hamilton (1843), *Philosophical Magazine* · [maths.tcd.ie/pub/HistMath/People/Hamilton/OnQuat](https://www.maths.tcd.ie/pub/HistMath/People/Hamilton/OnQuat/)
        2. **Animating Rotation with Quaternion Curves** — Ken Shoemake (1985), *ACM SIGGRAPH Computer Graphics* · [dl.acm.org/doi/10.1145/325165.325242](https://dl.acm.org/doi/10.1145/325165.325242)
        3. **Apollo 11 Flight Journal — Gimbal Lock & the IMU** — NASA History Division · [history.nasa.gov/afj/ap11fj](https://history.nasa.gov/afj/ap11fj/)
        """
    )
    return


if __name__ == "__main__":
    app.run()
