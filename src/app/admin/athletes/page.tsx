import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { calculateKuGroup, formatDateID } from "@/lib/domain";
import { toggleAthleteActiveAction } from "@/app/actions/admin";
import { AthleteAssignmentForm } from "./AthleteAssignmentForm";
import { CreateAthleteForm } from "./CreateAthleteForm";
import { FormPanel } from "@/components/FormPanel";

export default async function AdminAthletesPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; branch?: string; coach?: string }>;
}) {
  const { err, branch: branchFilter = "", coach: coachFilter = "" } = await searchParams;
  const supabase = await createClient();

  const [{ data: athletes }, { data: activeSemester }, { data: branches }, { data: coaches }] =
    await Promise.all([
    supabase
      .from("athletes")
      .select("*")
      .order("full_name", { ascending: true }),
    supabase
      .from("semesters")
      .select("academic_year, name, start_date")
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

  // coach=none: atlet tanpa pelatih
  const filteredAthletes = (athletes ?? []).filter(
    (a) =>
      (!branchFilter || a.branch_id === branchFilter) &&
      (!coachFilter || (coachFilter === "none" ? !a.coach_id : a.coach_id === coachFilter))
  );
  const isFiltered = Boolean(branchFilter || coachFilter);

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

      <FormPanel title="Tambah Atlet Kelompok Prestasi">
        <CreateAthleteForm
          branches={branchList}
          coaches={coachList}
          defaultJoinDate={activeSemester?.start_date}
        />
      </FormPanel>

      <section className="card p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            Daftar Atlet (
            {isFiltered
              ? `${filteredAthletes.length} dari ${athletes?.length ?? 0}`
              : athletes?.length ?? 0}
            )
          </h2>
          <p className="text-xs text-slate-500">
            Acuan KU: Tahun {refYear}
            {activeSemester ? ` (${activeSemester.name})` : " (belum ada semester aktif)"}
          </p>
        </div>

        <p className="mb-4 text-xs text-slate-500">
          Pindahkan atlet ke cabang lain hanya saat pergantian semester agar rekap kehadiran tidak tercampur.
        </p>

        <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
            Cabang
            <select
              name="branch"
              defaultValue={branchFilter}
              className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900"
            >
              <option value="">Semua cabang</option>
              {branchList.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.is_active ? b.name : `${b.name} (Nonaktif)`}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
            Pelatih
            <select
              name="coach"
              defaultValue={coachFilter}
              className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900"
            >
              <option value="">Semua pelatih</option>
              <option value="none">Belum ada pelatih</option>
              {coachList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name}
                  {c.branch_id ? ` – ${branchMap.get(c.branch_id) ?? "-"}` : ""}
                  {c.is_active ? "" : " (Nonaktif)"}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="min-h-12 rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800"
          >
            Terapkan
          </button>
          {isFiltered && (
            <Link
              href="/admin/athletes"
              className="inline-flex min-h-12 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Reset
            </Link>
          )}
        </form>

        <div className="overflow-x-auto">
          <table className="data-table w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="py-3 pr-4">Atlet</th>
                <th className="py-3 pr-4">Cabang &amp; Pelatih</th>
                <th className="py-3 pr-4">KU ({refYear})</th>
                <th className="py-3 pr-4">Gaya Utama</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAthletes.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-sm text-slate-500">
                    {isFiltered ? "Tidak ada atlet yang cocok dengan filter." : "Belum ada atlet."}
                  </td>
                </tr>
              )}
              {filteredAthletes.map((a) => (
                <tr key={a.id}>
                  <td data-label="Atlet" className="py-3 pr-4">
                    <p className="font-semibold text-slate-900">
                      {a.full_name}
                      {a.nickname ? ` (${a.nickname})` : ""}
                    </p>
                    <p className="text-xs text-slate-500">
                      {a.gender === "male" ? "Putra" : "Putri"} • Lahir {formatDateID(a.birth_date)}
                      {a.nisn_or_member_id ? ` • ${a.nisn_or_member_id}` : ""}
                    </p>
                  </td>
                  <td data-label="Cabang & Pelatih" className="py-3 pr-4">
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
                  <td data-label={`KU (${refYear})`} className="py-3 pr-4">
                    <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800">
                      {calculateKuGroup(a.birth_date, refYear)}
                    </span>
                  </td>
                  <td data-label="Gaya Utama" className="py-3 pr-4 text-slate-700">{a.main_stroke ?? "-"}</td>
                  <td data-label="Status" className="py-3 pr-4">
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
                  <td data-label="Aksi" className="flex flex-wrap gap-2 py-3">
                    <Link
                      href={`/admin/athletes/${a.id}`}
                      className="inline-flex min-h-12 items-center rounded-lg border border-brand-200 bg-white px-3 text-xs font-semibold text-brand-800 hover:bg-brand-50"
                    >
                      Edit Biodata
                    </Link>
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
