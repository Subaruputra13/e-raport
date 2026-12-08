import { createClient } from "@/lib/supabase/server";
import {
  renameBranchAction,
  toggleBranchActiveAction,
  toggleBranchAttendanceAction,
  toggleBranchPool20mAction,
} from "@/app/actions/admin";
import { getAttendanceOffSet, isAttendanceShown } from "@/lib/attendance-settings";
import { CreateBranchForm } from "./CreateBranchForm";
import { FormPanel } from "@/components/FormPanel";

function countByBranch(rows: { branch_id: string | null }[] | null): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows ?? []) {
    if (!row.branch_id) continue;
    counts.set(row.branch_id, (counts.get(row.branch_id) ?? 0) + 1);
  }
  return counts;
}

export default async function AdminBranchesPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const { err } = await searchParams;
  const supabase = await createClient();

  const [
    { data: branches },
    { data: athletes },
    { data: coaches },
    { data: activeSemester },
    attendanceOff,
  ] = await Promise.all([
    supabase.from("branches").select("*").order("name"),
    supabase.from("athletes").select("branch_id").eq("is_active", true),
    supabase
      .from("profiles")
      .select("branch_id")
      .eq("role", "coach")
      .eq("is_active", true),
    supabase.from("semesters").select("id, name").eq("is_active", true).maybeSingle(),
    getAttendanceOffSet(supabase),
  ]);

  const athleteCount = countByBranch(athletes);
  const coachCount = countByBranch(coaches);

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

      <FormPanel title="Tambah Cabang">
        <CreateBranchForm />
      </FormPanel>

      <section className="card p-6">
        <h2 className="mb-1 text-lg font-bold text-slate-900">
          Daftar Cabang ({branches?.length ?? 0})
        </h2>
        <p className="mb-4 text-xs text-slate-500">
          Cabang nonaktif tidak bisa dipilih untuk atlet atau pelatih baru. Data lamanya tetap tersimpan.
          {" "}Cabang dengan kolam 20m bisa mencatat time trial latihan nomor 20m; catatan ini tidak tampil di rapor.
          {activeSemester && (
            <>
              {" "}Absensi berlaku untuk {activeSemester.name}. Jika nonaktif, rapor atlet cabang itu pada semester ini
              tidak menampilkan rekap kehadiran. Semester berikutnya otomatis memakai absensi lagi.
            </>
          )}
        </p>

        <div className="space-y-3">
          {(branches ?? []).map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3"
            >
              <form action={renameBranchAction} className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="id" value={b.id} />
                <input
                  name="name"
                  defaultValue={b.name}
                  required
                  aria-label={`Nama cabang ${b.name}`}
                  className="min-h-12 rounded-lg border border-slate-300 px-3.5 text-base"
                />
                <button
                  type="submit"
                  className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Simpan Nama
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-3">
                <p className="text-xs text-slate-600">
                  {athleteCount.get(b.id) ?? 0} atlet aktif • {coachCount.get(b.id) ?? 0} pelatih aktif
                </p>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                    b.is_active ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {b.is_active ? "Aktif" : "Nonaktif"}
                </span>
                <form action={toggleBranchPool20mAction}>
                  <input type="hidden" name="id" value={b.id} />
                  <input type="hidden" name="next_value" value={String(!b.has_pool_20m)} />
                  <button
                    type="submit"
                    className={`min-h-12 rounded-lg border px-3 text-xs font-semibold ${
                      b.has_pool_20m
                        ? "border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {b.has_pool_20m ? "Kolam 20m: Ada" : "Kolam 20m: Tidak Ada"}
                  </button>
                </form>
                {activeSemester && (() => {
                  const attendanceOn = isAttendanceShown(attendanceOff, b.id, activeSemester.id);
                  return (
                    <form action={toggleBranchAttendanceAction}>
                      <input type="hidden" name="id" value={b.id} />
                      <input type="hidden" name="semester_id" value={activeSemester.id} />
                      <input type="hidden" name="next_value" value={String(!attendanceOn)} />
                      <button
                        type="submit"
                        className={`min-h-12 rounded-lg border px-3 text-xs font-semibold ${
                          attendanceOn
                            ? "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                            : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                        }`}
                      >
                        {attendanceOn ? "Absensi Semester Ini: Aktif" : "Absensi Semester Ini: Nonaktif"}
                      </button>
                    </form>
                  );
                })()}
                <form action={toggleBranchActiveAction}>
                  <input type="hidden" name="id" value={b.id} />
                  <input type="hidden" name="next_active" value={String(!b.is_active)} />
                  <button
                    type="submit"
                    className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {b.is_active ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                </form>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
