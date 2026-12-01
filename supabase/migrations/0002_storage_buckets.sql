-- ============================================================================
-- STORAGE BUCKET & RLS POLICIES: AVATARS (PROFIL PENGGUNA & ATLET)
-- Konvensi path:
--   - Profil user : profiles/<user_id>/<filename>
--   - Foto atlet  : athletes/<athlete_id>/<filename>
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'avatars',
    'avatars',
    true,
    2097152, -- 2 MB
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Semua file di bucket `avatars` bisa dibaca (untuk avatar_url & cetak PDF)
CREATE POLICY "avatars_public_select"
ON storage.objects FOR SELECT
USING (bucket_id = 'avatars');

-- Admin penuh mengelola seluruh foto profil & foto atlet
CREATE POLICY "avatars_admin_all"
ON storage.objects FOR ALL
USING (
    bucket_id = 'avatars'
    AND public.get_my_role() = 'admin'
)
WITH CHECK (
    bucket_id = 'avatars'
    AND public.get_my_role() = 'admin'
);

-- User aktif hanya boleh upload/ubah/hapus avatar miliknya sendiri di `profiles/<uid>/...`
CREATE POLICY "avatars_user_insert_own"
ON storage.objects FOR INSERT
WITH CHECK (
    bucket_id = 'avatars'
    AND public.get_my_role() IS NOT NULL
    AND (storage.foldername(name))[1] = 'profiles'
    AND (storage.foldername(name))[2] = auth.uid()::text
);

CREATE POLICY "avatars_user_update_own"
ON storage.objects FOR UPDATE
USING (
    bucket_id = 'avatars'
    AND public.get_my_role() IS NOT NULL
    AND (storage.foldername(name))[1] = 'profiles'
    AND (storage.foldername(name))[2] = auth.uid()::text
)
WITH CHECK (
    bucket_id = 'avatars'
    AND public.get_my_role() IS NOT NULL
    AND (storage.foldername(name))[1] = 'profiles'
    AND (storage.foldername(name))[2] = auth.uid()::text
);

CREATE POLICY "avatars_user_delete_own"
ON storage.objects FOR DELETE
USING (
    bucket_id = 'avatars'
    AND public.get_my_role() IS NOT NULL
    AND (storage.foldername(name))[1] = 'profiles'
    AND (storage.foldername(name))[2] = auth.uid()::text
);
