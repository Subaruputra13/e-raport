import { createClient } from "@/lib/supabase/server";
import { StatCard } from "@/components/StatCard";

export default async function AdminHomePage() {
  const supabase = await createClient();

  const [
    { count: userCount },
    { count: athleteCount },
    { count: relationCount },
    { data: activeSemester },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("athletes")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("parent_athletes")
      .select("id", { count: "exact", head: true }),
    supabase
      .from("semesters")
      .select("name, academic_year, is_report_open")
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard href="/admin/users" icon="users" label="Akun Aktif" value={userCount ?? 0} />
        <StatCard href="/admin/athletes" icon="swim" label="Atlet Aktif" value={athleteCount ?? 0} />
        <StatCard href="/admin/relations" icon="link" label="Relasi Ortu" value={relationCount ?? 0} />
        <StatCard
          href="/admin/semesters"
          icon="calendar"
          label="Semester Aktif"
          value={
            <span className="text-base">{activeSemester?.name ?? "Belum ada semester aktif"}</span>
          }
          hint={activeSemester && `Rapor: ${activeSemester.is_report_open ? "Dibuka" : "Ditutup"}`}
        />
      </div>
    </div>
  );
}
