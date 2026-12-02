import { createClient } from "@/lib/supabase/server";
import { calculateKuGroup } from "@/lib/domain";
import { toggleAthleteActiveAction } from "@/app/actions/admin";
import { CreateAthleteForm } from "./CreateAthleteForm";

export default async function AdminAthletesPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const { err } = await searchParams;
  const supabase = await createClient();

  const [{ data: athletes }, { data: activeSemester }] = await Promise.all([
    supabase
      .from("athletes")
      .select("*")
      .order("full_name", { ascending: true }),
    supabase
      .from("semesters")
      .select("academic_year, name")
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  const refYear = activeSemester?.academic_year ?? new Date().getFullYear();

  return (
    <div className="space-y-6">
      {err && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
        >
          {err}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-slate-900">
          Tambah Atlet Kelompok Prestasi (FR-04)
        </h2>
        <CreateAthleteForm />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            Daftar Atlet ({athletes?.length ?? 0})
          </h2>
          <p className="text-xs text-slate-500">
            Acuan KU: Tahun {refYear}
            {activeSemester ? ` (${activeSemester.name})` : " (belum ada semester aktif)"}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="py-3 pr-4">Atlet</th>
                <th className="py-3 pr-4">KU ({refYear})</th>
                <th className="py-3 pr-4">Gaya Utama</th>
                <th className="py-3 pr-4">Tgl Gabung</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(athletes ?? []).map((a) => (
                <tr key={a.id}>
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-slate-900">
                      {a.full_name}
                      {a.nickname ? ` (${a.nickname})` : ""}
                    </p>
                    <p className="text-xs text-slate-500">
                      {a.gender === "male" ? "Putra" : "Putri"} • Lahir {a.birth_date}
                      {a.nisn_or_member_id ? ` • ${a.nisn_or_member_id}` : ""}
                    </p>
                  </td>
                  <td className="py-3 pr-4">
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">
                      {calculateKuGroup(a.birth_date, refYear)}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-slate-700">{a.main_stroke ?? "-"}</td>
                  <td className="py-3 pr-4 text-slate-700">{a.join_date}</td>
                  <td className="py-3 pr-4">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        a.is_active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {a.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                  </td>
                  <td className="py-3">
                    <form action={toggleAthleteActiveAction}>
                      <input type="hidden" name="id" value={a.id} />
                      <input
                        type="hidden"
                        name="next_active"
                        value={String(!a.is_active)}
                      />
                      <button
                        type="submit"
                        className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {a.is_active ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
