import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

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
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/admin/users"
          className="rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-500"
        >
          <p className="text-xs font-semibold uppercase text-slate-500">Akun Aktif</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{userCount ?? 0}</p>
        </Link>

        <Link
          href="/admin/athletes"
          className="rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-500"
        >
          <p className="text-xs font-semibold uppercase text-slate-500">Atlet Aktif</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{athleteCount ?? 0}</p>
        </Link>

        <Link
          href="/admin/relations"
          className="rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-500"
        >
          <p className="text-xs font-semibold uppercase text-slate-500">Relasi Ortu</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{relationCount ?? 0}</p>
        </Link>

        <Link
          href="/admin/semesters"
          className="rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-500"
        >
          <p className="text-xs font-semibold uppercase text-slate-500">Semester Aktif</p>
          {activeSemester ? (
            <>
              <p className="mt-2 text-base font-bold text-slate-900">
                {activeSemester.name}
              </p>
              <p className="mt-1 text-xs font-semibold text-blue-700">
                Rapor: {activeSemester.is_report_open ? "Dibuka" : "Ditutup"}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm font-semibold text-amber-700">
              Belum ada semester aktif
            </p>
          )}
        </Link>
      </div>
    </div>
  );
}
