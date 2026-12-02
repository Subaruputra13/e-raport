import type {
  PhysicalMentalScores,
  RaceMechanicsScores,
  StrokeMasteryScores,
} from "@/types/database";

export const RUBRIC_SCALE = [
  {
    score: 1 as const,
    title: "Perlu Pembinaan Dasar",
    desc: "Gerakan/kondisi masih sering salah secara fundamental atau berpotensi DQ.",
  },
  {
    score: 2 as const,
    title: "Mulai Berkembang",
    desc: "Memahami teknik dasar namun konsistensi hilang saat kelelahan atau kecepatan lomba.",
  },
  {
    score: 3 as const,
    title: "Kompeten (Standar Klub)",
    desc: "Menguasai teknik dan kapasitas fisik sesuai standar Kelompok Prestasi KU-nya.",
  },
  {
    score: 4 as const,
    title: "Mahir (Siap Kejurda/KRAPSI)",
    desc: "Eksekusi efisien di bawah tekanan lomba, menjadi kekuatan utama mencetak PB.",
  },
  {
    score: 5 as const,
    title: "Istimewa (Level Nasional)",
    desc: "Kualitas eksekusi sangat tajam, konsisten di kecepatan puncak, tolok ukur di KU-nya.",
  },
];

export const RACE_MECHANICS_FIELDS: {
  key: keyof RaceMechanicsScores;
  label: string;
  shortLabel: string;
}[] = [
  { key: "start_underwater", label: "Start & Underwater", shortLabel: "Start/UW" },
  { key: "stroke_efficiency_dps", label: "Efisiensi Kayuhan (DPS)", shortLabel: "DPS" },
  { key: "tempo_stroke_rate", label: "Tempo & Stroke Rate", shortLabel: "Tempo" },
  { key: "turn_push_off", label: "Pembalikan & Tolakan (Turn)", shortLabel: "Turn" },
  { key: "pacing_finish", label: "Pacing & Finish", shortLabel: "Finish" },
];

export const STROKE_MASTERY_FIELDS: {
  key: keyof StrokeMasteryScores;
  label: string;
  shortLabel: string;
}[] = [
  { key: "butterfly", label: "Gaya Kupu-kupu", shortLabel: "Kupu" },
  { key: "backstroke", label: "Gaya Punggung", shortLabel: "Punggung" },
  { key: "breaststroke", label: "Gaya Dada", shortLabel: "Dada" },
  { key: "freestyle", label: "Gaya Bebas", shortLabel: "Bebas" },
];

export const PHYSICAL_MENTAL_FIELDS: {
  key: keyof PhysicalMentalScores;
  label: string;
  shortLabel: string;
}[] = [
  { key: "aerobic_endurance", label: "Daya Tahan Aerobik", shortLabel: "Aerobik" },
  { key: "sprint_anaerobic_power", label: "Power Sprint / Anaerobik", shortLabel: "Sprint" },
  { key: "dryland_core_strength", label: "Kekuatan Darat & Core", shortLabel: "Core" },
  { key: "race_mentality", label: "Mentalitas Lomba", shortLabel: "Mental" },
  { key: "discipline_coachability", label: "Disiplin & Coachability", shortLabel: "Disiplin" },
];

export const DEFAULT_RACE_MECHANICS: RaceMechanicsScores = {
  start_underwater: 3,
  stroke_efficiency_dps: 3,
  tempo_stroke_rate: 3,
  turn_push_off: 3,
  pacing_finish: 3,
};

export const DEFAULT_STROKE_MASTERY: StrokeMasteryScores = {
  butterfly: 3,
  backstroke: 3,
  breaststroke: 3,
  freestyle: 3,
};

export const DEFAULT_PHYSICAL_MENTAL: PhysicalMentalScores = {
  aerobic_endurance: 3,
  sprint_anaerobic_power: 3,
  dryland_core_strength: 3,
  race_mentality: 3,
  discipline_coachability: 3,
};

export function buildReportPublishedWaMessage(params: {
  parentName: string;
  athleteName: string;
  semesterName: string;
  portalUrl?: string;
}): string {
  const portalLine = params.portalUrl ? `\nPortal: ${params.portalUrl}` : "";
  return [
    `Halo Bapak/Ibu ${params.parentName},`,
    `E-Rapor Evaluasi ${params.semesterName} untuk ananda ${params.athleteName} telah terbit di Portal SF Winner Swimming Club.`,
    `Silakan login ke portal untuk melihat progres waktu dan mengunduh PDF E-Rapor resmi.${portalLine}`,
  ].join("\n");
}
