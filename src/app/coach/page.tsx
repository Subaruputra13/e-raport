import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StatCard } from "@/components/StatCard";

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
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard
          icon="calendar"
          label="Semester Aktif"
          value={<span className="text-base">{activeSemester ? activeSemester.name : "Belum diaktifkan Admin"}</span>}
          hint={activeSemester && `Periode Rapor: ${activeSemester.is_report_open ? "Dibuka" : "Ditutup"}`}
        />
        <StatCard icon="users" label="Atlet Aktif Cabang" value={athleteCount ?? 0} />
        <StatCard icon="swim" label="Atlet Binaan Saya" value={myAthleteCount ?? 0} />
        <StatCard icon="check" label="Sesi Tercatat" value={sessionCount ?? 0} />
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/coach/attendance"
          className="inline-flex min-h-12 items-center rounded-xl bg-brand-700 px-6 text-base font-bold text-white hover:bg-brand-800"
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
