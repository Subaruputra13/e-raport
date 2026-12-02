import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { unpublishReportAction } from "@/app/actions/reports";

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const { err } = await searchParams;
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

  const [{ data: reports }, { data: athletes }] = await Promise.all([
    supabase
      .from("semester_reports")
      .select("id, athlete_id, age_group_ku, commitment_percentage, status, published_at")
      .eq("semester_id", activeSemester.id)
      .order("updated_at", { ascending: false }),
    supabase.from("athletes").select("id, full_name"),
  ]);

  const athleteMap = new Map((athletes ?? []).map((a) => [a.id, a.full_name]));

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
        <h2 className="mb-1 text-lg font-bold text-slate-900">
          Kontrol Publikasi &amp; Unpublish E-Rapor (FR-14)
        </h2>
        <p className="mb-4 text-xs text-slate-500">
          Semester Aktif: {activeSemester.name} • Hanya Admin yang dapat membuka kunci (Unpublish) rapor yang sudah terbit.
        </p>

        {!reports?.length ? (
          <p className="text-sm text-slate-500">Belum ada rapor dibuat di semester ini.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="py-3 pr-4">Atlet</th>
                  <th className="py-3 pr-4">KU</th>
                  <th className="py-3 pr-4">Komitmen</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {athleteMap.get(r.athlete_id) ?? r.athlete_id}
                    </td>
                    <td className="py-3 pr-4 text-slate-700">{r.age_group_ku}</td>
                    <td className="py-3 pr-4 font-mono text-slate-800">
                      {Number(r.commitment_percentage).toFixed(1)}%
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          r.status === "published"
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {r.status === "published" ? "Published" : "Draft"}
                      </span>
                    </td>
                    <td className="py-3">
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
                              Unpublish (Buka Kunci)
                            </button>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
