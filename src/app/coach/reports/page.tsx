import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { calculateKuGroup } from "@/lib/domain";

export default async function CoachReportsPage() {
  const { userId } = await requireAuth(["coach"]);
  const supabase = await createClient();

  const { data: activeSemester } = await supabase
    .from("semesters")
    .select("*")
    .eq("is_active", true)
    .maybeSingle();

  if (!activeSemester) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm font-medium text-amber-900">
        Belum ada semester aktif. Minta Admin mengaktifkan semester terlebih dahulu.
      </div>
    );
  }

  const [{ data: athletes }, { data: reports }] = await Promise.all([
    supabase
      .from("athletes")
      .select("id, full_name, nickname, birth_date")
      .eq("is_active", true)
      .eq("coach_id", userId)
      .order("full_name"),
    supabase
      .from("semester_reports")
      .select("id, athlete_id, status, published_at, commitment_percentage")
      .eq("semester_id", activeSemester.id),
  ]);

  const reportMap = new Map((reports ?? []).map((r) => [r.athlete_id, r]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            E-Rapor Semester (FR-12 – FR-14)
          </h2>
          <p className="text-sm text-slate-600">
            Semester Aktif:{" "}
            <span className="font-semibold text-slate-900">{activeSemester.name}</span>
          </p>
        </div>

        <span
          className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
            activeSemester.is_report_open
              ? "bg-emerald-100 text-emerald-900"
              : "bg-amber-100 text-amber-900"
          }`}
        >
          Periode Pengisian Rapor: {activeSemester.is_report_open ? "DIBUKA" : "DITUTUP"}
        </span>
      </div>

      {!activeSemester.is_report_open && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          Periode pengisian rapor sedang ditutup oleh Admin. Anda tetap dapat melihat rapor yang sudah terbit, tetapi belum bisa membuat atau mengedit draf.
        </div>
      )}

      <div className="card p-6">
        {(athletes ?? []).length === 0 && (
          <p className="mb-4 text-sm text-slate-600">
            Anda belum memiliki atlet binaan. Minta Admin menetapkan pelatih penanggung jawab atlet.
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="data-table w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="py-3 pr-4">Atlet Binaan</th>
                <th className="py-3 pr-4">KU ({activeSemester.academic_year})</th>
                <th className="py-3 pr-4">Status Rapor</th>
                <th className="py-3">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(athletes ?? []).map((a) => {
                const rep = reportMap.get(a.id);
                return (
                  <tr key={a.id}>
                    <td data-label="Atlet Binaan" className="py-3 pr-4 font-semibold text-slate-900">
                      {a.full_name}
                      {a.nickname ? ` (${a.nickname})` : ""}
                    </td>
                    <td data-label={`KU (${activeSemester.academic_year})`} className="py-3 pr-4 text-slate-700">
                      {calculateKuGroup(a.birth_date, activeSemester.academic_year)}
                    </td>
                    <td data-label="Status Rapor" className="py-3 pr-4">
                      {!rep ? (
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                          Belum Dibuat
                        </span>
                      ) : rep.status === "published" ? (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-900">
                          Published (Terkunci)
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
                          Draft
                        </span>
                      )}
                    </td>
                    <td data-label="Aksi" className="py-3">
                      <div className="flex flex-wrap gap-2">
                        <Link
                          href={`/coach/reports/${a.id}`}
                          className="inline-flex min-h-12 items-center rounded-lg bg-brand-700 px-4 text-xs font-bold text-white hover:bg-brand-800"
                        >
                          {rep?.status === "published"
                            ? "Detail & Kirim WA"
                            : rep
                              ? "Lanjutkan Draft"
                              : "Buat Rapor"}
                        </Link>
                        {rep && (
                          <Link
                            href={`/reports/${rep.id}`}
                            className="inline-flex min-h-12 items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                          >
                            Pratinjau / PDF
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
