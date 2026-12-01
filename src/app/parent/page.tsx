import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { createClient } from "@/lib/supabase/server";
import { calculateKuGroup, getCommitmentStatus } from "@/lib/domain";
import {
  evaluateTargetStatus,
  formatDeltaMs,
  formatMsToSwimTime,
} from "@/lib/swim-time";

export default async function ParentHomePage() {
  const { profile, userId } = await requireAuth(["parent"]);
  const supabase = await createClient();

  const [{ data: activeSemester }, { data: links }, { data: events }] =
    await Promise.all([
      supabase.from("semesters").select("*").eq("is_active", true).maybeSingle(),
      supabase
        .from("parent_athletes")
        .select("athlete_id, relationship")
        .eq("parent_id", userId),
      supabase.from("swim_events").select("id, display_name, sort_order"),
    ]);

  const athleteIds = (links ?? []).map((l) => l.athlete_id);
  const eventMap = new Map((events ?? []).map((e) => [e.id, e]));

  if (athleteIds.length === 0) {
    return (
      <AppShell profile={profile} title="Portal Orang Tua Atlet">
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
          Akun Anda belum dihubungkan dengan profil atlet. Hubungi Admin SF Winner Swimming Club.
        </div>
      </AppShell>
    );
  }

  const [{ data: athletes }, { data: publishedReports }, { data: semesters }, { data: targets }] =
    await Promise.all([
      supabase.from("athletes").select("*").in("id", athleteIds).order("full_name"),
      supabase
        .from("semester_reports")
        .select("id, semester_id, athlete_id, age_group_ku, commitment_percentage, published_at")
        .in("athlete_id", athleteIds)
        .eq("status", "published")
        .order("published_at", { ascending: false }),
      supabase.from("semesters").select("id, name, academic_year"),
      activeSemester
        ? supabase
            .from("semester_targets")
            .select("*")
            .eq("semester_id", activeSemester.id)
            .in("athlete_id", athleteIds)
        : Promise.resolve({ data: [] }),
    ]);

  const semesterMap = new Map((semesters ?? []).map((s) => [s.id, s]));

  // Ambil rekap kehadiran semester aktif tiap anak via RPC resmi
  const attendanceByAthlete = new Map<
    string,
    {
      pool_total_sessions: number;
      pool_present_count: number;
      dryland_total_sessions: number;
      dryland_present_count: number;
      commitment_percentage: number;
    }
  >();

  if (activeSemester) {
    await Promise.all(
      athleteIds.map(async (aid) => {
        const { data } = await supabase.rpc("get_athlete_attendance_summary", {
          p_semester_id: activeSemester.id,
          p_athlete_id: aid,
        });
        if (data && data[0]) {
          attendanceByAthlete.set(aid, data[0]);
        }
      })
    );
  }

  return (
    <AppShell profile={profile} title="Portal Orang Tua Atlet">
      <div className="space-y-8">
        {(athletes ?? []).map((athlete) => {
          const att = attendanceByAthlete.get(athlete.id);
          const comm = getCommitmentStatus(Number(att?.commitment_percentage ?? 0));
          const childTargets = (targets ?? []).filter((t) => t.athlete_id === athlete.id);
          const childReports = (publishedReports ?? []).filter(
            (r) => r.athlete_id === athlete.id
          );
          const refYear = activeSemester?.academic_year ?? new Date().getFullYear();

          return (
            <section
              key={athlete.id}
              className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {athlete.full_name}
                    {athlete.nickname ? ` (${athlete.nickname})` : ""}
                  </h2>
                  <p className="text-xs text-slate-600">
                    {calculateKuGroup(athlete.birth_date, refYear)} • Gaya Utama:{" "}
                    {athlete.main_stroke ?? "-"} • Gabung: {athlete.join_date}
                  </p>
                </div>
                {activeSemester && (
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
                    {activeSemester.name}
                  </span>
                )}
              </div>

              {/* Rekap Kehadiran Semester Aktif */}
              {att && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="text-xs font-semibold text-slate-500">Kehadiran Air</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
                      {att.pool_present_count}/{att.pool_total_sessions}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="text-xs font-semibold text-slate-500">Kehadiran Darat</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
                      {att.dryland_present_count}/{att.dryland_total_sessions}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="text-xs font-semibold text-slate-500">Total Komitmen</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
                      {Number(att.commitment_percentage).toFixed(1)}%
                    </p>
                    <p className="text-xs font-semibold text-blue-700">{comm.label}</p>
                  </div>
                </div>
              )}

              {/* Progres Target Semester Aktif */}
              <div>
                <h3 className="mb-2 text-sm font-bold text-slate-900">
                  Progres Waktu &amp; Target Semester Aktif
                </h3>
                {childTargets.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Belum ada target lomba tercatat pada semester aktif.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
                        <tr>
                          <th className="py-2 pr-3">Nomor</th>
                          <th className="py-2 pr-3">Kolam</th>
                          <th className="py-2 pr-3">Awal</th>
                          <th className="py-2 pr-3">Target</th>
                          <th className="py-2 pr-3">Terbaik (Δt)</th>
                          <th className="py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {childTargets.map((t) => {
                          const ev = evaluateTargetStatus({
                            initialMs: t.initial_time_ms,
                            targetMs: t.target_time_ms,
                            limitMs: t.competition_limit_ms,
                            bestMs: t.best_time_ms,
                          });
                          return (
                            <tr key={t.id}>
                              <td className="py-2 pr-3 font-semibold text-slate-900">
                                {eventMap.get(t.swim_event_id)?.display_name ?? "-"}
                              </td>
                              <td className="py-2 pr-3">
                                {t.pool_course === "lcm_50m" ? "50m" : "25m"}
                              </td>
                              <td className="py-2 pr-3 font-mono">
                                {formatMsToSwimTime(t.initial_time_ms)}
                              </td>
                              <td className="py-2 pr-3 font-mono">
                                {formatMsToSwimTime(t.target_time_ms)}
                              </td>
                              <td className="py-2 pr-3 font-mono font-bold">
                                {formatMsToSwimTime(t.best_time_ms)}{" "}
                                {ev.deltaMs !== null && (
                                  <span
                                    className={
                                      ev.deltaMs < 0 ? "text-emerald-700" : "text-slate-500"
                                    }
                                  >
                                    ({formatDeltaMs(ev.deltaMs)})
                                  </span>
                                )}
                              </td>
                              <td className="py-2 font-semibold text-slate-800">{ev.label}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Daftar E-Rapor Terbit (PDF A4) */}
              <div>
                <h3 className="mb-2 text-sm font-bold text-slate-900">
                  E-Rapor Semester Resmi (PDF A4)
                </h3>
                {childReports.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Belum ada E-Rapor yang diterbitkan.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {childReports.map((rep) => (
                      <div
                        key={rep.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3"
                      >
                        <div>
                          <p className="font-bold text-slate-900">
                            {semesterMap.get(rep.semester_id)?.name ?? "Semester"}
                          </p>
                          <p className="text-xs text-slate-600">
                            {rep.age_group_ku} • Komitmen{" "}
                            {Number(rep.commitment_percentage).toFixed(1)}% • Terbit{" "}
                            {rep.published_at?.slice(0, 10) ?? "-"}
                          </p>
                        </div>
                        <Link
                          href={`/reports/${rep.id}`}
                          className="inline-flex min-h-12 items-center rounded-lg bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-800"
                        >
                          Lihat &amp; Unduh PDF A4
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </AppShell>
  );
}
