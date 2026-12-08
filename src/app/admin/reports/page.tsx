import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { unpublishReportAction } from "@/app/actions/reports";
import { getAttendanceOffSet, isAttendanceShown } from "@/lib/attendance-settings";

function chipClass(active: boolean): string {
  return `inline-flex min-h-12 items-center rounded-lg border px-4 text-sm font-semibold ${
    active
      ? "border-brand-700 bg-brand-700 text-white"
      : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
  }`;
}

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; branch?: string }>;
}) {
  const { err, branch } = await searchParams;
  const supabase = await createClient();

  const { data: activeSemester } = await supabase
    .from("semesters")
    .select("*")
    .eq("is_active", true)
    .maybeSingle();

  if (!activeSemester) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm font-medium text-amber-900">
        Belum ada semester aktif.
      </div>
    );
  }

  const [{ data: reports }, { data: athletes }, { data: branches }, { data: coaches }, attendanceOff] =
    await Promise.all([
      supabase
        .from("semester_reports")
        .select(
          "id, athlete_id, branch_id, age_group_ku, commitment_percentage, status, published_at, evaluator_name"
        )
        .eq("semester_id", activeSemester.id)
        .order("updated_at", { ascending: false }),
      supabase.from("athletes").select("id, full_name, branch_id, coach_id, is_active"),
      supabase.from("branches").select("id, name").order("name"),
      supabase.from("profiles").select("id, full_name, is_active").eq("role", "coach"),
      getAttendanceOffSet(supabase),
    ]);

  const branchList = branches ?? [];
  const selectedBranchId =
    branch && branchList.some((b) => b.id === branch) ? branch : null;
  const branchMap = new Map(branchList.map((b) => [b.id, b.name]));
  const coachMap = new Map(
    (coaches ?? []).map((c) => [
      c.id,
      c.is_active ? c.full_name : `${c.full_name} (Nonaktif)`,
    ])
  );

  const athleteList = (athletes ?? []).filter(
    (a) => !selectedBranchId || a.branch_id === selectedBranchId
  );
  const athleteMap = new Map(athleteList.map((a) => [a.id, a]));
  const reportList = (reports ?? []).filter((r) => athleteMap.has(r.athlete_id));
  const reportByAthlete = new Map(reportList.map((r) => [r.athlete_id, r]));

  // Progres rapor per pelatih penanggung jawab (hanya atlet aktif)
  const progressMap = new Map<
    string,
    {
      key: string;
      coachName: string;
      total: number;
      published: number;
      draft: number;
      notCreated: number;
    }
  >();
  for (const a of athleteList) {
    if (!a.is_active) continue;
    const key = a.coach_id ?? "none";
    const row = progressMap.get(key) ?? {
      key,
      coachName: a.coach_id
        ? coachMap.get(a.coach_id) ?? "Pelatih tidak dikenal"
        : "Belum ada pelatih",
      total: 0,
      published: 0,
      draft: 0,
      notCreated: 0,
    };
    row.total += 1;
    const rep = reportByAthlete.get(a.id);
    if (!rep) row.notCreated += 1;
    else if (rep.status === "published") row.published += 1;
    else row.draft += 1;
    progressMap.set(key, row);
  }
  const progressRows = [...progressMap.values()].sort((x, y) =>
    x.coachName.localeCompare(y.coachName)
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

      <nav aria-label="Filter cabang" className="flex flex-wrap gap-2">
        <Link href="/admin/reports" className={chipClass(!selectedBranchId)}>
          Semua Cabang
        </Link>
        {branchList.map((b) => (
          <Link
            key={b.id}
            href={`/admin/reports?branch=${b.id}`}
            className={chipClass(selectedBranchId === b.id)}
          >
            {b.name}
          </Link>
        ))}
      </nav>

      <section className="card p-6">
        <h2 className="mb-4 text-lg font-bold text-slate-900">
          Progres E-Rapor per Pelatih
        </h2>
        {progressRows.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada atlet aktif.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="py-3 pr-4">Pelatih</th>
                  <th className="py-3 pr-4">Atlet</th>
                  <th className="py-3 pr-4">Terbit</th>
                  <th className="py-3 pr-4">Draf</th>
                  <th className="py-3">Belum Dibuat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {progressRows.map((row) => (
                  <tr key={row.key}>
                    <td data-label="Pelatih" className="py-3 pr-4 font-semibold text-slate-900">{row.coachName}</td>
                    <td data-label="Atlet" className="py-3 pr-4 font-mono text-slate-800">{row.total}</td>
                    <td data-label="Terbit" className="py-3 pr-4 font-mono text-emerald-800">{row.published}</td>
                    <td data-label="Draf" className="py-3 pr-4 font-mono text-amber-900">{row.draft}</td>
                    <td data-label="Belum Dibuat" className="py-3 font-mono text-slate-700">{row.notCreated}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card p-6">
        <h2 className="mb-1 text-lg font-bold text-slate-900">
          Kontrol Penerbitan E-Rapor
        </h2>
        <p className="mb-4 text-xs text-slate-500">
          Semester Aktif: {activeSemester.name} • Hanya Admin yang dapat membatalkan penerbitan (membuka kunci) rapor yang sudah terbit.
        </p>

        {reportList.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada rapor dibuat di semester ini.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="py-3 pr-4">Atlet</th>
                  <th className="py-3 pr-4">Cabang</th>
                  <th className="py-3 pr-4">Pelatih Evaluasi</th>
                  <th className="py-3 pr-4">KU</th>
                  <th className="py-3 pr-4">Komitmen</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportList.map((r) => {
                  const athlete = athleteMap.get(r.athlete_id);
                  return (
                    <tr key={r.id}>
                      <td data-label="Atlet" className="py-3 pr-4 font-semibold text-slate-900">
                        {athlete
                          ? athlete.is_active
                            ? athlete.full_name
                            : `${athlete.full_name} (Nonaktif)`
                          : "-"}
                      </td>
                      <td data-label="Cabang" className="py-3 pr-4 text-slate-700">
                        {(athlete && branchMap.get(athlete.branch_id)) ?? "-"}
                      </td>
                      <td data-label="Pelatih Evaluasi" className="py-3 pr-4 text-slate-700">{r.evaluator_name ?? "-"}</td>
                      <td data-label="KU" className="py-3 pr-4 text-slate-700">{r.age_group_ku}</td>
                      <td data-label="Komitmen" className="py-3 pr-4 font-mono text-slate-800">
                        {isAttendanceShown(attendanceOff, r.branch_id, activeSemester.id)
                          ? `${Number(r.commitment_percentage).toFixed(1)}%`
                          : "–"}
                      </td>
                      <td data-label="Status" className="py-3 pr-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            r.status === "published"
                              ? "bg-emerald-100 text-emerald-900"
                              : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {r.status === "published" ? "Terbit" : "Draf"}
                        </span>
                      </td>
                      <td data-label="Aksi" className="py-3">
                        <div className="flex flex-wrap gap-2">
                          <Link
                            href={`/reports/${r.id}`}
                            className="inline-flex min-h-12 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                          >
                            Lihat PDF
                          </Link>
                          {r.status === "published" && (
                            <form action={unpublishReportAction}>
                              <input type="hidden" name="id" value={r.id} />
                              <button
                                type="submit"
                                className="min-h-12 rounded-lg border border-amber-400 bg-amber-50 px-3 text-xs font-bold text-amber-950 hover:bg-amber-100"
                              >
                                Batalkan Terbit
                              </button>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
