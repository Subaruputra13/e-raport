"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveSemesterReportAction } from "@/app/actions/reports";
import { parseAnthropometryInput } from "@/lib/domain";
import {
  PHYSICAL_MENTAL_FIELDS,
  RACE_MECHANICS_FIELDS,
  RUBRIC_SCALE,
  STROKE_MASTERY_FIELDS,
} from "@/lib/report-rubric";
import type {
  PhysicalMentalScores,
  RaceMechanicsScores,
  ReportStatusType,
  StrokeMasteryScores,
} from "@/types/database";

type ScoreValue = 1 | 2 | 3 | 4 | 5;

function ScoreSelector<T extends object>({
  title,
  fields,
  scores,
  disabled,
  onChange,
}: {
  title: string;
  fields: { key: keyof T; label: string }[];
  scores: T;
  disabled: boolean;
  onChange: (key: keyof T, val: ScoreValue) => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <h3 className="mb-4 text-base font-bold text-slate-900">{title}</h3>
      <div className="space-y-4">
        {fields.map((f) => {
          const val = scores[f.key] as unknown as ScoreValue;
          return (
            <div
              key={String(f.key)}
              className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="text-sm font-semibold text-slate-800">{f.label}</span>
              <div className="grid grid-cols-5 gap-2">
                {([1, 2, 3, 4, 5] as ScoreValue[]).map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange(f.key, n)}
                    className={`min-h-12 min-w-12 rounded-lg border text-sm font-bold ${
                      val === n
                        ? "border-blue-700 bg-blue-700 text-white"
                        : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                    } disabled:cursor-not-allowed disabled:opacity-60`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ReportEditor({
  semesterId,
  athleteId,
  ageGroupKu,
  isReportOpen,
  existingReportId,
  initialStatus,
  initialHeight,
  initialWeight,
  initialArmSpan,
  initialRaceMechanics,
  initialStrokeMastery,
  initialPhysicalMental,
  initialEvalNotes,
  initialNextFocus,
  initialProjection,
  initialReadiness,
  parentWaLinks,
}: {
  semesterId: string;
  athleteId: string;
  ageGroupKu: string;
  isReportOpen: boolean;
  existingReportId: string | null;
  initialStatus: ReportStatusType;
  initialHeight: string;
  initialWeight: string;
  initialArmSpan: string;
  initialRaceMechanics: RaceMechanicsScores;
  initialStrokeMastery: StrokeMasteryScores;
  initialPhysicalMental: PhysicalMentalScores;
  initialEvalNotes: string;
  initialNextFocus: string;
  initialProjection: string;
  initialReadiness: string;
  parentWaLinks: { name: string; relationship: string; waUrl: string }[];
}) {
  const router = useRouter();
  const [heightCm, setHeightCm] = useState(initialHeight);
  const [weightKg, setWeightKg] = useState(initialWeight);
  const [armSpanCm, setArmSpanCm] = useState(initialArmSpan);
  const [raceScores, setRaceScores] = useState<RaceMechanicsScores>(initialRaceMechanics);
  const [strokeScores, setStrokeScores] = useState<StrokeMasteryScores>(initialStrokeMastery);
  const [physScores, setPhysScores] = useState<PhysicalMentalScores>(initialPhysicalMental);
  const [evalNotes, setEvalNotes] = useState(initialEvalNotes);
  const [nextFocus, setNextFocus] = useState(initialNextFocus);
  const [projection, setProjection] = useState(initialProjection);
  const [readiness, setReadiness] = useState(initialReadiness);
  const [status, setStatus] = useState<ReportStatusType>(initialStatus);
  const [reportId, setReportId] = useState<string | null>(existingReportId);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const isLocked = status === "published" || !isReportOpen;

  function submit(targetStatus: ReportStatusType) {
    const hRes = parseAnthropometryInput(heightCm, "Tinggi badan (cm)");
    if (!hRes.ok) {
      setMsg({ type: "err", text: hRes.error });
      return;
    }
    const wRes = parseAnthropometryInput(weightKg, "Berat badan (kg)");
    if (!wRes.ok) {
      setMsg({ type: "err", text: wRes.error });
      return;
    }
    const aRes = parseAnthropometryInput(armSpanCm, "Rentang lengan (cm)");
    if (!aRes.ok) {
      setMsg({ type: "err", text: aRes.error });
      return;
    }

    if (
      targetStatus === "published" &&
      !window.confirm(
        "Publikasikan E-Rapor sekarang? Setelah terbit, rapor akan terkunci bagi Pelatih dan hanya Admin yang dapat membuka kunci revisi."
      )
    ) {
      return;
    }

    setMsg(null);
    startTransition(async () => {
      const res = await saveSemesterReportAction({
        semesterId,
        athleteId,
        ageGroupKu,
        heightCm: hRes.value,
        weightKg: wRes.value,
        armSpanCm: aRes.value,
        raceMechanicsScores: raceScores,
        strokeMasteryScores: strokeScores,
        physicalMentalScores: physScores,
        coachEvaluationNotes: evalNotes,
        nextSemesterFocus: nextFocus,
        focusEventsProjection: projection,
        competitionReadinessStatus: readiness,
        status: targetStatus,
      });

      if (!res.ok) {
        setMsg({ type: "err", text: res.error ?? "Gagal menyimpan rapor." });
        return;
      }

      setStatus(targetStatus);
      if (res.reportId) setReportId(res.reportId);
      setMsg({
        type: "ok",
        text:
          targetStatus === "published"
            ? "E-Rapor berhasil dipublikasikan dan dikunci. Orang tua kini dapat mengunduh PDF."
            : "Draft E-Rapor berhasil disimpan.",
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {status === "published" && (
        <div className="space-y-3 rounded-xl border border-emerald-300 bg-emerald-50 p-5 text-emerald-950">
          <p className="font-bold">
            Rapor berstatus PUBLISHED (Terkunci bagi Pelatih). Hubungi Admin bila butuh Unpublish untuk revisi.
          </p>
          <div className="flex flex-wrap gap-2">
            {reportId && (
              <Link
                href={`/reports/${reportId}`}
                className="inline-flex min-h-12 items-center rounded-lg bg-slate-900 px-4 text-sm font-bold text-white hover:bg-slate-800"
              >
                Buka &amp; Cetak PDF A4
              </Link>
            )}
            {parentWaLinks.map((p, idx) => (
              <a
                key={idx}
                href={p.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800"
              >
                Beritahu {p.relationship} ({p.name}) via WhatsApp
              </a>
            ))}
          </div>
          {parentWaLinks.length === 0 && (
            <p className="text-xs text-emerald-800">
              Belum ada akun Orang Tua yang terhubung ke atlet ini. Hubungkan di Admin → Relasi Ortu untuk tombol WhatsApp.
            </p>
          )}
        </div>
      )}

      {!isReportOpen && status !== "published" && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-semibold text-amber-900">
          Periode pengisian rapor sedang ditutup Admin. Form dalam mode baca saja.
        </div>
      )}

      {msg && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
            msg.type === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
              : "border-red-300 bg-red-50 text-red-900"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Panduan Rubrik 1-5 (PRD Section 4.5) */}
      <details className="rounded-xl border border-blue-200 bg-blue-50/70 p-4" open>
        <summary className="cursor-pointer text-sm font-bold text-blue-900">
          Panduan Rubrik Penilaian Skala 1–5 Kelompok Prestasi
        </summary>
        <div className="mt-3 grid gap-2 sm:grid-cols-5">
          {RUBRIC_SCALE.map((r) => (
            <div key={r.score} className="rounded-lg bg-white p-2.5 text-xs ring-1 ring-blue-100">
              <p className="font-bold text-blue-800">
                {r.score} — {r.title}
              </p>
              <p className="mt-1 text-slate-600">{r.desc}</p>
            </div>
          ))}
        </div>
      </details>

      {/* Antropometri (FR-12) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="mb-4 text-base font-bold text-slate-900">Antropometri Atlet</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="r_height" className="mb-1 block text-sm font-semibold text-slate-800">
              Tinggi Badan (cm)
            </label>
            <input
              id="r_height"
              type="number"
              step="0.1"
              min="1"
              max="300"
              disabled={isLocked}
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              placeholder="158.5"
              className="min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base disabled:bg-slate-100"
            />
          </div>
          <div>
            <label htmlFor="r_weight" className="mb-1 block text-sm font-semibold text-slate-800">
              Berat Badan (kg)
            </label>
            <input
              id="r_weight"
              type="number"
              step="0.1"
              min="1"
              max="300"
              disabled={isLocked}
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder="48.2"
              className="min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base disabled:bg-slate-100"
            />
          </div>
          <div>
            <label htmlFor="r_arm" className="mb-1 block text-sm font-semibold text-slate-800">
              Rentang Lengan / Arm Span (cm)
            </label>
            <input
              id="r_arm"
              type="number"
              step="0.1"
              min="1"
              max="300"
              disabled={isLocked}
              value={armSpanCm}
              onChange={(e) => setArmSpanCm(e.target.value)}
              placeholder="162.0"
              className="min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base disabled:bg-slate-100"
            />
          </div>
        </div>
      </section>

      {/* 3 Seksi Penilaian Rubrik 1-5 */}
      <ScoreSelector
        title="1. Evaluasi Teknik Balap (Race Mechanics)"
        fields={RACE_MECHANICS_FIELDS}
        scores={raceScores}
        disabled={isLocked}
        onChange={(k, v) => setRaceScores((prev) => ({ ...prev, [k]: v }))}
      />

      <ScoreSelector
        title="2. Penguasaan 4 Gaya Utama (Stroke Mastery)"
        fields={STROKE_MASTERY_FIELDS}
        scores={strokeScores}
        disabled={isLocked}
        onChange={(k, v) => setStrokeScores((prev) => ({ ...prev, [k]: v }))}
      />

      <ScoreSelector
        title="3. Kondisi Fisik & Mental Kompetisi"
        fields={PHYSICAL_MENTAL_FIELDS}
        scores={physScores}
        disabled={isLocked}
        onChange={(k, v) => setPhysScores((prev) => ({ ...prev, [k]: v }))}
      />

      {/* Evaluasi Naratif & Proyeksi (FR-13) */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-base font-bold text-slate-900">Evaluasi Naratif &amp; Proyeksi</h3>

        <div>
          <label htmlFor="r_eval" className="mb-1 block text-sm font-semibold text-slate-800">
            Catatan Evaluasi Pelatih Semester Ini
          </label>
          <textarea
            id="r_eval"
            rows={4}
            disabled={isLocked}
            value={evalNotes}
            onChange={(e) => setEvalNotes(e.target.value)}
            placeholder="Kekuatan utama atlet, progres teknik, serta catatan lomba semester ini..."
            className="w-full rounded-lg border border-slate-300 p-3 text-sm disabled:bg-slate-100"
          />
        </div>

        <div>
          <label htmlFor="r_next" className="mb-1 block text-sm font-semibold text-slate-800">
            Fokus Latihan Semester Depan
          </label>
          <textarea
            id="r_next"
            rows={3}
            disabled={isLocked}
            value={nextFocus}
            onChange={(e) => setNextFocus(e.target.value)}
            placeholder="Target perbaikan teknik, volume aerobik, atau konsistensi kehadiran..."
            className="w-full rounded-lg border border-slate-300 p-3 text-sm disabled:bg-slate-100"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="r_proj" className="mb-1 block text-sm font-semibold text-slate-800">
              Proyeksi Nomor Lomba Utama
            </label>
            <input
              id="r_proj"
              type="text"
              disabled={isLocked}
              value={projection}
              onChange={(e) => setProjection(e.target.value)}
              placeholder="50m & 100m Gaya Bebas, 50m Kupu-kupu"
              className="min-h-12 w-full rounded-lg border border-slate-300 px-3 text-sm disabled:bg-slate-100"
            />
          </div>

          <div>
            <label htmlFor="r_ready" className="mb-1 block text-sm font-semibold text-slate-800">
              Status Kesiapan Kejuaraan
            </label>
            <input
              id="r_ready"
              type="text"
              disabled={isLocked}
              value={readiness}
              onChange={(e) => setReadiness(e.target.value)}
              className="min-h-12 w-full rounded-lg border border-slate-300 px-3 text-sm disabled:bg-slate-100"
            />
          </div>
        </div>
      </section>

      {!isLocked && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={isPending}
            onClick={() => submit("draft")}
            className="min-h-12 rounded-lg border border-slate-400 bg-white px-6 text-base font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
          >
            {isPending ? "Menyimpan..." : "Simpan sebagai Draft"}
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => submit("published")}
            className="min-h-12 rounded-lg bg-emerald-700 px-6 text-base font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {isPending ? "Memproses..." : "Publikasikan & Kunci Rapor"}
          </button>
        </div>
      )}
    </div>
  );
}
