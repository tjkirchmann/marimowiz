"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BadgeCheck, BookOpen, Search, Shield, Trash2, Users } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { LessonRecord, ProfileSummary } from "@/types/marimowiz";

interface AdminClientProps {
  initialUsers: ProfileSummary[];
  initialLessons: LessonRecord[];
}

export function AdminClient({ initialUsers, initialLessons }: AdminClientProps) {
  const [tab, setTab] = useState<"users" | "lessons">("users");
  const [users, setUsers] = useState<ProfileSummary[]>(initialUsers);
  const [lessons, setLessons] = useState<LessonRecord[]>(initialLessons);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => u.username.toLowerCase().includes(q));
  }, [users, query]);

  const filteredLessons = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return lessons;
    return lessons.filter(
      (l) =>
        l.title.toLowerCase().includes(q) ||
        l.slug.toLowerCase().includes(q) ||
        (l.author?.username || "").toLowerCase().includes(q)
    );
  }, [lessons, query]);

  const handleToggleVerified = async (user: ProfileSummary) => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const nextVerified = !user.is_verified;
    setBusyId(user.id);
    setStatusMsg(null);
    try {
      const { error } = await supabase.rpc("admin_set_verified", {
        target_user_id: user.id,
        verified: nextVerified,
      });
      if (error) {
        setStatusMsg(`RPC error: ${error.message}`);
      } else {
        setUsers((prev) =>
          prev.map((u) => (u.id === user.id ? { ...u, is_verified: nextVerified } : u))
        );
        setStatusMsg(
          `@${user.username} ${nextVerified ? "granted Verified Badge" : "unverified"}.`
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteLesson = async (lesson: LessonRecord) => {
    const ok = window.confirm(`Unpublish & delete "${lesson.title}" (${lesson.slug})?`);
    if (!ok) return;

    setBusyId(lesson.id);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/lessons/${encodeURIComponent(lesson.slug)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setLessons((prev) => prev.filter((l) => l.id !== lesson.id));
        setStatusMsg(`Deleted lesson "${lesson.slug}".`);
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setStatusMsg(err.error || "Failed to delete lesson.");
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-[#34d399]" />
          <div>
            <h1 className="text-xl font-bold text-[#edf4f7]">Admin Console</h1>
            <p className="text-xs text-[#869eb0]">
              RLS-protected moderation · Verified badge updates run exclusively via <code className="font-mono text-[#34d399]">admin_set_verified</code> RPC.
            </p>
          </div>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab("users")}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs ${
              tab === "users"
                ? "border-[#34d399]/50 bg-[#111a23] text-[#34d399]"
                : "border-[#1e2d3b] bg-[#0b1117] text-[#869eb0]"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Users ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("lessons")}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs ${
              tab === "lessons"
                ? "border-[#34d399]/50 bg-[#111a23] text-[#34d399]"
                : "border-[#1e2d3b] bg-[#0b1117] text-[#869eb0]"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Lessons ({lessons.length})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#869eb0]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === "users" ? "Search @username..." : "Search title or slug..."}
            className="w-full rounded-lg border border-[#1e2d3b] bg-[#111a23] py-2 pl-8 pr-3 text-xs text-[#edf4f7] focus:border-[#34d399]/60 focus:outline-none"
          />
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-[#34d399]/40 bg-[#111a23] px-3.5 py-2 font-mono text-xs text-[#34d399]">
          {statusMsg}
        </div>
      )}

      {/* Users Table */}
      {tab === "users" ? (
        <div className="overflow-x-auto rounded-xl border border-[#1e2d3b] bg-[#111a23]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1e2d3b] bg-[#0b1117] font-mono text-[11px] text-[#869eb0]">
              <tr>
                <th className="px-4 py-2.5">User</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Joined</th>
                <th className="px-4 py-2.5 text-right">Verified Badge</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2d3b]">
              {filteredUsers.map((u) => (
                <tr key={u.id} className="hover:bg-[#0b1117]/50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      {u.avatar_url ? (
                        <img
                          src={u.avatar_url}
                          alt={u.username}
                          className="h-7 w-7 rounded-full border border-[#1e2d3b] object-cover"
                        />
                      ) : (
                        <div className="flex h-7 w-7 items-center justify-center rounded-full border border-[#1e2d3b] bg-[#0b1117] font-mono text-[11px] text-[#869eb0]">
                          {u.username[0]?.toUpperCase()}
                        </div>
                      )}
                      <span className="font-mono font-medium text-[#edf4f7]">@{u.username}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#869eb0]">
                    {u.is_admin ? (
                      <span className="text-[#34d399]">Admin</span>
                    ) : (
                      "Member"
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#869eb0]">
                    {u.created_at ? new Date(u.created_at).toLocaleDateString() : "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={busyId === u.id}
                      onClick={() => handleToggleVerified(u)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors disabled:opacity-50 ${
                        u.is_verified
                          ? "border-[#34d399]/50 bg-[#34d399]/18 text-[#34d399] hover:bg-[#34d399]/28"
                          : "border-[#1e2d3b] bg-[#0b1117] text-[#869eb0] hover:border-[#34d399]/50 hover:text-[#edf4f7]"
                      }`}
                    >
                      <BadgeCheck className="h-3.5 w-3.5" />
                      {u.is_verified ? "Verified ✓" : "Grant Verified"}
                    </button>
                  </td>
                </tr>
              ))}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-[#869eb0]">
                    No users found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* Lessons Table */
        <div className="overflow-x-auto rounded-xl border border-[#1e2d3b] bg-[#111a23]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1e2d3b] bg-[#0b1117] font-mono text-[11px] text-[#869eb0]">
              <tr>
                <th className="px-4 py-2.5">Lesson</th>
                <th className="px-4 py-2.5">Author</th>
                <th className="px-4 py-2.5">Engagement</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2d3b]">
              {filteredLessons.map((l) => (
                <tr key={l.id} className="hover:bg-[#0b1117]/50">
                  <td className="px-4 py-3">
                    <Link
                      href={`/lesson/${l.slug}`}
                      className="font-medium text-[#edf4f7] hover:text-[#34d399]"
                    >
                      {l.title}
                    </Link>
                    <p className="font-mono text-[10px] text-[#869eb0]">{l.slug}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#869eb0]">
                    @{l.author?.username ?? "unknown"}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#869eb0]">
                    ♥ {l.likes_count} · ⚑ {l.saves_count}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={busyId === l.id}
                      onClick={() => handleDeleteLesson(l)}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 font-mono text-[11px] text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {filteredLessons.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-[#869eb0]">
                    No lessons found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
