import { requireAuth } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { deleteSemesterTargetAction } from "@/app/actions/coach";
import {
  evaluateTargetStatus,
  formatDeltaMs,
  formatMsToSwimTime,
} from "@/lib/swim-time";
import { TargetForm } from "./TargetForm";
import { FormPanel } from "@/components/FormPanel";
import { POOL_COURSE_LABEL, TRAINING_POOL_DISTANCE_M } from "@/lib/domain";
import { AthleteFilter } from "@/components/AthleteFilter";

const TONE_CLASS = {
  slate: "bg-slate-100 text-slate-700",
  emerald: "bg-emerald-100 text-emerald-900",
  blue: "bg-blue-100 text-blue-900",
  amber: "bg-amber-100 text-amber-900",
  red: "bg-red-100 text-red-900",
};

const NO_MATCH_ID = "00000000-0000-0000-0000-000000000000";

export default async function CoachTargetsPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; athlete?: string }>;
}) {
  const { userId } = await requireAuth(["coach"]);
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

  const [{ data: events }, { data: targets }] = await Promise.all([
    supabase
      .from("swim_events")
      .select("id, display_name, distance_m")
      // Nomor 20m hanya untuk time trial kolam latihan, tidak bisa dijadikan target
      .neq("distance_m", TRAINING_POOL_DISTANCE_M)
      .order("sort_order"),
    supabase
      .from("semester_targets")
      .select("*")
      .eq("semester_id", activeSemester.id)
      .in("athlete_id", myAthleteIds.length > 0 ? myAthleteIds : [NO_MATCH_ID])
      .order("updated_at", { ascending: false }),
  ]);

  const athleteMap = new Map(
    (athletes ?? []).map((a) => [
      a.id,
      a.is_active ? a.full_name : `${a.full_name} (Nonaktif)`,
    ])
  );
  const eventMap = new Map((events ?? []).map((e) => [e.id, e.display_name]));
  const shownTargets = (targets ?? []).filter(
    (t) => !selectedAthleteId || t.athlete_id === selectedAthleteId
  );
  const filterOptions = [...athleteMap].map(([id, name]) => ({
    id,
    label: `${name} (${(targets ?? []).filter((t) => t.athlete_id === id).length})`,
  }));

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

      <FormPanel title="Tetapkan Target & Limit Semester" defaultOpen>
        <p className="mb-4 text-xs text-slate-500">
          Semester Aktif: {activeSemester.name} • Dipisahkan per ukuran kolam 50m (LCM) &amp; 25m (SCM).
        </p>
        {myAthleteIds.length === 0 && (
          <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
            Anda belum memiliki atlet binaan. Minta Admin menetapkan pelatih penanggung jawab atlet.
          </p>
        )}
        <TargetForm
          semesterId={activeSemester.id}
          athletes={(athletes ?? []).filter((a) => a.is_active)}
          events={events ?? []}
          existingTargets={targets ?? []}
        />
      </FormPanel>

      <section className="card p-6">
        <h2 className="mb-4 text-lg font-bold text-slate-900">
          Target Atlet Binaan Saya ({shownTargets.length})
        </h2>

        <AthleteFilter options={filterOptions} selected={selectedAthleteId} />

        {!shownTargets.length ? (
          <p className="text-sm text-slate-500">{selectedAthleteId
              ? "Atlet ini belum punya target di semester ini."
              : "Belum ada target tercatat di semester ini."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="py-3 pr-4">Atlet &amp; Nomor</th>
                  <th className="py-3 pr-4">Kolam</th>
                  <th className="py-3 pr-4">Awal</th>
                  <th className="py-3 pr-4">Target / Limit</th>
                  <th className="py-3 pr-4">Terbaik (Δt)</th>
                  <th className="py-3 pr-4">Evaluasi Otomatis</th>
                  <th className="py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shownTargets.map((t) => {
                  const evalRes = evaluateTargetStatus({
                    initialMs: t.initial_time_ms,
                    targetMs: t.target_time_ms,
                    limitMs: t.competition_limit_ms,
                    bestMs: t.best_time_ms,
                  });
                  return (
                    <tr key={t.id} className="align-top">
                      <td data-label="Atlet & Nomor" className="py-3 pr-4">
                        <p className="font-semibold text-slate-900">
                          {athleteMap.get(t.athlete_id) ?? t.athlete_id}
                        </p>
                        <p className="text-xs text-slate-600">
                          {eventMap.get(t.swim_event_id) ?? t.swim_event_id}
                        </p>
                      </td>
                      <td data-label="Kolam" className="py-3 pr-4">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800">
                          {POOL_COURSE_LABEL[t.pool_course]}
                        </span>
                      </td>
                      <td data-label="Awal" className="py-3 pr-4 font-mono text-slate-800">
                        {formatMsToSwimTime(t.initial_time_ms)}
                      </td>
                      <td data-label="Target / Limit" className="py-3 pr-4 font-mono text-slate-800">
                        <p>{formatMsToSwimTime(t.target_time_ms)}</p>
                        {t.competition_limit_ms && (
                          <p className="text-xs text-slate-500">
                            Limit: {formatMsToSwimTime(t.competition_limit_ms)}
                          </p>
                        )}
                      </td>
                      <td data-label="Terbaik (Δt)" className="py-3 pr-4 font-mono">
                        <p className="font-bold text-slate-900">
                          {formatMsToSwimTime(t.best_time_ms)}
                        </p>
                        {evalRes.deltaMs !== null && (
                          <p
                            className={`text-xs font-bold ${
                              evalRes.deltaMs < 0
                                ? "text-emerald-700"
                                : evalRes.deltaMs > 0
                                  ? "text-red-700"
                                  : "text-slate-500"
                            }`}
                          >
                            {formatDeltaMs(evalRes.deltaMs)}
                          </p>
                        )}
                      </td>
                      <td data-label="Evaluasi Otomatis" className="py-3 pr-4">
                        <div className="flex flex-wrap gap-1.5">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${TONE_CLASS[evalRes.tone]}`}
                          >
                            {evalRes.label}
                          </span>
                          {evalRes.isNewPb && (
                            <span className="rounded-full bg-brand-700 px-2 py-1 text-xs font-bold text-white">
                              PB Baru
                            </span>
                          )}
                        </div>
                      </td>
                      <td data-label="Aksi" className="py-3">
                        <form action={deleteSemesterTargetAction}>
                          <input type="hidden" name="id" value={t.id} />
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
