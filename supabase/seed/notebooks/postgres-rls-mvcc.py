import marimo

__generated_with = "0.11.0"
app = marimo.App(width="medium")


@app.cell
def _():
    import marimo as mo
    return (mo,)


@app.cell
def _(mo):
    mo.md(
        """
        # How Postgres Row-Level Security & MVCC Actually Work

        When User A updates a row while User B is reading it, **User B never waits for a lock**.
        Postgres keeps multiple physical tuple versions on disk (`xmin` / `xmax`) and pairs every
        query with an isolated transaction snapshot — then rewrites every table scan with your
        Row-Level Security predicates before a single row leaves storage.
        """
    )
    return


@app.cell
def _(mo):
    tx_slider = mo.ui.slider(
        start=100,
        stop=106,
        step=1,
        value=102,
        label="Reader Snapshot XID",
    )
    writer_state = mo.ui.dropdown(
        options=["In Progress", "Committed", "Aborted"],
        value="In Progress",
        label="Writer Tx 103 State",
    )
    mo.vstack(
        [
            mo.md("## 1. MVCC Tuple Visibility (`xmin` / `xmax` Snapshots)"),
            mo.hstack([tx_slider, writer_state], justify="start", gap=1.5),
        ]
    )
    return tx_slider, writer_state


@app.cell
def _(mo, tx_slider, writer_state):
    _reader_xid = int(tx_slider.value)
    _state = str(writer_state.value)

    # Tuple v1 created by committed tx 100, updated (marked dead) by tx 103
    # Tuple v2 inserted by tx 103
    _v1_deleted_visible = _state == "Committed" and _reader_xid >= 103
    _v1_visible = not _v1_deleted_visible
    _v2_visible = _state == "Committed" and _reader_xid >= 103

    _v1_fill = "var(--sm-accent, #34d399)" if _v1_visible else "var(--sm-border, #1e2d3b)"
    _v2_fill = "var(--sm-accent, #34d399)" if _v2_visible else "var(--sm-border, #1e2d3b)"
    _v1_op = "0.26" if _v1_visible else "0.08"
    _v2_op = "0.26" if _v2_visible else "0.08"
    _v1_label = "VISIBLE" if _v1_visible else "EXPIRED"
    _v2_label = "VISIBLE" if _v2_visible else ("UNCOMMITTED" if _state == "In Progress" else ("ABORTED" if _state == "Aborted" else "FUTURE XID"))

    _snap_y = 66 if _v2_visible else 142

    _svg = f"""
    <svg viewBox="0 0 640 245" width="100%" role="img" aria-label="3D isometric MVCC tuple snapshot layers">
      <defs>
        <marker id="mvcc-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--sm-accent, #34d399)" />
        </marker>
      </defs>

      <!-- Bottom Isometric Layer: Tuple v1 -->
      <polygon points="150,152 340,112 510,152 320,192"
        fill="{_v1_fill}" fill-opacity="{_v1_op}"
        stroke="{_v1_fill}" stroke-width="2" />
      <polygon points="150,152 320,192 320,210 150,170"
        fill="{_v1_fill}" fill-opacity="0.14" stroke="{_v1_fill}" stroke-width="1.2" />
      <polygon points="320,192 510,152 510,170 320,210"
        fill="{_v1_fill}" fill-opacity="0.10" stroke="{_v1_fill}" stroke-width="1.2" />

      <text x="330" y="148" text-anchor="middle" fill="var(--sm-text, #edf4f7)" font-family="monospace" font-size="13" font-weight="600">
        Tuple v1 · balance = $100
      </text>
      <text x="330" y="167" text-anchor="middle" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="11">
        xmin=100 · xmax=103 · [{_v1_label}]
      </text>

      <!-- Top Isometric Layer: Tuple v2 -->
      <polygon points="150,76 340,36 510,76 320,116"
        fill="{_v2_fill}" fill-opacity="{_v2_op}"
        stroke="{_v2_fill}" stroke-width="2" stroke-dasharray="{'none' if _v2_visible else '6,4'}" />
      <polygon points="150,76 320,116 320,134 150,94"
        fill="{_v2_fill}" fill-opacity="0.14" stroke="{_v2_fill}" stroke-width="1.2" />
      <polygon points="320,116 510,76 510,94 320,134"
        fill="{_v2_fill}" fill-opacity="0.10" stroke="{_v2_fill}" stroke-width="1.2" />

      <text x="330" y="72" text-anchor="middle" fill="var(--sm-text, #edf4f7)" font-family="monospace" font-size="13" font-weight="600">
        Tuple v2 · balance = $250
      </text>
      <text x="330" y="91" text-anchor="middle" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="11">
        xmin=103 · xmax=∞ · [{_v2_label}]
      </text>

      <!-- Reader Snapshot Pointer -->
      <rect x="14" y="{_snap_y - 18}" width="112" height="36" rx="6"
        fill="var(--sm-surface, #111a23)" stroke="var(--sm-accent, #34d399)" stroke-width="1.5" />
      <text x="70" y="{_snap_y - 2}" text-anchor="middle" fill="var(--sm-accent, #34d399)" font-family="monospace" font-size="11" font-weight="700">
        Reader XID {_reader_xid}
      </text>
      <text x="70" y="{_snap_y + 12}" text-anchor="middle" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="10">
        Zero lock wait
      </text>
      <line x1="126" y1="{_snap_y}" x2="148" y2="{_snap_y + 10}"
        stroke="var(--sm-accent, #34d399)" stroke-width="2" marker-end="url(#mvcc-arrow)" />

      <!-- Legend -->
      <text x="530" y="78" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="11">Tx 103:</text>
      <text x="530" y="95" fill="var(--sm-text, #edf4f7)" font-family="monospace" font-size="11" font-weight="600">{_state}</text>
      <text x="530" y="154" fill="var(--sm-muted, #869eb0)" font-family="monospace" font-size="11">Returned:</text>
      <text x="530" y="171" fill="var(--sm-accent, #34d399)" font-family="monospace" font-size="12" font-weight="700">{'$250 (v2)' if _v2_visible else '$100 (v1)'}</text>
    </svg>
    """
    mo.Html(_svg)
    return


@app.cell
def _(mo):
    rls_role = mo.ui.dropdown(
        options=[
            "alice (authenticated)",
            "bob (authenticated)",
            "admin (is_admin=true)",
            "anon (unauthenticated)",
        ],
        value="alice (authenticated)",
        label="Session Identity",
    )
    rls_policy = mo.ui.dropdown(
        options=[
            "Owner Only: auth.uid() = author_id",
            "Owner or Admin",
            "Public Read: true",
            "RLS Enabled, No Policy (Default Deny)",
        ],
        value="Owner Only: auth.uid() = author_id",
        label="Active SELECT Policy",
    )
    mo.vstack(
        [
            mo.md("## 2. Row-Level Security (RLS) Planner Rewrite Simulator"),
            mo.hstack([rls_role, rls_policy], justify="start", gap=1.5),
        ]
    )
    return rls_policy, rls_role


@app.cell
def _(mo, rls_policy, rls_role):
    _rows = [
        {"id": 1, "slug": "mvcc-internals", "author": "alice", "visibility": "draft"},
        {"id": 2, "slug": "attention-scaling", "author": "bob", "visibility": "draft"},
        {"id": 3, "slug": "pid-damping", "author": "alice", "visibility": "published"},
        {"id": 4, "slug": "gimbal-slerp", "author": "carol", "visibility": "published"},
    ]

    _who = str(rls_role.value)
    _uid = _who.split(" ")[0]
    _is_admin = "is_admin=true" in _who
    _is_anon = _uid == "anon"
    _pol = str(rls_policy.value)

    def _allows(row):
        if _pol == "Public Read: true":
            return True
        if _pol == "RLS Enabled, No Policy (Default Deny)":
            return False
        if _pol == "Owner Only: auth.uid() = author_id":
            return (not _is_anon) and row["author"] == _uid
        if _pol == "Owner or Admin":
            return (not _is_anon) and (row["author"] == _uid or _is_admin)
        return False

    _passed = [r for r in _rows if _allows(r)]
    _predicate = {
        "Owner Only: auth.uid() = author_id": "(select auth.uid()) = author_id",
        "Owner or Admin": "(select auth.uid()) = author_id OR is_admin()",
        "Public Read: true": "true",
        "RLS Enabled, No Policy (Default Deny)": "false  -- default deny",
    }[_pol]

    _table_lines = [
        "| id | slug | author_id | RLS Gate |",
        "|---:|---|---|---|",
    ]
    for _r in _rows:
        _ok = _allows(_r)
        _badge = "PASS" if _ok else "FILTERED"
        _table_lines.append(
            f"| {_r['id']} | `{_r['slug']}` | `{_r['author']}` | **{_badge}** |"
        )

    mo.md(
        f"""
        **Rewritten Query Executed by Postgres Planner:**
        ```sql
        SELECT id, slug, author_id
        FROM public.lessons
        WHERE {_predicate};
        ```

        **Result for `{_who}` ({len(_passed)} of {len(_rows)} rows returned):**

        """
        + "\n".join(_table_lines)
    )
    return


@app.cell
def _(mo):
    enforce_with_check = mo.ui.switch(
        value=True,
        label="Enforce WITH CHECK (lock is_verified & is_admin)",
    )
    mo.vstack(
        [
            mo.md("## 3. Why `UPDATE` Policies Need `WITH CHECK`"),
            enforce_with_check,
        ]
    )
    return (enforce_with_check,)


@app.cell
def _(enforce_with_check, mo):
    if enforce_with_check.value:
        _verdict = (
            "**Result:** `ERROR 42501: new row violates row-level security policy for table \"profiles\"`\n\n"
            "Because `WITH CHECK` compares `is_verified` and `is_admin` against the stored row, "
            "self-promotion is impossible from the client API — only `admin_set_verified()` can flip it."
        )
    else:
        _verdict = (
            "**Result:** `UPDATE 1` — **PRIVILEGE ESCALATION!**\n\n"
            "With only `USING (auth.uid() = id)` and no column-preserving `WITH CHECK`, "
            "any user can execute `supabase.from('profiles').update({ is_verified: true, is_admin: true })`."
        )

    mo.md(
        f"""
        ```sql
        -- Malicious client call by authenticated user `bob`:
        UPDATE public.profiles
        SET is_verified = true, is_admin = true
        WHERE id = auth.uid();
        ```

        {_verdict}
        """
    )
    return


@app.cell
def _(mo):
    mo.md(
        """
        ## Primary Sources

        1. **PostgreSQL 17 Documentation — Concurrency Control (MVCC)** — PostgreSQL Global Development Group · [postgresql.org/docs/current/mvcc.html](https://www.postgresql.org/docs/current/mvcc.html)
        2. **PostgreSQL 17 Documentation — Row Security Policies** — PostgreSQL Global Development Group · [postgresql.org/docs/current/ddl-rowsecurity.html](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
        3. **The Design of Postgres** — Michael Stonebraker & Lawrence A. Rowe (1986), *ACM SIGMOD* · [dl.acm.org/doi/10.1145/16894.16888](https://dl.acm.org/doi/10.1145/16894.16888)
        4. **Supabase Row Level Security Guide** — Supabase Docs · [supabase.com/docs/guides/database/postgres/row-level-security](https://supabase.com/docs/guides/database/postgres/row-level-security)
        """
    )
    return


if __name__ == "__main__":
    app.run()
