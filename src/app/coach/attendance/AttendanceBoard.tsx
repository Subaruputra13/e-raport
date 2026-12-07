"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  fetchAttendanceRecordsBySessionAction,
  saveAttendanceSessionAction,
} from "@/app/actions/coach";
import { formatDateID } from "@/lib/domain";
import type {
  AttendanceStatusType,
  SessionTimeType,
  TrainingCategoryType,
} from "@/types/database";

export interface AthleteItem {
  id: string;
  full_name: string;
  nickname: string | null;
  join_date: string;
}

export interface SessionMetaItem {
  id: string;
  session_date: string;
  session_time: SessionTimeType;
  category: TrainingCategoryType;
  topic_notes: string | null;
}

interface RecordEntry {
  status: AttendanceStatusType;
  notes: string;
}

interface StoredDraft {
  topicNotes: string;
  entries: Record<string, RecordEntry>;
  updatedAt: number;
}

const STATUS_META: {
  value: AttendanceStatusType;
  label: string;
  activeClass: string;
}[] = [
  {
    value: "present",
    label: "Hadir",
    activeClass: "border-emerald-700 bg-emerald-600 text-white",
  },
  {
    value: "late",
    label: "Telat",
    activeClass: "border-orange-700 bg-orange-500 text-white",
  },
  {
    value: "sick",
    label: "Sakit",
    activeClass: "border-amber-700 bg-amber-500 text-white",
  },
  {
    value: "permit",
    label: "Izin",
    activeClass: "border-blue-700 bg-blue-600 text-white",
  },
];

const STATUS_CYCLE: AttendanceStatusType[] = ["present", "late", "sick", "permit"];

function draftKey(
  semesterId: string,
  date: string,
  time: SessionTimeType,
  category: TrainingCategoryType
) {
  return `sf-winner:att:${semesterId}:${date}:${time}:${category}`;
}

export function AttendanceBoard({
  semesterId,
  athletes,
  sessions,
  initialDate,
  initialTime,
  initialCategory,
  initialTopicNotes,
  initialRecords,
}: {
  semesterId: string;
  athletes: AthleteItem[];
  sessions: SessionMetaItem[];
  initialDate: string;
  initialTime: SessionTimeType;
  initialCategory: TrainingCategoryType;
  initialTopicNotes: string;
  initialRecords: Record<string, RecordEntry>;
}) {
  const router = useRouter();
  const [sessionDate, setSessionDate] = useState(initialDate);
  const [sessionTime, setSessionTime] = useState<SessionTimeType>(initialTime);
  const [category, setCategory] = useState<TrainingCategoryType>(initialCategory);
  const [topicNotes, setTopicNotes] = useState(initialTopicNotes);
  const [entries, setEntries] = useState<Record<string, RecordEntry>>(initialRecords);
  const [hasLocalDraft, setHasLocalDraft] = useState(false);
  const [isLoadingSession, setIsLoadingSession] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [saveMsg, setSaveMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const currentKey = draftKey(semesterId, sessionDate, sessionTime, category);

  const eligibleAthletes = useMemo(
    () => athletes.filter((a) => a.join_date <= sessionDate),
    [athletes, sessionDate]
  );

  // Pantau status jaringan tepi kolam
  useEffect(() => {
    setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Pulihkan draf lokal atau muat sesi tersimpan dari DB saat berpindah tab/tanggal
  useEffect(() => {
    let cancelled = false;

    try {
      const raw = localStorage.getItem(currentKey);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredDraft;
        setTopicNotes(parsed.topicNotes ?? "");
        setEntries(parsed.entries ?? {});
        setHasLocalDraft(true);
        setIsLoadingSession(false);
        return;
      }
    } catch {
      // Abaikan jika storage diblokir browser
    }

    setHasLocalDraft(false);

    if (
      sessionDate === initialDate &&
      sessionTime === initialTime &&
      category === initialCategory
    ) {
      setTopicNotes(initialTopicNotes);
      setEntries(initialRecords);
      setIsLoadingSession(false);
      return;
    }

    const existing = sessions.find(
      (s) =>
        s.session_date === sessionDate &&
        s.session_time === sessionTime &&
        s.category === category
    );

    if (!existing) {
      setTopicNotes("");
      setEntries({});
      setIsLoadingSession(false);
      return;
    }

    setTopicNotes(existing.topic_notes ?? "");
    setIsLoadingSession(true);
    fetchAttendanceRecordsBySessionAction(existing.id)
      .then((res) => {
        if (cancelled) return;
        setEntries(res.ok ? res.records : {});
      })
      .catch(() => {
        if (!cancelled) setEntries({});
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSession(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    currentKey,
    sessionDate,
    sessionTime,
    category,
    sessions,
    initialDate,
    initialTime,
    initialCategory,
    initialTopicNotes,
    initialRecords,
  ]);

  function persistDraft(nextTopic: string, nextEntries: Record<string, RecordEntry>) {
    try {
      const payload: StoredDraft = {
        topicNotes: nextTopic,
        entries: nextEntries,
        updatedAt: Date.now(),
      };
      localStorage.setItem(currentKey, JSON.stringify(payload));
      setHasLocalDraft(true);
    } catch {
      // Abaikan quota error
    }
  }

  function setStatus(athleteId: string, status: AttendanceStatusType) {
    setSaveMsg(null);
    setEntries((prev) => {
      const next = {
        ...prev,
        [athleteId]: { status, notes: prev[athleteId]?.notes ?? "" },
      };
      persistDraft(topicNotes, next);
      return next;
    });
  }

  function cycleStatus(athleteId: string) {
    const current = entries[athleteId]?.status ?? "present";
    const nextStatus =
      STATUS_CYCLE[(STATUS_CYCLE.indexOf(current) + 1) % STATUS_CYCLE.length];
    setStatus(athleteId, nextStatus);
  }

  function setNote(athleteId: string, notes: string) {
    setEntries((prev) => {
      const next = {
        ...prev,
        [athleteId]: { status: prev[athleteId]?.status ?? "present", notes },
      };
      persistDraft(topicNotes, next);
      return next;
    });
  }

  function handleTopicChange(val: string) {
    setTopicNotes(val);
    persistDraft(val, entries);
  }

  function clearDraft() {
    try {
      localStorage.removeItem(currentKey);
    } catch {
      // ignore
    }
    setHasLocalDraft(false);
  }

  const counts = useMemo(() => {
    const c = { present: 0, late: 0, sick: 0, permit: 0, absent: 0 };
    for (const a of eligibleAthletes) {
      const st = entries[a.id]?.status ?? "present";
      c[st] += 1;
    }
    return c;
  }, [eligibleAthletes, entries]);

  function handleSave() {
    setSaveMsg(null);
    const records = eligibleAthletes.map((a) => ({
      athleteId: a.id,
      status: entries[a.id]?.status ?? "present",
      notes: entries[a.id]?.notes ?? "",
    }));

    startTransition(async () => {
      try {
        const res = await saveAttendanceSessionAction({
          semesterId,
          sessionDate,
          sessionTime,
          category,
          topicNotes,
          records,
        });

        if (!res.ok) {
          setSaveMsg({
            type: "err",
            text: `${res.error ?? "Gagal menyimpan."} Draf tetap aman di perangkat ini.`,
          });
          return;
        }

        clearDraft();
        setSaveMsg({
          type: "ok",
          text: `Absensi ${res.savedCount ?? 0} atlet berhasil disimpan.`,
        });
        router.refresh();
      } catch {
        setSaveMsg({
          type: "err",
          text: "Koneksi terputus. Draf tersimpan lokal — tekan Simpan / Kirim Ulang saat sinyal kembali.",
        });
      }
    });
  }

  return (
    <div className="space-y-5">
      {!isOnline && (
        <div
          role="alert"
          className="rounded-xl border border-amber-400 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900"
        >
          Tidak ada internet — perubahan absensi tetap tersimpan otomatis di perangkat ini.
        </div>
      )}

      {/* Pengaturan Sesi Latihan (FR-06) */}
      <div className="grid gap-3 card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="att_date" className="mb-1 block text-xs font-bold uppercase text-slate-600">
            Tanggal Sesi
          </label>
          <input
            id="att_date"
            type="date"
            value={sessionDate}
            onChange={(e) => setSessionDate(e.target.value)}
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base font-medium"
          />
        </div>

        <div>
          <span className="mb-1 block text-xs font-bold uppercase text-slate-600">
            Waktu
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(["pagi", "sore"] as SessionTimeType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSessionTime(t)}
                className={`min-h-12 rounded-lg border text-sm font-bold capitalize ${
                  sessionTime === t
                    ? "border-brand-700 bg-brand-700 text-white"
                    : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1 block text-xs font-bold uppercase text-slate-600">
            Kategori
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setCategory("pool")}
              className={`min-h-12 rounded-lg border text-sm font-bold ${
                category === "pool"
                  ? "border-brand-700 bg-brand-700 text-white"
                  : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
              }`}
            >
              Air (Kolam)
            </button>
            <button
              type="button"
              onClick={() => setCategory("dryland")}
              className={`min-h-12 rounded-lg border text-sm font-bold ${
                category === "dryland"
                  ? "border-brand-700 bg-brand-700 text-white"
                  : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
              }`}
            >
              Darat
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="att_topic" className="mb-1 block text-xs font-bold uppercase text-slate-600">
            Topik Latihan
          </label>
          <input
            id="att_topic"
            type="text"
            value={topicNotes}
            onChange={(e) => handleTopicChange(e.target.value)}
            placeholder="Aerobic 4000m / Core"
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base"
          />
        </div>
      </div>

      {/* Ringkasan Cepat + Indikator Draf Lokal */}
      <div className="flex flex-wrap items-center justify-between gap-3 card px-4 py-3">
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-900">
            Hadir: {counts.present}
          </span>
          <span className="rounded-full bg-orange-100 px-3 py-1 text-orange-900">
            Telat: {counts.late}
          </span>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">
            Sakit: {counts.sick}
          </span>
          <span className="rounded-full bg-blue-100 px-3 py-1 text-blue-900">
            Izin: {counts.permit}
          </span>
          {counts.absent > 0 && (
            <span className="rounded-full bg-red-100 px-3 py-1 text-red-900">
              Alpa (data lama): {counts.absent}
            </span>
          )}
        </div>

        {hasLocalDraft && (
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
            Draf lokal tersimpan (belum dikirim)
          </span>
        )}
      </div>

      {saveMsg && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
            saveMsg.type === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
              : "border-red-300 bg-red-50 text-red-900"
          }`}
        >
          {saveMsg.text}
        </div>
      )}

      {/* Daftar Quick-Tap Atlet (FR-07) */}
      {eligibleAthletes.length === 0 ? (
        <div className="card p-6 text-sm text-slate-600">
          Belum ada atlet aktif untuk tanggal {formatDateID(sessionDate)}. Jika atlet seharusnya
          sudah berlatih pada tanggal ini, minta Admin memeriksa tanggal bergabungnya.
        </div>
      ) : (
        <div className="space-y-3">
          {eligibleAthletes.map((athlete) => {
            const current = entries[athlete.id]?.status ?? "present";
            const note = entries[athlete.id]?.notes ?? "";
            return (
              <div
                key={athlete.id}
                className="card p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() => cycleStatus(athlete.id)}
                    className="min-h-12 text-left"
                    title="Ketuk untuk ganti status"
                  >
                    <p className="text-base font-bold text-slate-900">
                      {athlete.full_name}
                      {athlete.nickname ? ` (${athlete.nickname})` : ""}
                    </p>
                    <p className="text-xs text-slate-500">
                      Ketuk nama untuk ubah cepat
                    </p>
                  </button>

                  <div className="grid grid-cols-4 gap-2">
                    {STATUS_META.map((opt) => {
                      const active = current === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setStatus(athlete.id, opt.value)}
                          className={`min-h-12 min-w-12 rounded-lg border px-3 text-sm font-bold transition ${
                            active
                              ? opt.activeClass
                              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {current !== "present" && (
                  <div className="mt-3">
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(athlete.id, e.target.value)}
                      placeholder="Catatan opsional (misal: demam, ujian sekolah)"
                      className="min-h-12 w-full rounded-lg border border-slate-300 px-3 text-sm"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Tombol Simpan Tepi Kolam */}
      <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 md:bottom-3 flex flex-wrap gap-3 rounded-xl border border-slate-300 bg-white/95 p-3 shadow-md backdrop-blur">
        <button
          type="button"
          onClick={handleSave}
          disabled={isPending || isLoadingSession || eligibleAthletes.length === 0}
          className="min-h-12 flex-1 rounded-lg bg-brand-700 px-6 text-base font-bold text-white hover:bg-brand-800 disabled:opacity-60"
        >
          {isLoadingSession
            ? "Memuat data sesi..."
            : isPending
              ? "Menyimpan..."
              : saveMsg?.type === "err"
                ? "Kirim Ulang Absensi"
                : "Simpan Absensi Sesi"}
        </button>
      </div>
    </div>
  );
}
