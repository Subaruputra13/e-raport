import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAuth, ROLE_HOME } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateID, getCommitmentStatus, getEvaluatorSignatureName, POOL_COURSE_SHORT, TRAINING_POOL } from "@/lib/domain";
import {
  evaluateTargetStatus,
  formatDeltaMs,
  formatMsToSwimTime,
} from "@/lib/swim-time";
import {
  PHYSICAL_MENTAL_FIELDS,
  RACE_MECHANICS_FIELDS,
  STROKE_MASTERY_FIELDS,
} from "@/lib/report-rubric";
import { RadarChart } from "@/components/RadarChart";
import type {
  PhysicalMentalScores,
  RaceMechanicsScores,
  StrokeMasteryScores,
} from "@/types/database";
import { getAthletePhotoUrl } from "@/lib/athlete-photo";
import { getAttendanceOffSet, isAttendanceShown } from "@/lib/attendance-settings";
import { PrintButton } from "./PrintButton";

export default async function OfficialReportPdfPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { profile } = await requireAuth();
  const { id } = await params;
  const supabase = await createClient();

  // RLS memastikan Parent hanya dapat membaca rapor anaknya yang berstatus 'published'
  const { data: report } = await supabase
    .from("semester_reports")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!report) notFound();

  const [
    { data: athlete },
    { data: semester },
    { data: targets },
    { data: meetResults },
    { data: events },
    { data: coachProfile },
    { data: branch },
    attendanceOff,
  ] = await Promise.all([
    supabase.from("athletes").select("*").eq("id", report.athlete_id).single(),
    supabase.from("semesters").select("*").eq("id", report.semester_id).single(),
    supabase
      .from("semester_targets")
      .select("*")
      .eq("semester_id", report.semester_id)
      .eq("athlete_id", report.athlete_id)
      // Kolam 20m adalah catatan latihan pelatih, tidak pernah tampil di rapor
      .neq("pool_course", TRAINING_POOL),
    supabase
      .from("time_trials")
      .select("id, event_name, recorded_date, swim_event_id, pool_course, result_status, result_time_ms")
      .eq("semester_id", report.semester_id)
      .eq("athlete_id", report.athlete_id)
      .eq("source", "official_meet")
      .neq("pool_course", TRAINING_POOL)
      .order("recorded_date", { ascending: true }),
    supabase.from("swim_events").select("id, display_name, sort_order"),
    report.coach_id
      ? supabase
          .from("profiles")
          .select("full_name")
          .eq("id", report.coach_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    report.branch_id
      ? supabase
          .from("branches")
          .select("name")
          .eq("id", report.branch_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    getAttendanceOffSet(supabase),
  ]);

  if (!athlete || !semester) notFound();

  const photoUrl = await getAthletePhotoUrl(supabase, athlete.photo_path);
  const coachName = getEvaluatorSignatureName(report.evaluator_name, coachProfile?.full_name);
  const biodata: [string, string][] = [
    ["Nama Lengkap", athlete.full_name],
    [
      "Tempat, Tanggal Lahir",
      `${athlete.birth_place ? `${athlete.birth_place}, ` : ""}${formatDateID(athlete.birth_date)}`,
    ],
    ["Jenis Kelamin", athlete.gender === "male" ? "Putra" : "Putri"],
    ["Kelompok Umur (KU)", report.age_group_ku],
    ["Gaya Utama", athlete.main_stroke ?? "-"],
    ["Cabang", branch?.name ?? "-"],
    ["Pelatih", coachName],
  ];

  const eventMap = new Map((events ?? []).map((e) => [e.id, e]));
  const sortedTargets = [...(targets ?? [])].sort((a, b) => {
    if (a.pool_course !== b.pool_course) {
      return a.pool_course === "lcm_50m" ? -1 : 1;
    }
    return (
      (eventMap.get(a.swim_event_id)?.sort_order ?? 99) -
      (eventMap.get(b.swim_event_id)?.sort_order ?? 99)
    );
  });

  // Hasil kejuaraan dikelompokkan per nama event; ejaan huruf besar/kecil dan spasi tepi disamakan.
  const meetGroups = new Map<string, { name: string; date: string; results: NonNullable<typeof meetResults> }>();
  for (const r of meetResults ?? []) {
    const name = r.event_name.trim();
    const key = name.toLowerCase();
    const group = meetGroups.get(key);
    if (group) group.results.push(r);
    else meetGroups.set(key, { name, date: r.recorded_date, results: [r] });
  }
  const meets = [...meetGroups.values()];

  const raceScores = report.race_mechanics_scores as unknown as RaceMechanicsScores;
  const strokeScores = report.stroke_mastery_scores as unknown as StrokeMasteryScores;
  const physScores = report.physical_mental_scores as unknown as PhysicalMentalScores;

  const racePoints = RACE_MECHANICS_FIELDS.map((f) => ({
    label: f.shortLabel,
    value: raceScores[f.key] ?? 3,
  }));
  const strokePoints = STROKE_MASTERY_FIELDS.map((f) => ({
    label: f.shortLabel,
    value: strokeScores[f.key] ?? 3,
  }));
  const physPoints = PHYSICAL_MENTAL_FIELDS.map((f) => ({
    label: f.shortLabel,
    value: physScores[f.key] ?? 3,
  }));

  const commitment = getCommitmentStatus(Number(report.commitment_percentage));
  const totalScheduledSessions =
    report.pool_total_sessions + report.dryland_total_sessions;
  const totalAccountedSessions =
    report.pool_present_count +
    report.dryland_present_count +
    report.sick_count +
    report.permit_count +
    report.absent_count;
  const unrecordedSessions = Math.max(0, totalScheduledSessions - totalAccountedSessions);

  // Cabang yang belum menerapkan absensi pada semester rapor ini: bagian kehadiran
  // disembunyikan dan huruf bagian berikutnya bergeser maju.
  const showAttendance = isAttendanceShown(attendanceOff, report.branch_id, report.semester_id);
  const sectionLetter = (index: number) =>
    String.fromCharCode(65 + index - (showAttendance ? 0 : 1));

  const header = (
    <>
      {/* Kop & Logo Klub */}
      <header className="flex flex-col gap-3 border-b-2 border-brand-900 pb-4 sm:flex-row sm:items-center sm:justify-between print:flex-row print:items-center print:justify-between">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-swim.png"
            alt="Logo SF Winner Swimming Club"
            width={56}
            height={56}
            className="h-14 w-14 shrink-0 object-contain"
          />
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-brand-800">
              SF Winner Swimming Club
            </p>
            <h1 className="text-base font-extrabold leading-snug text-slate-900 sm:text-lg">
              RAPOR EVALUASI SEMESTER — KELOMPOK PRESTASI
            </h1>
            <p className="text-xs text-slate-600">
              {semester.name}
              {branch ? ` • ${branch.name}` : ""} • Periode {formatDateID(semester.start_date)} s/d{" "}
              {formatDateID(semester.end_date)}
            </p>
          </div>
        </div>
        <div className="flex justify-between gap-3 text-xs text-slate-600 sm:block sm:shrink-0 sm:text-right print:block print:text-right">
          <p className="font-bold text-slate-900">
            Status: {report.status === "published" ? "RESMI" : "DRAF"}
          </p>
          {report.published_at && (
            <p>Terbit: {formatDateID(report.published_at)}</p>
          )}
        </div>
      </header>
    </>
  );

  return (
    <div className="min-h-screen bg-slate-100 py-6 print:bg-white print:py-0">
      {/* Toolbar non-print */}
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4">
        <Link
          href={ROLE_HOME[profile.role]}
          className="inline-flex min-h-12 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          ← Kembali ke Portal
        </Link>
        <div className="flex items-center gap-2">
          {report.status === "draft" && (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
              PRATINJAU DRAF
            </span>
          )}
          <PrintButton />
        </div>
      </div>

      {/* Halaman 1: Biodata Atlet */}
      <article className="mx-auto w-full max-w-[210mm] bg-white p-4 shadow-sm sm:p-6 ring-1 ring-slate-200 print:max-w-none print:break-after-page print:p-0 print:shadow-none print:ring-0">
        {header}

        <section className="mt-8">
          <h2 className="text-center text-sm font-extrabold uppercase tracking-widest text-brand-900">
            Biodata Atlet
          </h2>
          <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row sm:items-start print:flex-row print:items-start">
            <div className="flex h-[40mm] w-[30mm] shrink-0 items-center justify-center overflow-hidden border border-slate-400 bg-slate-50 text-xs text-slate-500">
              {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl} alt={`Foto ${athlete.full_name}`} className="h-full w-full object-cover" />
              ) : (
                "Foto 3x4"
              )}
            </div>
            <table className="w-full text-sm">
              <tbody>
                {biodata.map(([label, value]) => (
                  <tr key={label} className="border-b border-slate-200 align-top">
                    <th scope="row" className="w-48 py-2 pr-3 text-left font-semibold text-slate-600">
                      {label}
                    </th>
                    <td className="py-2 font-bold text-slate-900">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </article>

      {/* Halaman 2: Evaluasi Semester (FR-15) */}
      <article className="mx-auto mt-6 w-full max-w-[210mm] bg-white p-4 shadow-sm sm:p-6 ring-1 ring-slate-200 print:mt-0 print:max-w-none print:p-0 print:shadow-none print:ring-0">
        {header}

        {/* Identitas singkat & Antropometri (bisa disembunyikan Admin per semester) */}
        {semester.show_report_identity && (
        <section className="mt-4 grid gap-1 sm:grid-cols-2 sm:gap-4 print:grid-cols-2 print:gap-4 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
          <div className="space-y-1">
            <p>
              <span className="font-semibold text-slate-600">Nama Atlet:</span>{" "}
              <span className="font-bold text-slate-900">{athlete.full_name}</span>
            </p>
            <p>
              <span className="font-semibold text-slate-600">Kelompok Umur (KU):</span>{" "}
              <span className="font-bold text-brand-900">{report.age_group_ku}</span>
            </p>
          </div>
          <div className="space-y-1">
            <p>
              <span className="font-semibold text-slate-600">Tinggi Badan:</span>{" "}
              {report.height_cm != null ? `${report.height_cm} cm` : "-"}
            </p>
            <p>
              <span className="font-semibold text-slate-600">Berat Badan:</span>{" "}
              {report.weight_kg != null ? `${report.weight_kg} kg` : "-"}
            </p>
            <p>
              <span className="font-semibold text-slate-600">Rentang Lengan (Arm Span):</span>{" "}
              {report.arm_span_cm != null ? `${report.arm_span_cm} cm` : "-"}
            </p>
          </div>
        </section>
        )}

        {/* Rekap Komitmen Kehadiran */}
        {showAttendance && (
        <section className="mt-4">
          <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-brand-900">
            A. Rekapitulasi Komitmen Kehadiran Latihan
          </h2>
          <div className="grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-4 print:grid-cols-4">
            <div className="rounded-lg border border-slate-200 p-2.5">
              <p className="text-slate-500">Latihan Air</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                {report.pool_present_count}/{report.pool_total_sessions}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-2.5">
              <p className="text-slate-500">Latihan Darat</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                {report.dryland_present_count}/{report.dryland_total_sessions}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-2.5">
              <p className="text-slate-500">Telat / Sakit / Izin</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                {report.late_count} / {report.sick_count} / {report.permit_count}
              </p>
              {unrecordedSessions > 0 && (
                <p className="mt-0.5 text-[10px] text-slate-500">
                  Belum tercatat: {unrecordedSessions} sesi
                </p>
              )}
            </div>
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-2.5">
              <p className="text-blue-800">Total Komitmen</p>
              <p className="mt-0.5 font-mono text-sm font-extrabold text-blue-950">
                {Number(report.commitment_percentage).toFixed(1)}%
              </p>
              <p className="text-[10px] font-semibold text-blue-800">{commitment.label}</p>
            </div>
          </div>
        </section>
        )}

        {/* Tabel Capaian Waktu per Ukuran Kolam */}
        <section className="mt-4">
          <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-brand-900">
            {sectionLetter(1)}. Capaian Waktu Target &amp; Limit (Dipisahkan per Ukuran Kolam)
          </h2>
          {sortedTargets.length === 0 ? (
            <p className="rounded border border-slate-200 p-3 text-xs text-slate-500">
              Belum ada nomor target tercatat pada semester ini.
            </p>
          ) : (
            <table className="data-table report-table w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-100 text-[11px] uppercase text-slate-700">
                  <th className="p-2">Nomor Lomba</th>
                  <th className="p-2">Kolam</th>
                  <th className="p-2">Awal</th>
                  <th className="p-2">Target</th>
                  <th className="p-2">Limit</th>
                  <th className="p-2">Terbaik</th>
                  <th className="p-2">Δt</th>
                  <th className="p-2">Evaluasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sortedTargets.map((t) => {
                  const ev = evaluateTargetStatus({
                    initialMs: t.initial_time_ms,
                    targetMs: t.target_time_ms,
                    limitMs: t.competition_limit_ms,
                    bestMs: t.best_time_ms,
                  });
                  return (
                    <tr key={t.id}>
                      <td data-label="Nomor Lomba" className="p-2 font-semibold text-slate-900">
                        {eventMap.get(t.swim_event_id)?.display_name ?? "-"}
                      </td>
                      <td data-label="Kolam" className="p-2 font-semibold">
                        {POOL_COURSE_SHORT[t.pool_course]}
                      </td>
                      <td data-label="Awal" className="p-2 font-mono">{formatMsToSwimTime(t.initial_time_ms)}</td>
                      <td data-label="Target" className="p-2 font-mono">{formatMsToSwimTime(t.target_time_ms)}</td>
                      <td data-label="Limit" className="p-2 font-mono">
                        {formatMsToSwimTime(t.competition_limit_ms)}
                      </td>
                      <td data-label="Terbaik" className="p-2 font-mono font-bold text-slate-900">
                        {formatMsToSwimTime(t.best_time_ms)}
                      </td>
                      <td data-label="Δt"
                        className={`p-2 font-mono font-bold ${
                          ev.deltaMs != null && ev.deltaMs < 0
                            ? "text-emerald-700"
                            : ev.deltaMs != null && ev.deltaMs > 0
                              ? "text-red-700"
                              : "text-slate-600"
                        }`}
                      >
                        {formatDeltaMs(ev.deltaMs)}
                      </td>
                      <td data-label="Evaluasi" className="p-2 font-semibold text-slate-800">
                        {ev.label}
                        {ev.isNewPb ? " ★ PB Baru" : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        {/* Riwayat Kejuaraan Resmi */}
        <section className="mt-4">
          <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-brand-900">
            {sectionLetter(2)}. Riwayat Kejuaraan yang Diikuti
          </h2>
          {meets.length === 0 ? (
            <p className="rounded border border-slate-200 p-3 text-xs text-slate-500">
              Belum ada kejuaraan resmi yang diikuti pada semester ini.
            </p>
          ) : (
            <div className="space-y-2">
              {meets.map((meet) => (
                <div key={meet.name.toLowerCase()} className="rounded-lg border border-slate-200 p-2.5 text-xs">
                  <p className="font-bold text-slate-900">
                    {meet.name}{" "}
                    <span className="font-normal text-slate-500">• {formatDateID(meet.date)}</span>
                  </p>
                  <ul className="mt-1 divide-y divide-slate-100">
                    {meet.results.map((r) => (
                      <li key={r.id} className="flex items-center justify-between gap-3 py-1">
                        <span className="text-slate-800">
                          {eventMap.get(r.swim_event_id)?.display_name ?? "-"}{" "}
                          <span className="text-slate-500">({POOL_COURSE_SHORT[r.pool_course]})</span>
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          {r.result_status === "valid"
                            ? formatMsToSwimTime(r.result_time_ms)
                            : r.result_status.toUpperCase()}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Radar Chart Evaluasi Teknik, Gaya & Fisik/Mental */}
        <section className="mt-5">
          <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-brand-900">
            {sectionLetter(3)}. Profil Kompetensi Teknik, Gaya &amp; Fisik-Mental (Skala 1–5)
          </h2>
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-3 print:grid-cols-3">
            <RadarChart title="Teknik Balap" points={racePoints} color="#1d4ed8" size={185} />
            <RadarChart title="Penguasaan Gaya" points={strokePoints} color="#047857" size={185} />
            <RadarChart title="Fisik & Mental" points={physPoints} color="#7c3aed" size={185} />
          </div>
        </section>

        {/* Evaluasi Naratif & Proyeksi */}
        <section className="mt-4 space-y-2 text-xs">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-brand-900">
            {sectionLetter(4)}. Evaluasi Pelatih &amp; Proyeksi Semester Depan
          </h2>
          <div className="rounded-lg border border-slate-200 p-3">
            <p className="font-bold text-slate-800">Catatan Evaluasi:</p>
            <p className="mt-0.5 whitespace-pre-line text-slate-700">
              {report.coach_evaluation_notes || "-"}
            </p>
            <p className="mt-2 font-bold text-slate-800">Fokus Latihan Semester Depan:</p>
            <p className="mt-0.5 whitespace-pre-line text-slate-700">
              {report.next_semester_focus || "-"}
            </p>
            <p className="mt-2 border-t border-slate-200 pt-2">
              <span className="font-bold text-slate-800">Proyeksi Nomor Lomba:</span>{" "}
              {report.focus_events_projection || "-"}
            </p>
          </div>
        </section>

        {/* Blok Tanda Tangan Resmi */}
        <footer className="mt-6 grid grid-cols-2 gap-4 pt-4 text-center text-xs sm:gap-8 print:gap-8">
          <div>
            <p className="text-slate-600">Pelatih Evaluasi</p>
            <div className="h-14" />
            <p className="font-bold text-slate-900 underline">{coachName}</p>
          </div>
          <div>
            <p className="text-slate-600">Mengetahui, Ketua Klub</p>
            <div className="h-14" />
            <p className="font-bold text-slate-900 underline">
              {semester.club_leader_name || "Ketua SF Winner Swimming Club"}
            </p>
          </div>
        </footer>
      </article>
    </div>
  );
}
