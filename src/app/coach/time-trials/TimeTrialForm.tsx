"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveTimeTrialAction } from "@/app/actions/coach";
import { SwimTimeInput } from "@/components/SwimTimeInput";
import { getTodayJakarta, TRAINING_POOL, TRAINING_POOL_DISTANCE_M } from "@/lib/domain";
import {
  buildSplitsFromCumulative,
  formatMsToSwimTime,
  getSplitCountForDistance,
  parseSwimTimeToMs,
  validateTrialSplitsAndFinalTime,
} from "@/lib/swim-time";
import type {
  PoolCourseType,
  RecordSourceType,
  TrialResultStatusType,
} from "@/types/database";

interface EventOption {
  id: string;
  display_name: string;
  distance_m: number;
}

interface StoredTrialDraft {
  athleteId: string;
  swimEventId: string;
  poolCourse: PoolCourseType;
  recordedDate: string;
  source: RecordSourceType;
  eventName: string;
  resultStatus: TrialResultStatusType;
  resultTime: string;
  dqReason: string;
  cumulativeSplits: string[];
  notes: string;
}

const STATUS_OPTIONS: { value: TrialResultStatusType; label: string; active: string }[] = [
  { value: "valid", label: "Valid", active: "border-emerald-700 bg-emerald-600 text-white" },
  { value: "dq", label: "DQ", active: "border-red-700 bg-red-600 text-white" },
  { value: "dnf", label: "DNF", active: "border-amber-700 bg-amber-600 text-white" },
  { value: "dns", label: "DNS", active: "border-slate-700 bg-slate-700 text-white" },
];

const POOL_OPTIONS: { value: PoolCourseType; label: string }[] = [
  { value: "lcm_50m", label: "50m (LCM)" },
  { value: "scm_25m", label: "25m (SCM)" },
  { value: TRAINING_POOL, label: "20m (Latihan)" },
];

/** Nomor 20m hanya di kolam 20m, dan kolam 20m hanya untuk nomor 20m. */
function isEventForPool(event: EventOption, pool: PoolCourseType): boolean {
  return (event.distance_m === TRAINING_POOL_DISTANCE_M) === (pool === TRAINING_POOL);
}

export function TimeTrialForm({
  semesterId,
  athletes,
  events,
  hasPool20m,
  meetNameSuggestions,
}: {
  semesterId: string;
  athletes: { id: string; full_name: string }[];
  events: EventOption[];
  hasPool20m: boolean;
  meetNameSuggestions: string[];
}) {
  const router = useRouter();
  const today = getTodayJakarta();
  const storageKey = `sf-winner:tt-draft:${semesterId}`;
  const poolOptions = POOL_OPTIONS.filter((p) => hasPool20m || p.value !== TRAINING_POOL);

  const [athleteId, setAthleteId] = useState(athletes[0]?.id ?? "");
  const [swimEventId, setSwimEventId] = useState(
    events.find((e) => isEventForPool(e, "lcm_50m"))?.id ?? ""
  );
  const [poolCourse, setPoolCourse] = useState<PoolCourseType>("lcm_50m");
  const [recordedDate, setRecordedDate] = useState(today);
  const [source, setSource] = useState<RecordSourceType>("time_trial");
  const [eventName, setEventName] = useState("Time Trial Internal SF Winner");
  const [resultStatus, setResultStatus] = useState<TrialResultStatusType>("valid");
  const [resultTime, setResultTime] = useState("");
  const [dqReason, setDqReason] = useState("");
  const [cumulativeSplits, setCumulativeSplits] = useState<string[]>(() =>
    Array.from(
      {
        length: getSplitCountForDistance(
          events.find((e) => isEventForPool(e, "lcm_50m"))?.distance_m
        ),
      },
      () => ""
    )
  );
  const [notes, setNotes] = useState("");
  const [hasDraft, setHasDraft] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === swimEventId) ?? null,
    [events, swimEventId]
  );
  const poolEvents = useMemo(
    () => events.filter((e) => isEventForPool(e, poolCourse)),
    [events, poolCourse]
  );
  const isTrainingPool = poolCourse === TRAINING_POOL;

  function selectEvent(nextId: string) {
    setSwimEventId(nextId);
    const nextLen = getSplitCountForDistance(events.find((ev) => ev.id === nextId)?.distance_m);
    setCumulativeSplits((prev) => Array.from({ length: nextLen }, (_, i) => prev[i] ?? ""));
  }

  // Jaga pasangan kolam & nomor tetap cocok, termasuk setelah draf lokal dipulihkan
  useEffect(() => {
    if (isTrainingPool && !hasPool20m) {
      setPoolCourse("lcm_50m");
      return;
    }
    if (selectedEvent && !isEventForPool(selectedEvent, poolCourse)) {
      selectEvent(poolEvents[0]?.id ?? "");
    }
    // Kolam 20m hanya untuk time trial latihan, bukan kejuaraan resmi
    if (isTrainingPool && source !== "time_trial") {
      setSource("time_trial");
      setEventName("Time Trial Internal SF Winner");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poolCourse, swimEventId, source, hasPool20m]);

  // Jumlah split 50m hanya untuk nomor >= 100m (maks 8 split = 400m untuk input tepi kolam; 800/1500 opsional)
  const splitCount = useMemo(
    () => getSplitCountForDistance(selectedEvent?.distance_m),
    [selectedEvent]
  );

  // Pulihkan draf lokal & pantau status online/offline (NFR 1)
  useEffect(() => {
    setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const d = JSON.parse(raw) as StoredTrialDraft;
        if (d.athleteId) setAthleteId(d.athleteId);
        if (d.swimEventId) setSwimEventId(d.swimEventId);
        if (d.poolCourse) setPoolCourse(d.poolCourse);
        if (d.recordedDate) setRecordedDate(d.recordedDate);
        if (d.source) setSource(d.source);
        if (d.eventName) setEventName(d.eventName);
        if (d.resultStatus) setResultStatus(d.resultStatus);
        setResultTime(d.resultTime ?? "");
        setDqReason(d.dqReason ?? "");
        const draftEvent = events.find((ev) => ev.id === (d.swimEventId || events[0]?.id));
        const draftSplitLen = getSplitCountForDistance(draftEvent?.distance_m);
        const savedSplits = Array.isArray(d.cumulativeSplits) ? d.cumulativeSplits : [];
        setCumulativeSplits(
          Array.from({ length: draftSplitLen }, (_, i) => savedSplits[i] ?? "")
        );
        setNotes(d.notes ?? "");
        setHasDraft(true);
      }
    } catch {
      // ignore
    }

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [storageKey]);

  // Auto-save setiap perubahan input hasil/alasan/split ke localStorage
  useEffect(() => {
    if (!resultTime && !dqReason && !notes && cumulativeSplits.every((s) => !s)) {
      return;
    }
    try {
      const draft: StoredTrialDraft = {
        athleteId,
        swimEventId,
        poolCourse,
        recordedDate,
        source,
        eventName,
        resultStatus,
        resultTime,
        dqReason,
        cumulativeSplits,
        notes,
      };
      localStorage.setItem(storageKey, JSON.stringify(draft));
      setHasDraft(true);
    } catch {
      // ignore
    }
  }, [
    storageKey,
    athleteId,
    swimEventId,
    poolCourse,
    recordedDate,
    source,
    eventName,
    resultStatus,
    resultTime,
    dqReason,
    cumulativeSplits,
    notes,
  ]);

  // Pratinjau Lap Split otomatis saat pelatih mengisi cumulative split
  const splitPreview = useMemo(() => {
    if (splitCount === 0 || cumulativeSplits.every((s) => !s.trim())) return null;
    if (cumulativeSplits.some((s) => !s.trim())) return null;
    const msList = cumulativeSplits.map((s) => parseSwimTimeToMs(s));
    if (msList.some((v) => v === null)) return null;
    return buildSplitsFromCumulative(msList as number[]);
  }, [splitCount, cumulativeSplits]);

  function handleSplitChange(idx: number, val: string) {
    const prevLast = cumulativeSplits[splitCount - 1] ?? "";
    const next = [...cumulativeSplits];
    next[idx] = val;
    setCumulativeSplits(next);

    if (idx === splitCount - 1 && (resultTime === "" || resultTime === prevLast)) {
      setResultTime(val);
    }
  }

  function clearLocalDraft() {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
    setHasDraft(false);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);

    let resultTimeMs: number | null = null;
    let cumulativeMs: number[] = [];

    if (resultStatus === "valid") {
      resultTimeMs = parseSwimTimeToMs(resultTime);
      if (!resultTimeMs) {
        setMsg({ type: "err", text: "Waktu akhir wajib diisi dengan format valid (MM:SS.cc)." });
        return;
      }

      const anySplitFilled = cumulativeSplits.some((s) => s.trim().length > 0);
      if (anySplitFilled) {
        if (cumulativeSplits.some((s) => !s.trim())) {
          setMsg({ type: "err", text: "Lengkapi semua kolom waktu kumulatif per 50m atau kosongkan semuanya." });
          return;
        }
        const parsed = cumulativeSplits.map((s) => parseSwimTimeToMs(s));
        if (parsed.some((v) => v === null)) {
          setMsg({ type: "err", text: "Ada waktu kumulatif yang tidak valid." });
          return;
        }
        cumulativeMs = parsed as number[];
        const check = validateTrialSplitsAndFinalTime({
          distanceM: selectedEvent?.distance_m ?? 50,
          resultTimeMs,
          cumulativeSplitMs: cumulativeMs,
        });
        if (!check.ok) {
          setMsg({ type: "err", text: check.error });
          return;
        }
      }
    } else if (!dqReason.trim()) {
      setMsg({
        type: "err",
        text: `Isi alasan teknis untuk status ${resultStatus.toUpperCase()}.`,
      });
      return;
    }

    startTransition(async () => {
      try {
        const res = await saveTimeTrialAction({
          semesterId,
          athleteId,
          swimEventId,
          poolCourse,
          recordedDate,
          source,
          eventName,
          resultStatus,
          resultTimeMs,
          dqOrStatusReason: dqReason,
          cumulativeSplitMs: cumulativeMs,
          notes,
        });

        if (!res.ok) {
          setMsg({
            type: "err",
            text: `${res.error ?? "Gagal menyimpan."} Draf tetap aman di perangkat ini.`,
          });
          return;
        }

        clearLocalDraft();
        setResultTime("");
        setDqReason("");
        setNotes("");
        setCumulativeSplits(Array.from({ length: splitCount }, () => ""));
        setMsg({ type: "ok", text: "Hasil Time Trial berhasil disimpan & waktu terbaik diperbarui." });
        router.refresh();
      } catch {
        setMsg({
          type: "err",
          text: "Koneksi terputus. Draf tersimpan lokal — tekan Simpan / Kirim Ulang saat sinyal kembali.",
        });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {!isOnline && (
        <div className="rounded-lg border border-amber-400 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
          Tidak ada internet — draf input Time Trial tetap tersimpan lokal.
        </div>
      )}

      {hasDraft && !msg && (
        <div className="flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900">
          <span>Draf lokal tersimpan otomatis (belum dikirim).</span>
          <button
            type="button"
            onClick={() => {
              clearLocalDraft();
              setResultTime("");
              setDqReason("");
              setNotes("");
              setCumulativeSplits(Array.from({ length: splitCount }, () => ""));
            }}
            className="underline"
          >
            Bersihkan Draf
          </button>
        </div>
      )}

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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor="tt_athlete" className="mb-1 block text-sm font-semibold text-slate-800">
            Atlet
          </label>
          <select
            id="tt_athlete"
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
          <label htmlFor="tt_event" className="mb-1 block text-sm font-semibold text-slate-800">
            Nomor Lomba
          </label>
          <select
            id="tt_event"
            value={swimEventId}
            onChange={(e) => selectEvent(e.target.value)}
            required
            className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3 text-base"
          >
            {poolEvents.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.display_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="mb-1 block text-sm font-semibold text-slate-800">Ukuran Kolam</span>
          <div className={`grid gap-2 ${poolOptions.length > 2 ? "grid-cols-3" : "grid-cols-2"}`}>
            {poolOptions.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setPoolCourse(p.value)}
                className={`min-h-12 rounded-lg border text-sm font-bold ${
                  poolCourse === p.value
                    ? "border-brand-700 bg-brand-700 text-white"
                    : "border-slate-300 bg-white text-slate-800"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {isTrainingPool && (
            <p className="mt-1 text-xs text-slate-500">
              Catatan latihan pelatih. Tidak masuk rapor dan tidak terlihat oleh orang tua.
            </p>
          )}
        </div>

        <div>
          <label htmlFor="tt_date" className="mb-1 block text-sm font-semibold text-slate-800">
            Tanggal
          </label>
          <input
            id="tt_date"
            type="date"
            value={recordedDate}
            onChange={(e) => setRecordedDate(e.target.value)}
            required
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base"
          />
        </div>

        <div>
          <span className="mb-1 block text-sm font-semibold text-slate-800">Sumber</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setSource("time_trial");
                if (!eventName || eventName === "Kejuaraan Resmi") {
                  setEventName("Time Trial Internal SF Winner");
                }
              }}
              className={`min-h-12 rounded-lg border text-xs font-bold ${
                source === "time_trial"
                  ? "border-brand-700 bg-brand-700 text-white"
                  : "border-slate-300 bg-white text-slate-800"
              }`}
            >
              Time Trial
            </button>
            <button
              type="button"
              disabled={isTrainingPool}
              title={isTrainingPool ? "Kolam 20m hanya untuk time trial latihan" : undefined}
              onClick={() => {
                setSource("official_meet");
                if (eventName === "Time Trial Internal SF Winner") {
                  setEventName("");
                }
              }}
              className={`min-h-12 rounded-lg border text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
                source === "official_meet"
                  ? "border-brand-700 bg-brand-700 text-white"
                  : "border-slate-300 bg-white text-slate-800"
              }`}
            >
              Kejuaraan Resmi
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="tt_name" className="mb-1 block text-sm font-semibold text-slate-800">
            Nama Event
          </label>
          <input
            id="tt_name"
            type="text"
            value={eventName}
            onChange={(e) => setEventName(e.target.value)}
            required
            list={source === "official_meet" ? "tt_name_suggestions" : undefined}
            autoComplete="off"
            placeholder="Kejurda / Time Trial Internal"
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base"
          />
          {source === "official_meet" && meetNameSuggestions.length > 0 && (
            <>
              <datalist id="tt_name_suggestions">
                {meetNameSuggestions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
              <p className="mt-1 text-xs text-slate-500">
                Pilih nama kejuaraan dari daftar agar semua nomor lomba tergabung dalam satu kejuaraan di rapor.
              </p>
            </>
          )}
        </div>
      </div>

      {/* Status Hasil (Valid / DQ / DNF / DNS) */}
      <div>
        <span className="mb-1 block text-sm font-semibold text-slate-800">Status Hasil</span>
        <div className="grid grid-cols-4 gap-2">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setResultStatus(opt.value)}
              className={`min-h-12 rounded-lg border text-sm font-bold ${
                resultStatus === opt.value
                  ? opt.active
                  : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {resultStatus === "valid" ? (
        <div className="space-y-4">
          <div className="max-w-xs">
            <label htmlFor="tt_time" className="mb-1 block text-sm font-semibold text-slate-800">
              Catatan Waktu Akhir (MM:SS.cc)
            </label>
            <SwimTimeInput
              id="tt_time"
              value={resultTime}
              onChange={setResultTime}
              required
            />
            <p className="mt-1 text-xs text-slate-500">
              Ketik angka di numpad tanpa tanda baca, mis. 11290 → 01:12.90
            </p>
          </div>

          {splitCount > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="mb-2 text-sm font-bold text-slate-800">
                Waktu Kumulatif Stopwatch per 50m (Opsional — waktu tiap lap dihitung otomatis)
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: splitCount }, (_, i) => (
                  <div key={i}>
                    <label
                      htmlFor={`split_${i}`}
                      className="mb-1 block text-xs font-bold text-slate-600"
                    >
                      Kumulatif {(i + 1) * 50}m
                    </label>
                    <SwimTimeInput
                      id={`split_${i}`}
                      value={cumulativeSplits[i] ?? ""}
                      onChange={(val) => handleSplitChange(i, val)}
                      placeholder="00:00.00"
                    />
                  </div>
                ))}
              </div>

              {splitPreview && (
                <div className="mt-3">
                  {splitPreview.ok ? (
                    <div className="flex flex-wrap gap-2 text-xs font-mono">
                      {splitPreview.splits.map((sp) => (
                        <span
                          key={sp.distance_m}
                          className="rounded-md bg-white px-2.5 py-1 font-semibold text-slate-800 ring-1 ring-slate-200"
                        >
                          {sp.distance_m}m Lap: {formatMsToSwimTime(sp.lap_ms)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs font-semibold text-red-700">{splitPreview.error}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div>
          <label htmlFor="tt_dq" className="mb-1 block text-sm font-semibold text-slate-800">
            Alasan Teknis ({resultStatus.toUpperCase()})
          </label>
          <input
            id="tt_dq"
            type="text"
            value={dqReason}
            onChange={(e) => setDqReason(e.target.value)}
            required
            placeholder="Contoh: False start / Underwater > 15m / Sentuhan 1 tangan"
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
          <p className="mt-1 text-xs text-slate-500">
            Riwayat {resultStatus.toUpperCase()} disimpan untuk evaluasi tanpa memengaruhi PB atlet.
          </p>
        </div>
      )}

      <div>
        <label htmlFor="tt_notes" className="mb-1 block text-sm font-semibold text-slate-800">
          Catatan Tambahan (Opsional)
        </label>
        <input
          id="tt_notes"
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Kondisi start, pacing, atau catatan teknis"
          className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
        />
      </div>

      <button
        type="submit"
        disabled={isPending || athletes.length === 0}
        className="min-h-12 rounded-lg bg-brand-700 px-6 text-base font-bold text-white hover:bg-brand-800 disabled:opacity-60"
      >
        {isPending
          ? "Menyimpan..."
          : msg?.type === "err"
            ? "Kirim Ulang Hasil"
            : "Simpan Hasil Time Trial"}
      </button>
    </form>
  );
}
