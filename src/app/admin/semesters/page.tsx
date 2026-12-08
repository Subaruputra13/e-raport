import { createClient } from "@/lib/supabase/server";
import { formatDateID } from "@/lib/domain";
import {
  setActiveSemesterAction,
  toggleReportOpenAction,
  toggleSemesterReportIdentityAction,
} from "@/app/actions/admin";
import { CreateSemesterForm } from "./CreateSemesterForm";
import { FormPanel } from "@/components/FormPanel";

export default async function AdminSemestersPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const { err } = await searchParams;
  const supabase = await createClient();
  const { data: semesters } = await supabase
    .from("semesters")
    .select("*")
    .order("start_date", { ascending: false });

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

      <FormPanel title="Tambah Periode Semester">
        <CreateSemesterForm />
      </FormPanel>

      <section className="card p-6">
        <h2 className="mb-4 text-lg font-bold text-slate-900">
          Daftar Semester ({semesters?.length ?? 0})
        </h2>
        <p className="-mt-2 mb-4 text-xs text-slate-500">
          Identitas &amp; antropometri adalah kotak Nama, KU, Tinggi, Berat, dan Rentang Lengan di halaman 2 rapor.
          Jika disembunyikan, berlaku untuk semua cabang pada semester itu. Datanya tetap tersimpan dan tetap bisa diisi pelatih.
        </p>

        {!semesters?.length ? (
          <p className="text-sm text-slate-500">Belum ada semester. Tambahkan satu lalu aktifkan.</p>
        ) : (
          <div className="space-y-3">
            {semesters.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-slate-900">{s.name}</h3>
                    {s.is_active && (
                      <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-semibold text-brand-800">
                        Semester Aktif
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        s.is_report_open
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      Rapor: {s.is_report_open ? "Dibuka" : "Ditutup"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Tahun KU: {s.academic_year} • {formatDateID(s.start_date)} s/d {formatDateID(s.end_date)}
                  </p>
                  {s.club_leader_name && (
                    <p className="mt-0.5 text-xs text-slate-500">Ketua Klub: {s.club_leader_name}</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {!s.is_active && (
                    <form action={setActiveSemesterAction}>
                      <input type="hidden" name="id" value={s.id} />
                      <button
                        type="submit"
                        className="min-h-12 rounded-lg bg-brand-700 px-4 text-xs font-semibold text-white hover:bg-brand-800"
                      >
                        Jadikan Aktif
                      </button>
                    </form>
                  )}

                  <form action={toggleReportOpenAction}>
                    <input type="hidden" name="id" value={s.id} />
                    <input
                      type="hidden"
                      name="next_open"
                      value={String(!s.is_report_open)}
                    />
                    <button
                      type="submit"
                      className={`min-h-12 rounded-lg px-4 text-xs font-semibold ${
                        s.is_report_open
                          ? "border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                          : "border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                      }`}
                    >
                      {s.is_report_open ? "Tutup Periode Rapor" : "Buka Periode Rapor"}
                    </button>
                  </form>

                  <form action={toggleSemesterReportIdentityAction}>
                    <input type="hidden" name="id" value={s.id} />
                    <input
                      type="hidden"
                      name="next_value"
                      value={String(!s.show_report_identity)}
                    />
                    <button
                      type="submit"
                      title="Kotak Nama, KU, Tinggi, Berat, dan Rentang Lengan di halaman 2 rapor (semua cabang)"
                      className={`min-h-12 rounded-lg border px-4 text-xs font-semibold ${
                        s.show_report_identity
                          ? "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                          : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                      }`}
                    >
                      {s.show_report_identity
                        ? "Identitas & Antropometri di Rapor: Tampil"
                        : "Identitas & Antropometri di Rapor: Disembunyikan"}
                    </button>
                  </form>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
