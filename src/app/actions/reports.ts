"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkAthleteOwnership } from "@/lib/athlete-access";
import { requireAuth } from "@/lib/auth";
import { parseAnthropometryInput } from "@/lib/domain";
import { toUserError } from "@/lib/error-message";
import { createClient } from "@/lib/supabase/server";
import type {
  Json,
  PhysicalMentalScores,
  RaceMechanicsScores,
  ReportStatusType,
  StrokeMasteryScores,
} from "@/types/database";

export interface SaveReportPayload {
  semesterId: string;
  athleteId: string;
  ageGroupKu: string;
  heightCm: number | null;
  weightKg: number | null;
  armSpanCm: number | null;
  raceMechanicsScores: RaceMechanicsScores;
  strokeMasteryScores: StrokeMasteryScores;
  physicalMentalScores: PhysicalMentalScores;
  coachEvaluationNotes: string;
  nextSemesterFocus: string;
  focusEventsProjection: string;
  competitionReadinessStatus: string;
  status: ReportStatusType;
}

function isValidScoreObject(obj: Record<string, number>, keys: string[]): boolean {
  return keys.every((k) => {
    const v = obj[k];
    return Number.isInteger(v) && v >= 1 && v <= 5;
  });
}

export async function saveSemesterReportAction(
  payload: SaveReportPayload
): Promise<{ ok: boolean; error?: string; reportId?: string }> {
  const { userId, profile } = await requireAuth(["coach", "admin"]);

  if (!payload.semesterId || !payload.athleteId) {
    return { ok: false, error: "Semester dan atlet wajib dipilih." };
  }
  if (
    !isValidScoreObject(payload.raceMechanicsScores as unknown as Record<string, number>, [
      "start_underwater",
      "stroke_efficiency_dps",
      "tempo_stroke_rate",
      "turn_push_off",
      "pacing_finish",
    ]) ||
    !isValidScoreObject(payload.strokeMasteryScores as unknown as Record<string, number>, [
      "butterfly",
      "backstroke",
      "breaststroke",
      "freestyle",
    ]) ||
    !isValidScoreObject(payload.physicalMentalScores as unknown as Record<string, number>, [
      "aerobic_endurance",
      "sprint_anaerobic_power",
      "dryland_core_strength",
      "race_mentality",
      "discipline_coachability",
    ])
  ) {
    return { ok: false, error: "Seluruh skor rubrik harus bilangan bulat 1–5." };
  }

  const hCheck = parseAnthropometryInput(payload.heightCm, "Tinggi badan");
  if (!hCheck.ok) return { ok: false, error: hCheck.error };
  const wCheck = parseAnthropometryInput(payload.weightKg, "Berat badan");
  if (!wCheck.ok) return { ok: false, error: wCheck.error };
  const aCheck = parseAnthropometryInput(payload.armSpanCm, "Rentang lengan");
  if (!aCheck.ok) return { ok: false, error: aCheck.error };

  const supabase = await createClient();
  const ownershipError = await checkAthleteOwnership(
    supabase,
    profile.role,
    userId,
    payload.athleteId
  );
  if (ownershipError) return { ok: false, error: ownershipError };

  const { data: saved, error } = await supabase
    .from("semester_reports")
    .upsert(
      {
        semester_id: payload.semesterId,
        athlete_id: payload.athleteId,
        age_group_ku: payload.ageGroupKu || "-",
        height_cm: hCheck.value,
        weight_kg: wCheck.value,
        arm_span_cm: aCheck.value,
        race_mechanics_scores: payload.raceMechanicsScores as unknown as Json,
        stroke_mastery_scores: payload.strokeMasteryScores as unknown as Json,
        physical_mental_scores: payload.physicalMentalScores as unknown as Json,
        coach_evaluation_notes: payload.coachEvaluationNotes.trim() || null,
        next_semester_focus: payload.nextSemesterFocus.trim() || null,
        focus_events_projection: payload.focusEventsProjection.trim() || null,
        competition_readiness_status:
          payload.competitionReadinessStatus.trim() ||
          "Siap Diturunkan pada Kejuaraan Antar Perkumpulan / Kejurda",
        status: payload.status,
      },
      { onConflict: "semester_id,athlete_id" }
    )
    .select("id")
    .single();

  if (error || !saved) {
    return {
      ok: false,
      error: toUserError(
        error,
        "Gagal menyimpan rapor. Pastikan periode rapor sedang dibuka oleh Admin."
      ),
    };
  }

  revalidatePath("/coach/reports");
  revalidatePath(`/coach/reports/${payload.athleteId}`);
  revalidatePath("/admin/reports");
  revalidatePath("/parent");
  revalidatePath(`/reports/${saved.id}`);
  return { ok: true, reportId: saved.id };
}

/** FR-14: Hanya Admin yang berwenang melakukan Unpublish (published -> draft). */
export async function unpublishReportAction(formData: FormData) {
  await requireAuth(["admin"]);
  const reportId = String(formData.get("id") ?? "");
  if (!reportId) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("semester_reports")
    .update({ status: "draft" })
    .eq("id", reportId);

  if (error) {
    redirect(`/admin/reports?err=${encodeURIComponent(toUserError(error, "Gagal membatalkan penerbitan rapor."))}`);
  }

  revalidatePath("/admin/reports");
  revalidatePath("/coach/reports");
  revalidatePath("/parent");
  revalidatePath(`/reports/${reportId}`);
}
