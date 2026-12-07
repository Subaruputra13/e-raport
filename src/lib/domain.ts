import type { PoolCourseType, UserRole } from "@/types/database";

export const ROLE_HOME: Record<UserRole, string> = {
  owner: "/owner",
  admin: "/admin",
  coach: "/coach",
  parent: "/parent",
};

export const ROLE_LABEL: Record<UserRole, string> = {
  owner: "Pemilik",
  admin: "Admin",
  coach: "Pelatih",
  parent: "Orang Tua",
};

export const POOL_COURSE_LABEL: Record<PoolCourseType, string> = {
  lcm_50m: "50m LCM",
  scm_25m: "25m SCM",
  pool_20m: "20m (Latihan)",
};

export const POOL_COURSE_SHORT: Record<PoolCourseType, string> = {
  lcm_50m: "50m",
  scm_25m: "25m",
  pool_20m: "20m",
};

/** Kolam 20m hanya untuk time trial latihan nomor 20m; tidak pernah masuk target maupun rapor. */
export const TRAINING_POOL: PoolCourseType = "pool_20m";
export const TRAINING_POOL_DISTANCE_M = 20;

/** Tanggal hari ini YYYY-MM-DD dalam zona waktu Asia/Jakarta (WIB) agar latihan pagi < 07:00 tidak mundur ke kemarin. */
export function getTodayJakarta(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Format tampilan tanggal dd/mm/yyyy. Menerima "YYYY-MM-DD" (hanya diurutkan ulang, tanpa zona waktu)
 * atau stempel waktu ISO (dikonversi ke WIB). Nilai kosong atau tak dikenal menghasilkan "-".
 */
export function formatDateID(value: string | null | undefined): string {
  if (!value) return "-";
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(parsed);
}

/** Ambil URL dasar portal dari env publik (tanpa garis miring penutup). */
export function getPortalUrl(): string | undefined {
  const url = process.env.NEXT_PUBLIC_APP_URL?.trim();
  return url ? url.replace(/\/+$/, "") : undefined;
}

/** Validasi input tinggi/berat/rentang lengan (opsional, mendukung koma/titik, rentang > 0 s/d 300). */
export function parseAnthropometryInput(
  raw: string | number | null | undefined,
  fieldLabel: string
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  const trimmed = String(raw).trim().replace(",", ".");
  if (!trimmed) return { ok: true, value: null };
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0 || num > 300) {
    return {
      ok: false,
      error: `${fieldLabel} harus berupa angka antara 0.1 hingga 300.`,
    };
  }
  return { ok: true, value: Math.round(num * 100) / 100 };
}

/**
 * Klasifikasi Kelompok Umur (KU) Akuatik Indonesia (PRD Section 4.1).
 * Menggunakan selisih tahun kalender tanpa melihat bulan/tanggal lahir.
 */
export function calculateKuGroup(
  birthDate: string,
  refYear: number = new Date().getFullYear()
): string {
  const birthYear = Number(birthDate.slice(0, 4));
  if (!birthYear || Number.isNaN(birthYear)) return "-";

  const age = refYear - birthYear;
  if (age <= 9) return "KU V (<= 9 Tahun)";
  if (age <= 11) return "KU IV (10-11 Tahun)";
  if (age <= 13) return "KU III (12-13 Tahun)";
  if (age <= 15) return "KU II (14-15 Tahun)";
  if (age <= 18) return "KU I (16-18 Tahun)";
  return "Senior (>= 19 Tahun)";
}

/** Normalisasi nomor HP Indonesia ke format 628xxx untuk tautan wa.me. */
export function normalizeWaPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

export function buildWhatsAppUrl(phone: string | null | undefined, message: string): string {
  const normalized = normalizeWaPhone(phone);
  const encoded = encodeURIComponent(message);
  return normalized
    ? `https://wa.me/${normalized}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function buildCredentialWaMessage(params: {
  fullName: string;
  email: string;
  tempPassword: string;
  roleLabel: string;
  portalUrl?: string;
}): string {
  const portalLine = params.portalUrl ? `\nPortal: ${params.portalUrl}` : "";
  return [
    `Halo ${params.fullName},`,
    `Akun Portal E-Rapor SF Winner Swimming Club (${params.roleLabel}) Anda telah siap.${portalLine}`,
    `Email: ${params.email}`,
    `Password Sementara: ${params.tempPassword}`,
    `Mohon segera login dan ganti kata sandi pada login pertama.`,
  ].join("\n");
}

/** Predikat komitmen kehadiran sesuai PRD Section 4.4. */
export function getCommitmentStatus(percentage: number): {
  label: string;
  tone: "emerald" | "amber" | "red";
} {
  if (percentage >= 90) {
    return { label: "Sangat Komitmen (Optimal)", tone: "emerald" };
  }
  if (percentage >= 80) {
    return { label: "Cukup Komitmen", tone: "amber" };
  }
  return { label: "Kurang (Perlu Evaluasi Komitmen)", tone: "red" };
}

/** Daftar pelatih yang berada di cabang tertentu (dipakai form penugasan atlet). */
export function filterCoachesByBranch<T extends { branch_id: string | null }>(
  coaches: T[],
  branchId: string
): T[] {
  if (!branchId) return [];
  return coaches.filter((c) => c.branch_id === branchId);
}

/** Nama yang tercetak pada tanda tangan "Pelatih Evaluasi" di PDF rapor. */
export function getEvaluatorSignatureName(
  evaluatorName: string | null | undefined,
  coachName: string | null | undefined
): string {
  return evaluatorName?.trim() || coachName?.trim() || "Pelatih Evaluasi SF Winner";
}
