import { requireAuth } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { deleteTimeTrialAction } from "@/app/actions/coach";
import { formatDateID, POOL_COURSE_LABEL, TRAINING_POOL_DISTANCE_M } from "@/lib/domain";
import { formatMsToSwimTime } from "@/lib/swim-time";
import type { SplitItem } from "@/types/database";
import { TimeTrialForm } from "./TimeTrialForm";
import { FormPanel } from "@/components/FormPanel";
import { AthleteFilter } from "@/components/AthleteFilter";

const NO_MATCH_ID = "00000000-0000-0000-0000-000000000000";

export default async function CoachTimeTrialsPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; athlete?: string }>;
}) {
  const { userId, profile } = await requireAuth(["coach"]);
  const { err, athlete } = await searchParams;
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

  // Hanya atlet binaan pelatih ini (termasuk yang nonaktif agar namanya tetap tampil)
  const { data: athletes } = await supabase
    .from("athletes")
    .select("id, full_name, is_active")
    .eq("coach_id", userId)
    .order("full_name");

  const myAthleteIds = (athletes ?? []).map((a) => a.id);
  // Abaikan id dari alamat halaman yang bukan atlet binaan pelatih ini
  const selectedAthleteId = athlete && myAthleteIds.includes(athlete) ? athlete : "";

  const [{ data: events }, { data: trials }, { data: pastMeets }, { data: branch }] = await Promise.all([
    supabase
      .from("swim_events")
      .select("id, display_name, distance_m")
      .order("sort_order"),
    supabase
      .from("time_trials")
      .select("*")
      .eq("semester_id", activeSemester.id)
      .in(
        "athlete_id",
        selectedAthleteId
          ? [selectedAthleteId]
          : myAthleteIds.length > 0
            ? myAthleteIds
            : [NO_MATCH_ID]
      )
      .order("recorded_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50),
    // Nama kejuaraan yang pernah diinput (semua semester), untuk saran di form
    supabase
      .from("time_trials")
      .select("event_name")
      .eq("source", "official_meet")
      .order("created_at", { ascending: false })
      .limit(200),
    profile.branch_id
      ? supabase
          .from("branches")
          .select("has_pool_20m")
          .eq("id", profile.branch_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const hasPool20m = branch?.has_pool_20m ?? false;
  // Nomor 20m hanya relevan untuk cabang yang punya kolam 20m
  const availableEvents = (events ?? []).filter(
    (e) => hasPool20m || e.distance_m !== TRAINING_POOL_DISTANCE_M
  );

  // Satu nama per ejaan (huruf besar/kecil diabaikan); yang terbaru dipertahankan
  const meetNameSuggestions = [
    ...new Map(
      (pastMeets ?? [])
        .map((m) => m.event_name.trim())
        .filter(Boolean)
        .map((name) => [name.toLowerCase(), name] as const)
        .reverse()
    ).values(),
  ].reverse();

  const athleteMap = new Map(
    (athletes ?? []).map((a) => [
      a.id,
      a.is_active ? a.full_name : `${a.full_name} (Nonaktif)`,
    ])
  );
  const eventMap = new Map((events ?? []).map((e) => [e.id, e.display_name]));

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

      <FormPanel title="Input Time Trial & Kejuaraan Resmi" defaultOpen>
        <p className="mb-4 text-xs text-slate-500">
          Semester Aktif: {activeSemester.name} • Waktu terbaik pada Target Semester diperbarui otomatis.
          {hasPool20m &&
            " Catatan kolam 20m hanya untuk pelatih dan tidak tampil di rapor maupun halaman orang tua."}
        </p>
        {myAthleteIds.length === 0 && (
          <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
            Anda belum memiliki atlet binaan. Minta Admin menetapkan pelatih penanggung jawab atlet.
          </p>
        )}
        <TimeTrialForm
          semesterId={activeSemester.id}
          athletes={(athletes ?? []).filter((a) => a.is_active)}
          events={availableEvents}
          hasPool20m={hasPool20m}
          meetNameSuggestions={meetNameSuggestions}
        />
      </FormPanel>

      <section className="card p-6">
        <h2 className="mb-4 text-lg font-bold text-slate-900">
          Riwayat Time Trial Atlet Binaan Saya ({trials?.length ?? 0})
        </h2>

        <AthleteFilter
          options={[...athleteMap].map(([id, label]) => ({ id, label }))}
          selected={selectedAthleteId}
        />

        {!trials?.length ? (
          <p className="text-sm text-slate-500">{selectedAthleteId
              ? "Atlet ini belum punya catatan waktu di semester ini."
              : "Belum ada catatan waktu di semester ini."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="py-3 pr-4">Tanggal &amp; Event</th>
                  <th className="py-3 pr-4">Atlet &amp; Nomor</th>
                  <th className="py-3 pr-4">Kolam</th>
                  <th className="py-3 pr-4">Hasil / Waktu Lap</th>
                  <th className="py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trials.map((tr) => {
                  const splits = Array.isArray(tr.splits_json)
                    ? (tr.splits_json as unknown as SplitItem[])
                    : [];
                  return (
                    <tr key={tr.id} className="align-top">
                      <td data-label="Tanggal & Event" className="py-3 pr-4">
                        <p className="font-semibold text-slate-900">{formatDateID(tr.recorded_date)}</p>
                        <p className="text-xs text-slate-600">{tr.event_name}</p>
                        <span className="mt-0.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {tr.source === "official_meet" ? "Kejuaraan Resmi" : "Time Trial"}
                        </span>
                      </td>
                      <td data-label="Atlet & Nomor" className="py-3 pr-4">
                        <p className="font-semibold text-slate-900">
                          {athleteMap.get(tr.athlete_id) ?? tr.athlete_id}
                        </p>
                        <p className="text-xs text-slate-600">
                          {eventMap.get(tr.swim_event_id) ?? tr.swim_event_id}
                        </p>
                      </td>
                      <td data-label="Kolam" className="py-3 pr-4">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800">
                          {POOL_COURSE_LABEL[tr.pool_course]}
                        </span>
                      </td>
                      <td data-label="Hasil / Waktu Lap" className="py-3 pr-4">
                        {tr.result_status === "valid" ? (
                          <div>
                            <p className="font-mono text-base font-bold text-slate-900">
                              {formatMsToSwimTime(tr.result_time_ms)}
                            </p>
                            {splits.length > 0 && (
                              <p className="mt-1 font-mono text-xs text-slate-600">
                                Lap:{" "}
                                {splits
                                  .map((s) => `${s.distance_m}m ${formatMsToSwimTime(s.lap_ms)}`)
                                  .join(" • ")}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div>
                            <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold uppercase text-red-800">
                              {tr.result_status}
                            </span>
                            {tr.dq_or_status_reason && (
                              <p className="mt-1 text-xs text-slate-700">
                                {tr.dq_or_status_reason}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td data-label="Aksi" className="py-3">
                        <form action={deleteTimeTrialAction}>
                          <input type="hidden" name="id" value={tr.id} />
                          <button
                            type="submit"
                            className="min-h-12 rounded-lg border border-red-300 bg-red-50 px-3 text-xs font-semibold text-red-800 hover:bg-red-100"
                          >
                            Hapus
                          </button>
                        </form>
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
