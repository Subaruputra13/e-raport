import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function CoachHomePage() {
  const { userId } = await requireAuth(["coach"]);
  const supabase = await createClient();

  const [{ data: activeSemester }, { count: athleteCount }, { count: myAthleteCount }] =
    await Promise.all([
    supabase
      .from("semesters")
      .select("id, name, academic_year, is_report_open")
      .eq("is_active", true)
      .maybeSingle(),
    supabase
      .from("athletes")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("athletes")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true)
      .eq("coach_id", userId),
  ]);

  const { count: sessionCount } = activeSemester
    ? await supabase
        .from("training_sessions")
        .select("id", { count: "exact", head: true })
        .eq("semester_id", activeSemester.id)
    : { count: 0 };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase text-slate-500">Semester Aktif</p>
          <p className="mt-2 text-base font-bold text-slate-900">
            {activeSemester ? activeSemester.name : "Belum diaktifkan Admin"}
          </p>
          {activeSemester && (
            <p className="mt-1 text-xs font-semibold text-blue-700">
              Periode Rapor: {activeSemester.is_report_open ? "Dibuka" : "Ditutup"}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase text-slate-500">Atlet Aktif Cabang</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{athleteCount ?? 0}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase text-slate-500">Atlet Binaan Saya</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{myAthleteCount ?? 0}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase text-slate-500">Sesi Tercatat</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{sessionCount ?? 0}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/coach/attendance"
          className="inline-flex min-h-12 items-center rounded-xl bg-blue-700 px-6 text-base font-bold text-white hover:bg-blue-800"
        >
          Buka Absensi Latihan
        </Link>
        <Link
          href="/coach/targets"
          className="inline-flex min-h-12 items-center rounded-xl border border-slate-300 bg-white px-5 text-base font-bold text-slate-800 hover:bg-slate-100"
        >
          Target &amp; Limit
        </Link>
        <Link
          href="/coach/time-trials"
          className="inline-flex min-h-12 items-center rounded-xl border border-slate-300 bg-white px-5 text-base font-bold text-slate-800 hover:bg-slate-100"
        >
          Input Time Trial
        </Link>
      </div>
    </div>
  );
}
