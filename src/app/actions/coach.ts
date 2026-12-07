"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkAthleteOwnership } from "@/lib/athlete-access";
import { requireAuth } from "@/lib/auth";
import { formatDateID } from "@/lib/domain";
import { toUserError } from "@/lib/error-message";
import { createClient } from "@/lib/supabase/server";
import { validateTrialSplitsAndFinalTime } from "@/lib/swim-time";
import type {
  AttendanceStatusType,
  Json,
  PoolCourseType,
  RecordSourceType,
  SessionTimeType,
  TrainingCategoryType,
  TrialResultStatusType,
} from "@/types/database";

export interface SaveAttendancePayload {
  semesterId: string;
  sessionDate: string;
  sessionTime: SessionTimeType;
  category: TrainingCategoryType;
  topicNotes: string;
  records: {
    athleteId: string;
    status: AttendanceStatusType;
    notes: string;
  }[];
}

export interface SaveAttendanceResult {
  ok: boolean;
  error?: string;
  sessionId?: string;
  savedCount?: number;
}

const VALID_TIMES: SessionTimeType[] = ["pagi", "sore"];
const VALID_CATEGORIES: TrainingCategoryType[] = ["pool", "dryland"];
const VALID_STATUSES: AttendanceStatusType[] = ["present", "late", "sick", "permit"];
// Target semester & PB rapor hanya kolam resmi; kolam 20m khusus time trial latihan
const VALID_COURSES: PoolCourseType[] = ["lcm_50m", "scm_25m"];
const VALID_TRIAL_COURSES: PoolCourseType[] = [...VALID_COURSES, "pool_20m"];
const VALID_SOURCES: RecordSourceType[] = ["time_trial", "official_meet"];
const VALID_TRIAL_STATUSES: TrialResultStatusType[] = ["valid", "dq", "dnf", "dns"];

export async function saveAttendanceSessionAction(
  payload: SaveAttendancePayload
): Promise<SaveAttendanceResult> {
  const { userId, profile } = await requireAuth(["coach", "admin"]);
  const branchId = profile.branch_id;
  if (!branchId) {
    return { ok: false, error: "Akun Anda belum terhubung ke cabang. Hubungi Admin." };
  }

  if (!payload.semesterId || !payload.sessionDate) {
    return { ok: false, error: "Semester aktif dan tanggal sesi wajib diisi." };
  }
  if (!VALID_TIMES.includes(payload.sessionTime)) {
    return { ok: false, error: "Waktu sesi tidak valid." };
  }
  if (!VALID_CATEGORIES.includes(payload.category)) {
    return { ok: false, error: "Kategori sesi tidak valid." };
  }
  for (const r of payload.records) {
    if (!VALID_STATUSES.includes(r.status)) {
      return { ok: false, error: "Status kehadiran tidak valid." };
    }
  }

  const supabase = await createClient();

  const { data: semester } = await supabase
    .from("semesters")
    .select("start_date, end_date")
    .eq("id", payload.semesterId)
    .maybeSingle();

  if (!semester) {
    return { ok: false, error: "Semester tidak ditemukan." };
  }
  if (payload.sessionDate < semester.start_date || payload.sessionDate > semester.end_date) {
    return {
      ok: false,
      error: `Tanggal sesi harus berada dalam periode semester (${formatDateID(semester.start_date)} s/d ${formatDateID(semester.end_date)}).`,
    };
  }

  const { data: session, error: sessionErr } = await supabase
    .from("training_sessions")
    .upsert(
      {
        semester_id: payload.semesterId,
        branch_id: branchId,
        coach_id: userId,
        session_date: payload.sessionDate,
        session_time: payload.sessionTime,
        category: payload.category,
        topic_notes: payload.topicNotes.trim() || null,
      },
      { onConflict: "branch_id,semester_id,session_date,session_time,category" }
    )
    .select("id")
    .single();

  if (sessionErr || !session) {
    return { ok: false, error: toUserError(sessionErr, "Gagal menyimpan sesi latihan.") };
  }

  if (payload.records.length > 0) {
    const rows = payload.records.map((r) => ({
      session_id: session.id,
      athlete_id: r.athleteId,
      status: r.status,
      notes: r.notes.trim() || null,
      recorded_by: userId,
    }));

    const { error: attErr } = await supabase
      .from("attendances")
      .upsert(rows, { onConflict: "session_id,athlete_id" });

    if (attErr) {
      return { ok: false, error: toUserError(attErr, "Sesi tersimpan, tetapi absensi gagal disimpan.") };
    }
  }

  revalidatePath("/coach");
  revalidatePath("/coach/attendance");
  return {
    ok: true,
    sessionId: session.id,
    savedCount: payload.records.length,
  };
}

export async function fetchAttendanceRecordsBySessionAction(
  sessionId: string
): Promise<{
  ok: boolean;
  records: Record<string, { status: AttendanceStatusType; notes: string }>;
}> {
  await requireAuth(["coach", "admin"]);
  if (!sessionId) return { ok: true, records: {} };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendances")
    .select("athlete_id, status, notes")
    .eq("session_id", sessionId);

  if (error || !data) return { ok: false, records: {} };

  const records: Record<string, { status: AttendanceStatusType; notes: string }> = {};
  for (const row of data) {
    records[row.athlete_id] = {
      status: row.status,
      notes: row.notes ?? "",
    };
  }
  return { ok: true, records };
}

// ============================================================================
// FR-09: TARGET SEMESTER & AUTO-FILL ALL-TIME PB
// ============================================================================

export async function fetchAllTimePbAction(
  athleteId: string,
  swimEventId: string,
  poolCourse: PoolCourseType,
  excludeSemesterId?: string
): Promise<{ pbMs: number | null }> {
  await requireAuth(["coach", "admin"]);
  if (!athleteId || !swimEventId || !VALID_COURSES.includes(poolCourse)) {
    return { pbMs: null };
  }

  const supabase = await createClient();
  const { data } = await supabase.rpc("get_all_time_pb_ms", {
    p_athlete_id: athleteId,
    p_swim_event_id: swimEventId,
    p_pool_course: poolCourse,
    p_exclude_semester_id: excludeSemesterId ?? null,
  });

  return { pbMs: typeof data === "number" ? data : null };
}

export interface UpsertTargetPayload {
  semesterId: string;
  athleteId: string;
  swimEventId: string;
  poolCourse: PoolCourseType;
  initialTimeMs: number;
  targetTimeMs: number;
  competitionLimitMs: number | null;
}

export async function upsertSemesterTargetAction(
  payload: UpsertTargetPayload
): Promise<{ ok: boolean; error?: string }> {
  const { userId, profile } = await requireAuth(["coach", "admin"]);

  if (!payload.semesterId || !payload.athleteId || !payload.swimEventId) {
    return { ok: false, error: "Atlet dan nomor lomba wajib dipilih." };
  }
  if (!VALID_COURSES.includes(payload.poolCourse)) {
    return { ok: false, error: "Ukuran kolam tidak valid." };
  }
  if (!Number.isInteger(payload.initialTimeMs) || payload.initialTimeMs <= 0) {
    return { ok: false, error: "Waktu Awal wajib diisi dengan waktu valid." };
  }
  if (!Number.isInteger(payload.targetTimeMs) || payload.targetTimeMs <= 0) {
    return { ok: false, error: "Target Pelatih wajib diisi dengan waktu valid." };
  }
  if (
    payload.competitionLimitMs !== null &&
    (!Number.isInteger(payload.competitionLimitMs) || payload.competitionLimitMs <= 0)
  ) {
    return { ok: false, error: "Limit Kompetisi tidak valid." };
  }

  const supabase = await createClient();
  const ownershipError = await checkAthleteOwnership(
    supabase,
    profile.role,
    userId,
    payload.athleteId
  );
  if (ownershipError) return { ok: false, error: ownershipError };
  const { error } = await supabase.from("semester_targets").upsert(
    {
      semester_id: payload.semesterId,
      athlete_id: payload.athleteId,
      swim_event_id: payload.swimEventId,
      pool_course: payload.poolCourse,
      initial_time_ms: payload.initialTimeMs,
      target_time_ms: payload.targetTimeMs,
      competition_limit_ms: payload.competitionLimitMs,
      created_by: userId,
    },
    { onConflict: "semester_id,athlete_id,swim_event_id,pool_course" }
  );

  if (error) return { ok: false, error: toUserError(error, "Gagal menyimpan target.") };

  revalidatePath("/coach");
  revalidatePath("/coach/targets");
  return { ok: true };
}

export async function deleteSemesterTargetAction(formData: FormData) {
  await requireAuth(["coach", "admin"]);
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const supabase = await createClient();
  const { error } = await supabase.from("semester_targets").delete().eq("id", id);

  if (error) {
    redirect(`/coach/targets?err=${encodeURIComponent(toUserError(error, "Gagal menghapus target."))}`);
  }

  revalidatePath("/coach");
  revalidatePath("/coach/targets");
}

// ============================================================================
// FR-10 & FR-11: INPUT TIME TRIAL, DQ/DNF/DNS & CUMULATIVE SPLITS
// ============================================================================

export interface SaveTimeTrialPayload {
  semesterId: string;
  athleteId: string;
  swimEventId: string;
  poolCourse: PoolCourseType;
  recordedDate: string;
  source: RecordSourceType;
  eventName: string;
  resultStatus: TrialResultStatusType;
  resultTimeMs: number | null;
  dqOrStatusReason: string;
  cumulativeSplitMs: number[];
  notes: string;
}

export async function saveTimeTrialAction(
  payload: SaveTimeTrialPayload
): Promise<{ ok: boolean; error?: string }> {
  const { userId, profile } = await requireAuth(["coach", "admin"]);

  if (
    !payload.semesterId ||
    !payload.athleteId ||
    !payload.swimEventId ||
    !payload.recordedDate
  ) {
    return { ok: false, error: "Atlet, nomor lomba, dan tanggal wajib diisi." };
  }
  // Aturan kolam 20m (cabang, nomor 20m, bukan kejuaraan) dijaga trigger database
  if (!VALID_TRIAL_COURSES.includes(payload.poolCourse)) {
    return { ok: false, error: "Ukuran kolam tidak valid." };
  }
  if (!VALID_SOURCES.includes(payload.source)) {
    return { ok: false, error: "Sumber pencatatan tidak valid." };
  }
  if (!VALID_TRIAL_STATUSES.includes(payload.resultStatus)) {
    return { ok: false, error: "Status hasil tidak valid." };
  }

  let resultTimeMs: number | null = null;
  let splitsJson: Json = [];
  let dqReason: string | null = null;

  const supabase = await createClient();
  const ownershipError = await checkAthleteOwnership(
    supabase,
    profile.role,
    userId,
    payload.athleteId
  );
  if (ownershipError) return { ok: false, error: ownershipError };

  if (payload.resultStatus === "valid") {
    if (!Number.isInteger(payload.resultTimeMs) || (payload.resultTimeMs ?? 0) <= 0) {
      return { ok: false, error: "Waktu akhir wajib diisi untuk status Valid." };
    }
    resultTimeMs = payload.resultTimeMs as number;

    if (payload.cumulativeSplitMs.length > 0) {
      const { data: ev } = await supabase
        .from("swim_events")
        .select("distance_m")
        .eq("id", payload.swimEventId)
        .maybeSingle();

      if (!ev) {
        return { ok: false, error: "Nomor lomba tidak ditemukan." };
      }

      const splitRes = validateTrialSplitsAndFinalTime({
        distanceM: ev.distance_m,
        resultTimeMs,
        cumulativeSplitMs: payload.cumulativeSplitMs,
      });
      if (!splitRes.ok) {
        return { ok: false, error: splitRes.error };
      }
      splitsJson = splitRes.splits as unknown as Json;
    }
  } else {
    dqReason = payload.dqOrStatusReason.trim();
    if (!dqReason) {
      return {
        ok: false,
        error: `Alasan teknis wajib diisi untuk status ${payload.resultStatus.toUpperCase()}.`,
      };
    }
  }

  const { error } = await supabase.from("time_trials").insert({
    semester_id: payload.semesterId,
    athlete_id: payload.athleteId,
    swim_event_id: payload.swimEventId,
    pool_course: payload.poolCourse,
    recorded_date: payload.recordedDate,
    source: payload.source,
    event_name: payload.eventName.trim() || "Time Trial Internal SF Winner",
    result_status: payload.resultStatus,
    result_time_ms: resultTimeMs,
    dq_or_status_reason: dqReason,
    splits_json: splitsJson,
    notes: payload.notes.trim() || null,
    coach_id: userId,
  });

  if (error) return { ok: false, error: toUserError(error, "Gagal menyimpan hasil time trial.") };

  revalidatePath("/coach");
  revalidatePath("/coach/targets");
  revalidatePath("/coach/time-trials");
  return { ok: true };
}

export async function deleteTimeTrialAction(formData: FormData) {
  await requireAuth(["coach", "admin"]);
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const supabase = await createClient();
  const { error } = await supabase.from("time_trials").delete().eq("id", id);

  if (error) {
    redirect(`/coach/time-trials?err=${encodeURIComponent(toUserError(error, "Gagal menghapus catatan waktu."))}`);
  }

  revalidatePath("/coach");
  revalidatePath("/coach/targets");
  revalidatePath("/coach/time-trials");
}
