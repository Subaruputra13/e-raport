import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buildWhatsAppUrl, calculateKuGroup, getPortalUrl } from "@/lib/domain";
import {
  buildReportPublishedWaMessage,
  DEFAULT_PHYSICAL_MENTAL,
  DEFAULT_RACE_MECHANICS,
  DEFAULT_STROKE_MASTERY,
} from "@/lib/report-rubric";
import type {
  PhysicalMentalScores,
  RaceMechanicsScores,
  StrokeMasteryScores,
} from "@/types/database";
import { ReportEditor } from "./ReportEditor";

export default async function CoachAthleteReportPage({
  params,
}: {
  params: Promise<{ athleteId: string }>;
}) {
  const { userId } = await requireAuth(["coach"]);
  const { athleteId } = await params;
  const supabase = await createClient();

  const [{ data: activeSemester }, { data: athlete }] = await Promise.all([
    supabase.from("semesters").select("*").eq("is_active", true).maybeSingle(),
    supabase.from("athletes").select("*").eq("id", athleteId).maybeSingle(),
  ]);

  if (!athlete) notFound();
  if (athlete.coach_id !== userId) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm font-medium text-amber-900">
        Atlet ini bukan binaan Anda. E-Rapor hanya dapat diisi oleh pelatih penanggung jawab.
        Hubungi Admin bila penugasan pelatih perlu diubah.
      </div>
    );
  }
  if (!activeSemester) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm font-medium text-amber-900">
        Belum ada semester aktif.
      </div>
    );
  }

  const [{ data: report }, { data: parentRels }] = await Promise.all([
    supabase
      .from("semester_reports")
      .select("*")
      .eq("semester_id", activeSemester.id)
      .eq("athlete_id", athlete.id)
      .maybeSingle(),
    supabase
      .from("parent_athletes")
      .select("parent_id, relationship")
      .eq("athlete_id", athlete.id),
  ]);

  const parentIds = (parentRels ?? []).map((r) => r.parent_id);
  const { data: parentProfiles } =
    parentIds.length > 0
      ? await supabase
          .from("profiles")
          .select("id, full_name, phone")
          .in("id", parentIds)
      : { data: [] };

  const parentMap = new Map((parentProfiles ?? []).map((p) => [p.id, p]));
  const parentWaLinks = (parentRels ?? [])
    .map((rel) => {
      const p = parentMap.get(rel.parent_id);
      if (!p) return null;
      return {
        name: p.full_name,
        relationship: rel.relationship,
        waUrl: buildWhatsAppUrl(
          p.phone,
          buildReportPublishedWaMessage({
            parentName: p.full_name,
            athleteName: athlete.full_name,
            semesterName: activeSemester.name,
            portalUrl: getPortalUrl(),
          })
        ),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const ku = calculateKuGroup(athlete.birth_date, activeSemester.academic_year);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link
            href="/coach/reports"
            className="text-xs font-semibold text-brand-700 hover:underline"
          >
            ← Kembali ke Daftar E-Rapor
          </Link>
          <h2 className="mt-1 text-xl font-bold text-slate-900">
            E-Rapor: {athlete.full_name}
          </h2>
          <p className="text-sm text-slate-600">
            {activeSemester.name} • {ku}
          </p>
        </div>
      </div>

      <ReportEditor
        semesterId={activeSemester.id}
        athleteId={athlete.id}
        ageGroupKu={ku}
        isReportOpen={activeSemester.is_report_open}
        existingReportId={report?.id ?? null}
        initialStatus={report?.status ?? "draft"}
        initialHeight={report?.height_cm != null ? String(report.height_cm) : ""}
        initialWeight={report?.weight_kg != null ? String(report.weight_kg) : ""}
        initialArmSpan={report?.arm_span_cm != null ? String(report.arm_span_cm) : ""}
        initialRaceMechanics={
          (report?.race_mechanics_scores as unknown as RaceMechanicsScores) ??
          DEFAULT_RACE_MECHANICS
        }
        initialStrokeMastery={
          (report?.stroke_mastery_scores as unknown as StrokeMasteryScores) ??
          DEFAULT_STROKE_MASTERY
        }
        initialPhysicalMental={
          (report?.physical_mental_scores as unknown as PhysicalMentalScores) ??
          DEFAULT_PHYSICAL_MENTAL
        }
        initialEvalNotes={report?.coach_evaluation_notes ?? ""}
        initialNextFocus={report?.next_semester_focus ?? ""}
        initialProjection={report?.focus_events_projection ?? ""}
        initialReadiness={
          report?.competition_readiness_status ??
          "Siap Diturunkan pada Kejuaraan Antar Perkumpulan / Kejurda"
        }
        parentWaLinks={parentWaLinks}
      />
    </div>
  );
}
