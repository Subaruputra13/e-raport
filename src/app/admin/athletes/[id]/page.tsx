import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAthletePhotoUrl } from "@/lib/athlete-photo";
import { FormPanel } from "@/components/FormPanel";
import { EditAthleteForm } from "./EditAthleteForm";

export default async function AdminEditAthletePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: athlete } = await supabase
    .from("athletes")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!athlete) notFound();

  const photoUrl = await getAthletePhotoUrl(supabase, athlete.photo_path);

  return (
    <div className="space-y-6">
      <Link
        href="/admin/athletes"
        className="inline-flex min-h-12 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
      >
        ← Kembali ke Daftar Atlet
      </Link>

      <FormPanel title={`Biodata Atlet: ${athlete.full_name}`} defaultOpen>
        <EditAthleteForm athlete={athlete} photoUrl={photoUrl} />
      </FormPanel>
    </div>
  );
}
