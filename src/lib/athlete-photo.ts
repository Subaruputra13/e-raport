import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export const ATHLETE_PHOTO_BUCKET = "athlete-photos";
export const ATHLETE_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const ATHLETE_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * Bucket foto atlet privat: URL dibuat sementara dengan hak akses pengguna yang login,
 * jadi RLS storage yang menentukan siapa yang boleh melihat.
 */
export async function getAthletePhotoUrl(
  supabase: ServerClient,
  photoPath: string | null
): Promise<string | null> {
  if (!photoPath) return null;
  const { data } = await supabase.storage
    .from(ATHLETE_PHOTO_BUCKET)
    .createSignedUrl(photoPath, 60 * 60);
  return data?.signedUrl ?? null;
}
