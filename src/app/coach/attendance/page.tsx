import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCommitmentStatus } from "@/lib/domain";
import type {
  AttendanceStatusType,
  SessionTimeType,
  TrainingCategoryType,
} from "@/types/database";
import { AttendanceBoard } from "./AttendanceBoard";

export default async function CoachAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string }>;
}) {
  const { session: requestedSessionId } = await searchParams;
  const supabase = await createClient();

  const { data: activeSemester } = await supabase
    .from("semesters")
    .select("*")
    .eq("is_active", true)
    .maybeSingle();

  if (!activeSemester) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm font-medium text-amber-900">
        Belum ada semester aktif. Minta Admin mengaktifkan semester di panel Admin terlebih dahulu.
      </div>
    );
  }

  const [{ data: athletes }, { data: sessions }] = await Promise.all([
    supabase
      .from("athletes")
      .select("id, full_name, nickname, join_date")
      .eq("is_active", true)
      .order("full_name", { ascending: true }),
    supabase
      .from("training_sessions")
      .select("id, session_date, session_time, category, topic_notes")
      .eq("semester_id", activeSemester.id)
      .order("session_date", { ascending: false })
      .order("session_time", { ascending: false }),
  ]);

  const sessionList = sessions ?? [];
  const athleteList = athletes ?? [];
  const sessionIds = sessionList.map((s) => s.id);

  const { data: allAttendances } =
    sessionIds.length > 0
      ? await supabase
          .from("attendances")
          .select("session_id, athlete_id, status, notes")
          .in("session_id", sessionIds)
      : { data: [] };

  const attendanceRows = allAttendances ?? [];

  // Tentukan sesi yang sedang dibuka
  const today = new Date().toISOString().slice(0, 10);
  const selectedSession = requestedSessionId
    ? sessionList.find((s) => s.id === requestedSessionId) ?? null
    : sessionList.find(
        (s) =>
          s.session_date === today &&
          s.session_time === "sore" &&
          s.category === "pool"
      ) ?? null;

  const initialDate = selectedSession?.session_date ?? today;
  const initialTime: SessionTimeType = selectedSession?.session_time ?? "sore";
  const initialCategory: TrainingCategoryType = selectedSession?.category ?? "pool";
  const initialTopicNotes = selectedSession?.topic_notes ?? "";

  const initialRecords: Record<
    string,
    { status: AttendanceStatusType; notes: string }
  > = {};

  if (selectedSession) {
    for (const row of attendanceRows) {
      if (row.session_id === selectedSession.id) {
        initialRecords[row.athlete_id] = {
          status: row.status,
          notes: row.notes ?? "",
        };
      }
    }
  }

  // Hitung rekap komitmen per atlet sejak `join_date` (FR-08 / PRD Section 4.4)
  const attBySessionAthlete = new Map<string, AttendanceStatusType>();
  for (const row of attendanceRows) {
    attBySessionAthlete.set(`${row.session_id}:${row.athlete_id}`, row.status);
  }

  const commitmentRows = athleteList.map((athlete) => {
    let poolTotal = 0;
    let poolPresent = 0;
    let drylandTotal = 0;
    let drylandPresent = 0;
    let sick = 0;
    let permit = 0;
    let absent = 0;

    for (const s of sessionList) {
      if (s.session_date < athlete.join_date) continue;
      if (s.category === "pool") poolTotal += 1;
      else drylandTotal += 1;

      const st = attBySessionAthlete.get(`${s.id}:${athlete.id}`);
      if (st === "present") {
        if (s.category === "pool") poolPresent += 1;
        else drylandPresent += 1;
      } else if (st === "sick") {
        sick += 1;
      } else if (st === "permit") {
        permit += 1;
      } else if (st === "absent") {
        absent += 1;
      }
    }

    const totalScheduled = poolTotal + drylandTotal;
    const totalPresent = poolPresent + drylandPresent;
    const percentage =
      totalScheduled > 0
        ? Math.round((totalPresent / totalScheduled) * 10000) / 100
        : 0;

    return {
      athlete,
      poolTotal,
      poolPresent,
      drylandTotal,
      drylandPresent,
      sick,
      permit,
      absent,
      percentage,
      badge: getCommitmentStatus(percentage),
    };
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Absensi Cepat Tepi Kolam (FR-06 &amp; FR-07)
          </h2>
          <p className="text-sm text-slate-600">
            Semester Aktif:{" "}
            <span className="font-semibold text-slate-900">{activeSemester.name}</span>
          </p>
        </div>
        {requestedSessionId && (
          <Link
            href="/coach/attendance"
            className="inline-flex min-h-12 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-100"
          >
            + Sesi Baru Hari Ini
          </Link>
        )}
      </div>

      <AttendanceBoard
        key={selectedSession?.id ?? "new"}
        semesterId={activeSemester.id}
        athletes={athleteList}
        initialDate={initialDate}
        initialTime={initialTime}
        initialCategory={initialCategory}
        initialTopicNotes={initialTopicNotes}
        initialRecords={initialRecords}
      />

      {/* Rekap Kehadiran Adil Berbasis join_date (FR-08) */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="mb-1 text-lg font-bold text-slate-900">
          Rekap Komitmen Semester ({activeSemester.name})
        </h3>
        <p className="mb-4 text-xs text-slate-500">
          Dihitung hanya dari sesi latihan sejak tanggal bergabung (join_date) tiap atlet.
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="py-3 pr-4">Atlet</th>
                <th className="py-3 pr-4">Air</th>
                <th className="py-3 pr-4">Darat</th>
                <th className="py-3 pr-4">S / I / A</th>
                <th className="py-3 pr-4">Komitmen</th>
                <th className="py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {commitmentRows.map((row) => (
                <tr key={row.athlete.id}>
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-slate-900">{row.athlete.full_name}</p>
                    <p className="text-xs text-slate-500">Gabung {row.athlete.join_date}</p>
                  </td>
                  <td className="py-3 pr-4 font-mono text-slate-800">
                    {row.poolPresent}/{row.poolTotal}
                  </td>
                  <td className="py-3 pr-4 font-mono text-slate-800">
                    {row.drylandPresent}/{row.drylandTotal}
                  </td>
                  <td className="py-3 pr-4 font-mono text-slate-700">
                    {row.sick} / {row.permit} / {row.absent}
                  </td>
                  <td className="py-3 pr-4 font-mono font-bold text-slate-900">
                    {row.percentage.toFixed(1)}%
                  </td>
                  <td className="py-3">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        row.badge.tone === "emerald"
                          ? "bg-emerald-100 text-emerald-800"
                          : row.badge.tone === "amber"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-red-100 text-red-800"
                      }`}
                    >
                      {row.badge.label}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Riwayat Sesi Latihan */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="mb-4 text-lg font-bold text-slate-900">
          Riwayat Sesi Latihan ({sessionList.length})
        </h3>
        {sessionList.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada sesi latihan tercatat di semester ini.</p>
        ) : (
          <div className="space-y-2">
            {sessionList.slice(0, 20).map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {s.session_date} •{" "}
                    <span className="capitalize">{s.session_time}</span> •{" "}
                    {s.category === "pool" ? "Latihan Air" : "Latihan Darat"}
                  </p>
                  {s.topic_notes && (
                    <p className="text-xs text-slate-600">{s.topic_notes}</p>
                  )}
                </div>
                <Link
                  href={`/coach/attendance?session=${s.id}`}
                  className="inline-flex min-h-12 items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  Buka / Edit
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
