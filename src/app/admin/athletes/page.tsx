import { createClient } from "@/lib/supabase/server";
import { calculateKuGroup } from "@/lib/domain";
import { toggleAthleteActiveAction } from "@/app/actions/admin";
import { AthleteAssignmentForm } from "./AthleteAssignmentForm";
import { CreateAthleteForm } from "./CreateAthleteForm";

export default async function AdminAthletesPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const { err } = await searchParams;
  const supabase = await createClient();

  const [{ data: athletes }, { data: activeSemester }, { data: branches }, { data: coaches }] =
    await Promise.all([
    supabase
      .from("athletes")
      .select("*")
      .order("full_name", { ascending: true }),
    supabase
      .from("semesters")
      .select("academic_year, name")
      .eq("is_active", true)
      .maybeSingle(),
    supabase.from("branches").select("id, name, is_active").order("name"),
    supabase
      .from("profiles")
      .select("id, full_name, branch_id, is_active")
      .eq("role", "coach")
      .order("full_name"),
  ]);

  const refYear = activeSemester?.academic_year ?? new Date().getFullYear();
  const branchList = branches ?? [];
  const coachList = coaches ?? [];
  const branchMap = new Map(branchList.map((b) => [b.id, b.name]));
  const activeCoachIds = new Set(coachList.filter((c) => c.is_active).map((c) => c.id));
  const unassigned = (athletes ?? []).filter(
    (a) => a.is_active && (!a.coach_id || !activeCoachIds.has(a.coach_id))
  );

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

      {unassigned.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <p className="font-semibold">
            {unassigned.length} atlet aktif belum punya pelatih penanggung jawab yang aktif.
          </p>
          <p className="mt-1">
            Rapor atlet ini belum bisa diisi atau diterbitkan: {unassigned.map((a) => a.full_name).join(", ")}.
          </p>
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-slate-900">
          Tambah Atlet Kelompok Prestasi (FR-04)
        </h2>
        <CreateAthleteForm branches={branchList} coaches={coachList} />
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

        <p className="mb-4 text-xs text-slate-500">
          Pindahkan atlet ke cabang lain hanya saat pergantian semester agar rekap kehadiran tidak tercampur.
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="py-3 pr-4">Atlet</th>
                <th className="py-3 pr-4">Cabang &amp; Pelatih</th>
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
                    <p className="mb-1 text-xs text-slate-600">{branchMap.get(a.branch_id) ?? "-"}</p>
                    <AthleteAssignmentForm
                      // React 19 mereset form setelah server action; remount agar pilihan sesuai data tersimpan
                      key={`${a.branch_id}:${a.coach_id}`}
                      athleteId={a.id}
                      athleteName={a.full_name}
                      initialBranchId={a.branch_id}
                      initialCoachId={a.coach_id}
                      branches={branchList}
                      coaches={coachList}
                    />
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
