import type { SplitItem } from "@/types/database";

/**
 * Format deret angka kanan-ke-kiri menjadi MM:SS.cc (PRD FR-11 & NFR 2).
 * Contoh: "50" -> "00:00.50", "3410" -> "00:34.10", "11290" -> "01:12.90".
 */
export function formatDigitsToSwimTime(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(-6);
  if (!digits) return "";
  const padded = digits.padStart(6, "0");
  const mm = padded.slice(0, 2);
  const ss = padded.slice(2, 4);
  const cc = padded.slice(4, 6);
  return `${mm}:${ss}.${cc}`;
}

/** Konversi string MM:SS.cc ke milidetik (integer > 0). Return null jika tidak valid. */
export function parseSwimTimeToMs(formatted: string): number | null {
  const match = /^(\d{2}):(\d{2})\.(\d{2})$/.exec(formatted.trim());
  if (!match) return null;
  const mm = Number(match[1]);
  const ss = Number(match[2]);
  const cc = Number(match[3]);
  if (ss >= 60) return null;
  const ms = mm * 60_000 + ss * 1_000 + cc * 10;
  return ms > 0 ? ms : null;
}

/** Format milidetik ke MM:SS.cc (identik dengan fungsi SQL format_swim_time). */
export function formatMsToSwimTime(ms: number | null | undefined): string {
  if (ms == null || ms <= 0) return "-";
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.floor((ms % 60_000) / 1_000);
  const centis = Math.floor((ms % 1_000) / 10);
  return (
    String(minutes).padStart(2, "0") +
    ":" +
    String(seconds).padStart(2, "0") +
    "." +
    String(centis).padStart(2, "0")
  );
}

/** Format selisih waktu delta = t_akhir - t_awal (negatif = lebih cepat). */
export function formatDeltaMs(deltaMs: number | null | undefined): string {
  if (deltaMs == null) return "-";
  const sign = deltaMs < 0 ? "-" : deltaMs > 0 ? "+" : "";
  const abs = Math.abs(deltaMs);
  const seconds = Math.floor(abs / 1_000);
  const centis = Math.floor((abs % 1_000) / 10);
  return `${sign}${seconds}.${String(centis).padStart(2, "0")}s`;
}

/**
 * Hitung Lap Split tiap 50m dari daftar Cumulative Split (PRD Section 4.2).
 * L_1 = C_1, L_i = C_i - C_{i-1}. Memastikan kumulatif naik ketat.
 */
export function buildSplitsFromCumulative(
  cumulativeMsList: number[]
): { ok: true; splits: SplitItem[] } | { ok: false; error: string } {
  const splits: SplitItem[] = [];
  let prev = 0;

  for (let i = 0; i < cumulativeMsList.length; i++) {
    const cum = cumulativeMsList[i];
    if (!Number.isInteger(cum) || cum <= 0) {
      return { ok: false, error: `Waktu kumulatif ${(i + 1) * 50}m harus berupa waktu valid.` };
    }
    if (cum <= prev) {
      return {
        ok: false,
        error: `Waktu kumulatif ${(i + 1) * 50}m harus lebih besar dari ${i * 50}m.`,
      };
    }
    splits.push({
      distance_m: (i + 1) * 50,
      cumulative_ms: cum,
      lap_ms: cum - prev,
    });
    prev = cum;
  }

  return { ok: true, splits };
}

/** Jumlah input split 50m untuk tepi kolam (hanya untuk nomor 100m s/d 400m). */
export function getSplitCountForDistance(distanceM: number | null | undefined): number {
  if (!distanceM || distanceM < 100 || distanceM > 400) return 0;
  return distanceM / 50;
}

/** Validasi daftar Cumulative Split terhadap jarak lomba dan Waktu Akhir. */
export function validateTrialSplitsAndFinalTime(params: {
  distanceM: number;
  resultTimeMs: number;
  cumulativeSplitMs: number[];
}): { ok: true; splits: SplitItem[] } | { ok: false; error: string } {
  const { distanceM, resultTimeMs, cumulativeSplitMs } = params;
  if (cumulativeSplitMs.length === 0) {
    return { ok: true, splits: [] };
  }

  const expectedCount = distanceM / 50;
  if (distanceM < 100 || cumulativeSplitMs.length !== expectedCount) {
    return {
      ok: false,
      error: `Nomor ${distanceM}m membutuhkan tepat ${expectedCount} catatan waktu per 50m.`,
    };
  }

  const splitRes = buildSplitsFromCumulative(cumulativeSplitMs);
  if (!splitRes.ok) return splitRes;

  const lastSplitMs = cumulativeSplitMs[cumulativeSplitMs.length - 1];
  if (lastSplitMs !== resultTimeMs) {
    return {
      ok: false,
      error: `Waktu kumulatif terakhir (${formatMsToSwimTime(lastSplitMs)}) harus sama dengan Catatan Waktu Akhir (${formatMsToSwimTime(resultTimeMs)}).`,
    };
  }

  return splitRes;
}

export interface TargetEvaluation {
  label: string;
  tone: "slate" | "emerald" | "blue" | "amber" | "red";
  isNewPb: boolean;
  deltaMs: number | null;
}

/** Urutan prioritas label evaluasi otomatis per ukuran kolam (PRD Section 4.3). */
export function evaluateTargetStatus(params: {
  initialMs: number;
  targetMs: number;
  limitMs: number | null;
  bestMs: number | null;
}): TargetEvaluation {
  const { initialMs, targetMs, limitMs, bestMs } = params;

  if (bestMs == null) {
    return {
      label: "Belum Ada Catatan Waktu Valid",
      tone: "slate",
      isNewPb: false,
      deltaMs: null,
    };
  }

  const deltaMs = bestMs - initialMs;
  const isNewPb = bestMs < initialMs;

  if (bestMs <= targetMs && limitMs != null && bestMs <= limitMs) {
    return { label: "Target & Limit Tercapai", tone: "emerald", isNewPb, deltaMs };
  }
  if (bestMs <= targetMs) {
    return { label: "Target Tercapai", tone: "emerald", isNewPb, deltaMs };
  }
  if (limitMs != null && bestMs > targetMs && bestMs <= limitMs) {
    return {
      label: "Lolos Limit (Mendekati Target)",
      tone: "blue",
      isNewPb,
      deltaMs,
    };
  }
  if (bestMs < initialMs) {
    return {
      label: "Membaik / PB Semester (Perlu Peningkatan)",
      tone: "amber",
      isNewPb,
      deltaMs,
    };
  }
  return { label: "Perlu Evaluasi Khusus", tone: "red", isNewPb: false, deltaMs };
}
