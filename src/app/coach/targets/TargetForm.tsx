"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  fetchAllTimePbAction,
  upsertSemesterTargetAction,
} from "@/app/actions/coach";
import { SwimTimeInput } from "@/components/SwimTimeInput";
import { formatMsToSwimTime, parseSwimTimeToMs } from "@/lib/swim-time";
import type { PoolCourseType } from "@/types/database";

export function TargetForm({
  semesterId,
  athletes,
  events,
  existingTargets,
}: {
  semesterId: string;
  athletes: { id: string; full_name: string }[];
  events: { id: string; display_name: string; distance_m: number }[];
  existingTargets: {
    athlete_id: string;
    swim_event_id: string;
    pool_course: PoolCourseType;
    initial_time_ms: number;
    target_time_ms: number;
    competition_limit_ms: number | null;
  }[];
}) {
  const router = useRouter();
  const [athleteId, setAthleteId] = useState(athletes[0]?.id ?? "");
  const [swimEventId, setSwimEventId] = useState(events[0]?.id ?? "");
  const [poolCourse, setPoolCourse] = useState<PoolCourseType>("lcm_50m");
  const [initialTime, setInitialTime] = useState("");
  const [targetTime, setTargetTime] = useState("");
  const [limitTime, setLimitTime] = useState("");
  const [pbHint, setPbHint] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Tarik otomatis All-Time PB saat atlet / nomor lomba / ukuran kolam berubah (FR-09)
  useEffect(() => {
    if (!athleteId || !swimEventId) return;
    let cancelled = false;

    const currentTarget = existingTargets.find(
      (t) =>
        t.athlete_id === athleteId &&
        t.swim_event_id === swimEventId &&
        t.pool_course === poolCourse
    );
    if (currentTarget) {
      setInitialTime(formatMsToSwimTime(currentTarget.initial_time_ms));
      setTargetTime(formatMsToSwimTime(currentTarget.target_time_ms));
      setLimitTime(
        currentTarget.competition_limit_ms
          ? formatMsToSwimTime(currentTarget.competition_limit_ms)
          : ""
      );
      setPbHint("Target sudah terdaftar di semester ini — silakan ubah lalu simpan.");
      return;
    }

    setTargetTime("");
    setLimitTime("");
    setPbHint("Memeriksa All-Time PB...");

    fetchAllTimePbAction(athleteId, swimEventId, poolCourse, semesterId)
      .then(({ pbMs }) => {
        if (cancelled) return;
        if (pbMs != null) {
          const formatted = formatMsToSwimTime(pbMs);
          setInitialTime(formatted);
          setPbHint(`Terisi otomatis dari All-Time PB: ${formatted} (dapat diedit)`);
        } else {
          setInitialTime("");
          setPbHint("Belum ada riwayat PB pada nomor & ukuran kolam ini. Isi manual.");
        }
      })
      .catch(() => {
        if (!cancelled) setPbHint(null);
      });

    return () => {
      cancelled = true;
    };
  }, [athleteId, swimEventId, poolCourse, existingTargets, semesterId]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);

    const initialMs = parseSwimTimeToMs(initialTime);
    const targetMs = parseSwimTimeToMs(targetTime);
    const limitMs = limitTime.trim() ? parseSwimTimeToMs(limitTime) : null;

    if (!initialMs) {
      setMsg({ type: "err", text: "Limit Awal / Baseline harus berupa waktu valid (MM:SS.cc)." });
      return;
    }
    if (!targetMs) {
      setMsg({ type: "err", text: "Target Pelatih harus berupa waktu valid (MM:SS.cc)." });
      return;
    }
    if (limitTime.trim() && !limitMs) {
      setMsg({ type: "err", text: "Limit Kompetisi tidak valid." });
      return;
    }

    startTransition(async () => {
      const res = await upsertSemesterTargetAction({
        semesterId,
        athleteId,
        swimEventId,
        poolCourse,
        initialTimeMs: initialMs,
        targetTimeMs: targetMs,
        competitionLimitMs: limitMs,
      });

      if (!res.ok) {
        setMsg({ type: "err", text: res.error ?? "Gagal menyimpan target." });
        return;
      }

      setMsg({ type: "ok", text: "Target semester berhasil disimpan." });
      setTargetTime("");
      setLimitTime("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {msg && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm font-semibold ${
            msg.type === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
              : "border-red-300 bg-red-50 text-red-900"
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="t_athlete" className="mb-1 block text-sm font-semibold text-slate-800">
            Atlet
          </label>
          <select
            id="t_athlete"
            value={athleteId}
            onChange={(e) => setAthleteId(e.target.value)}
            required
            className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3 text-base"
          >
            {athletes.map((a) => (
              <option key={a.id} value={a.id}>
                {a.full_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="t_event" className="mb-1 block text-sm font-semibold text-slate-800">
            Nomor Lomba
          </label>
          <select
            id="t_event"
            value={swimEventId}
            onChange={(e) => setSwimEventId(e.target.value)}
            required
            className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3 text-base"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.display_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="mb-1 block text-sm font-semibold text-slate-800">
            Ukuran Kolam
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPoolCourse("lcm_50m")}
              className={`min-h-12 rounded-lg border text-sm font-bold ${
                poolCourse === "lcm_50m"
                  ? "border-brand-700 bg-brand-700 text-white"
                  : "border-slate-300 bg-white text-slate-800"
              }`}
            >
              50m (LCM)
            </button>
            <button
              type="button"
              onClick={() => setPoolCourse("scm_25m")}
              className={`min-h-12 rounded-lg border text-sm font-bold ${
                poolCourse === "scm_25m"
                  ? "border-brand-700 bg-brand-700 text-white"
                  : "border-slate-300 bg-white text-slate-800"
              }`}
            >
              25m (SCM)
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="t_initial" className="mb-1 block text-sm font-semibold text-slate-800">
            Limit Awal / Baseline (t_awal)
          </label>
          <SwimTimeInput
            id="t_initial"
            value={initialTime}
            onChange={setInitialTime}
            required
          />
          {pbHint && <p className="mt-1 text-xs text-blue-700">{pbHint}</p>}
        </div>

        <div>
          <label htmlFor="t_target" className="mb-1 block text-sm font-semibold text-slate-800">
            Target Pelatih (t_target)
          </label>
          <SwimTimeInput
            id="t_target"
            value={targetTime}
            onChange={setTargetTime}
            required
          />
          <p className="mt-1 text-xs text-slate-500">Ketik angka saja, mis. 11290 → 01:12.90</p>
        </div>

        <div>
          <label htmlFor="t_limit" className="mb-1 block text-sm font-semibold text-slate-800">
            Limit Kompetisi (Opsional)
          </label>
          <SwimTimeInput
            id="t_limit"
            value={limitTime}
            onChange={setLimitTime}
            placeholder="Opsional"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={isPending || athletes.length === 0}
        className="min-h-12 rounded-lg bg-brand-700 px-6 text-base font-bold text-white hover:bg-brand-800 disabled:opacity-60"
      >
        {isPending ? "Menyimpan..." : "Simpan Target Semester"}
      </button>
    </form>
  );
}
