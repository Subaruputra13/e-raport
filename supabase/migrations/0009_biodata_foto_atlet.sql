-- ============================================================================
-- MIGRASI 0009: BIODATA & FOTO ATLET UNTUK HALAMAN 1 RAPOR
-- Jalankan sekali di Supabase SQL Editor setelah 0008.
--
-- - athletes.birth_place : tempat lahir.
-- - athletes.photo_path  : path file foto di bucket privat `athlete-photos`
--                          (format: <athlete_id>/photo.<ext>). Kolom lama
--                          avatar_url tidak dipakai untuk foto atlet.
-- - Bucket `athlete-photos` privat: hanya admin yang mengunggah; owner/admin,
--   pelatih di cabang atlet, dan orang tua atlet yang bisa melihat.
-- ============================================================================

BEGIN;

ALTER TABLE public.athletes
    ADD COLUMN IF NOT EXISTS birth_place TEXT,
    ADD COLUMN IF NOT EXISTS photo_path TEXT;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'athlete-photos',
    'athlete-photos',
    false,
    2097152, -- 2 MB
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "athlete_photos_select" ON storage.objects;
DROP POLICY IF EXISTS "athlete_photos_admin_all" ON storage.objects;

CREATE POLICY "athlete_photos_select"
ON storage.objects FOR SELECT
USING (
    bucket_id = 'athlete-photos'
    AND (
        public.get_my_role() IN ('owner', 'admin')
        OR EXISTS (
            SELECT 1
            FROM public.athletes a
            WHERE a.id::text = (storage.foldername(name))[1]
              AND (
                  (public.get_my_role() = 'coach' AND public.is_in_my_branch(a.id))
                  OR public.is_parent_of(a.id)
              )
        )
    )
);

CREATE POLICY "athlete_photos_admin_all"
ON storage.objects FOR ALL
USING (
    bucket_id = 'athlete-photos'
    AND public.get_my_role() = 'admin'
)
WITH CHECK (
    bucket_id = 'athlete-photos'
    AND public.get_my_role() = 'admin'
);

COMMIT;
