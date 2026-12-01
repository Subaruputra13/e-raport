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
