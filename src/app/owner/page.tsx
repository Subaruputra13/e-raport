import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { createClient } from "@/lib/supabase/server";
import { calculateKuGroup } from "@/lib/domain";
import { formatDeltaMs, formatMsToSwimTime } from "@/lib/swim-time";

function chipClass(active: boolean): string {
  return `inline-flex min-h-12 items-center rounded-lg border px-4 text-sm font-semibold ${
    active
      ? "border-blue-700 bg-blue-700 text-white"
      : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
  }`;
}

export default async function OwnerHomePage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string }>;
}) {
  const { branch } = await searchParams;
  const { profile } = await requireAuth(["owner"]);
  const supabase = await createClient();

  const { data: activeSemester } = await supabase
    .from("semesters")
    .select("*")
    .eq("is_active", true)
    .maybeSingle();

  if (!activeSemester) {
    return (
      <AppShell profile={profile} title="Executive Dashboard (Owner)">
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm font-medium text-amber-900">
          Belum ada semester aktif. Minta Admin mengaktifkan semester terlebih dahulu.
        </div>
      </AppShell>
    );
  }

  const [
    { data: athletes },
    { data: sessions },
    { data: targets },
    { data: events },
    { data: reports },
    { data: attendanceSummaries },
    { data: branches },
  ] = await Promise.all([
    supabase
      .from("athletes")
      .select("id, full_name, nickname, birth_date, join_date, is_active, branch_id")
      .order("full_name"),
    supabase
      .from("training_sessions")
      .select("id, session_date, category, branch_id")
      .eq("semester_id", activeSemester.id),
    supabase
      .from("semester_targets")
      .select("*")
      .eq("semester_id", activeSemester.id),
    supabase.from("swim_events").select("id, display_name"),
    supabase
      .from("semester_reports")
      .select("id, athlete_id, age_group_ku, commitment_percentage, status, published_at")
      .eq("semester_id", activeSemester.id),
    supabase.rpc("get_semester_attendance_summaries", {
      p_semester_id: activeSemester.id,
    }),
    supabase.from("branches").select("id, name").order("name"),
  ]);

  const branchList = branches ?? [];
  const selectedBranchId =
    branch && branchList.some((b) => b.id === branch) ? branch : null;

  const allAthletes = (athletes ?? []).filter(
    (a) => !selectedBranchId || a.branch_id === selectedBranchId
  );
  const athleteMap = new Map(allAthletes.map((a) => [a.id, a]));
  const athleteList = allAthletes.filter((a) => a.is_active);
  const activeAthleteIds = new Set(athleteList.map((a) => a.id));
  const sessionList = (sessions ?? []).filter(
    (s) => !selectedBranchId || s.branch_id === selectedBranchId
  );
  const targetList = (targets ?? []).filter((t) => athleteMap.has(t.athlete_id));
  const reportList = (reports ?? []).filter((r) => athleteMap.has(r.athlete_id));
  const eventMap = new Map((events ?? []).map((e) => [e.id, e.display_name]));

  // 1. KPI Kehadiran Air, Darat & Watchlist (< 80%) dari RPC bebas batas 1.000 baris
  let sumPoolPct = 0;
  let countPoolEligible = 0;
  let sumDryPct = 0;
  let countDryEligible = 0;

  const watchlist: {
    athlete: (typeof athleteList)[number];
    poolPresent: number;
    poolTotal: number;
    dryPresent: number;
    dryTotal: number;
    commitmentPct: number;
  }[] = [];

  for (const row of attendanceSummaries ?? []) {
    const athlete = athleteMap.get(row.athlete_id);
    if (!athlete || !athlete.is_active) continue;

    if (row.pool_total_sessions > 0) {
      sumPoolPct += (row.pool_present_count / row.pool_total_sessions) * 100;
      countPoolEligible += 1;
    }
    if (row.dryland_total_sessions > 0) {
      sumDryPct += (row.dryland_present_count / row.dryland_total_sessions) * 100;
      countDryEligible += 1;
    }

    const totalScheduled = row.pool_total_sessions + row.dryland_total_sessions;
    const commitmentPct = Number(row.commitment_percentage);
    if (totalScheduled > 0 && commitmentPct < 80) {
      watchlist.push({
        athlete,
        poolPresent: row.pool_present_count,
        poolTotal: row.pool_total_sessions,
        dryPresent: row.dryland_present_count,
        dryTotal: row.dryland_total_sessions,
        commitmentPct,
      });
    }
  }

  watchlist.sort((x, y) => x.commitmentPct - y.commitmentPct);
  const avgPoolPct = countPoolEligible > 0 ? sumPoolPct / countPoolEligible : 0;
  const avgDryPct = countDryEligible > 0 ? sumDryPct / countDryEligible : 0;

  // 2. KPI % Target/Limit Tercapai & Top Improvers (delta < 0)
  let achievedTargets = 0;
  const improvers: {
    targetId: string;
    athleteName: string;
    eventName: string;
    poolCourse: string;
    initialMs: number;
    bestMs: number;
    deltaMs: number;
    improvePct: number;
  }[] = [];

  for (const t of targetList) {
    if (t.best_time_ms == null) continue;

    const hitTarget = t.best_time_ms <= t.target_time_ms;
    const hitLimit =
      t.competition_limit_ms != null && t.best_time_ms <= t.competition_limit_ms;
    if (hitTarget || hitLimit) {
      achievedTargets += 1;
    }

    const deltaMs = t.best_time_ms - t.initial_time_ms;
    if (deltaMs < 0) {
      const improvePct = (Math.abs(deltaMs) / t.initial_time_ms) * 100;
      improvers.push({
        targetId: t.id,
        athleteName: athleteMap.get(t.athlete_id)?.full_name ?? t.athlete_id,
        eventName: eventMap.get(t.swim_event_id) ?? "-",
        poolCourse: t.pool_course === "lcm_50m" ? "50m LCM" : "25m SCM",
        initialMs: t.initial_time_ms,
        bestMs: t.best_time_ms,
        deltaMs,
        improvePct,
      });
    }
  }

  improvers.sort((a, b) => b.improvePct - a.improvePct);
  const targetHitRate =
    targetList.length > 0 ? (achievedTargets / targetList.length) * 100 : 0;

  // 3. Progres Penerbitan Rapor (khusus atlet aktif agar akurat)
  const activeReports = reportList.filter((r) => activeAthleteIds.has(r.athlete_id));
  const publishedCount = activeReports.filter((r) => r.status === "published").length;
  const draftCount = activeReports.filter((r) => r.status === "draft").length;
  const reportedActiveIds = new Set(activeReports.map((r) => r.athlete_id));
  const notCreatedCount = athleteList.filter((a) => !reportedActiveIds.has(a.id)).length;
  const publishedReports = reportList.filter((r) => r.status === "published");

  return (
    <AppShell profile={profile} title="Executive Dashboard (Owner)">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-600">
            Semester Aktif:{" "}
            <span className="font-bold text-slate-900">{activeSemester.name}</span>
          </p>
          <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700">
            Akses Read-Only
          </span>
        </div>

        <nav aria-label="Filter cabang" className="flex flex-wrap gap-2">
          <Link href="/owner" className={chipClass(!selectedBranchId)}>
            Semua Cabang
          </Link>
          {branchList.map((b) => (
            <Link
              key={b.id}
              href={`/owner?branch=${b.id}`}
              className={chipClass(selectedBranchId === b.id)}
            >
              {b.name}
            </Link>
          ))}
        </nav>

        {/* Kartu KPI Utama (FR-16.1) */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">
              Total Atlet Aktif
            </p>
            <p className="mt-2 font-mono text-3xl font-bold text-slate-900">
              {athleteList.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {sessionList.length} sesi tercatat semester ini
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">
              Rata-rata Kehadiran
            </p>
            <p className="mt-2 font-mono text-xl font-bold text-slate-900">
              Air {avgPoolPct.toFixed(1)}%
            </p>
            <p className="font-mono text-sm font-semibold text-slate-600">
              Darat {avgDryPct.toFixed(1)}%
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">
              Target / Limit Tercapai
            </p>
            <p className="mt-2 font-mono text-3xl font-bold text-emerald-700">
              {targetHitRate.toFixed(1)}%
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {achievedTargets} dari {targetList.length} nomor target
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">
              Progres E-Rapor
            </p>
            <p className="mt-2 font-mono text-2xl font-bold text-blue-800">
              {publishedCount} Terbit
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {draftCount} Draft • {notCreatedCount} Belum Dibuat
            </p>
          </div>
        </section>

        {/* Top Improvers (FR-16.2) & Attendance Watchlist (FR-16.3) */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="mb-1 text-lg font-bold text-slate-900">
              Top Improvers (Penajaman Waktu)
            </h2>
            <p className="mb-4 text-xs text-slate-500">
              Peringkat penajaman waktu terbaik (Δt &lt; 0) terhadap baseline semester ini.
            </p>

            {improvers.length === 0 ? (
              <p className="text-sm text-slate-500">
                Belum ada catatan penajaman waktu (PB baru) pada semester ini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="py-2 pr-3">#</th>
                      <th className="py-2 pr-3">Atlet &amp; Nomor</th>
                      <th className="py-2 pr-3">Awal → Terbaik</th>
                      <th className="py-2">Δt (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {improvers.slice(0, 10).map((item, idx) => (
                      <tr key={item.targetId}>
                        <td className="py-2.5 pr-3 font-mono font-bold text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold text-slate-900">{item.athleteName}</p>
                          <p className="text-xs text-slate-600">
                            {item.eventName} • {item.poolCourse}
                          </p>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-slate-800">
                          {formatMsToSwimTime(item.initialMs)} →{" "}
                          <span className="font-bold text-slate-900">
                            {formatMsToSwimTime(item.bestMs)}
                          </span>
                        </td>
                        <td className="py-2.5 font-mono font-bold text-emerald-700">
                          {formatDeltaMs(item.deltaMs)} (-{item.improvePct.toFixed(2)}%)
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="mb-1 text-lg font-bold text-slate-900">
              Attendance Watchlist (&lt; 80%)
            </h2>
            <p className="mb-4 text-xs text-slate-500">
              Peringatan dini atlet dengan komitmen kehadiran di bawah 80% sejak tanggal gabung.
            </p>

            {watchlist.length === 0 ? (
              <p className="text-sm font-medium text-emerald-800">
                Semua atlet dengan sesi terjadwal memiliki komitmen kehadiran ≥ 80%.
              </p>
            ) : (
              <div className="space-y-2.5">
                {watchlist.map((w) => (
                  <div
                    key={w.athlete.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50/70 px-4 py-3"
                  >
                    <div>
                      <p className="font-bold text-slate-900">{w.athlete.full_name}</p>
                      <p className="text-xs text-slate-600">
                        {calculateKuGroup(w.athlete.birth_date, activeSemester.academic_year)}{" "}
                        • Air {w.poolPresent}/{w.poolTotal} • Darat {w.dryPresent}/{w.dryTotal}
                      </p>
                    </div>
                    <span className="rounded-full bg-red-600 px-3 py-1 font-mono text-xs font-bold text-white">
                      {w.commitmentPct.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Rapor Terbit Semester Ini (Read-Only) */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-bold text-slate-900">
            E-Rapor Terbit Semester Ini ({publishedReports.length})
          </h2>
          {publishedReports.length === 0 ? (
            <p className="text-sm text-slate-500">Belum ada E-Rapor yang dipublikasikan.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {publishedReports.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        {athleteMap.get(r.athlete_id)?.full_name ?? "Atlet"}
                      </p>
                      <p className="text-xs text-slate-600">
                        {r.age_group_ku} • Komitmen {Number(r.commitment_percentage).toFixed(1)}%
                      </p>
                    </div>
                    <Link
                      href={`/reports/${r.id}`}
                      className="inline-flex min-h-12 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-100"
                    >
                      Buka PDF
                    </Link>
                  </div>
                ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
