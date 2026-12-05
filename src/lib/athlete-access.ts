import type { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/types/database";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Pelatih hanya boleh mengubah target, time trial, dan rapor atlet binaannya.
 * Admin selalu boleh. Mengembalikan pesan error, atau null bila diizinkan.
 * RLS di database tetap menjadi pengaman utama; fungsi ini memberi pesan yang jelas.
 */
export async function checkAthleteOwnership(
  supabase: ServerClient,
  role: UserRole,
  userId: string,
  athleteId: string
): Promise<string | null> {
  if (role === "admin") return null;

  const { data } = await supabase
    .from("athletes")
    .select("coach_id")
    .eq("id", athleteId)
    .maybeSingle();

  if (!data || data.coach_id !== userId) {
    return "Anda hanya dapat mengubah data atlet binaan Anda.";
  }
  return null;
}
