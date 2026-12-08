-- ============================================================================
-- MIGRASI 0011: ABSENSI BISA DINONAKTIFKAN PER CABANG PER SEMESTER
-- Jalankan sekali di Supabase SQL Editor setelah 0010.
--
-- - branch_semester_settings: setelan cabang yang berlaku untuk satu semester.
-- - attendance_enabled = false: rapor atlet cabang itu pada semester itu tidak
--   menampilkan rekap kehadiran (misalnya cabang belum menerapkan absensi).
-- - Tanpa baris setelan, absensi dianggap aktif. Semester baru otomatis
--   memakai absensi lagi, dan rapor semester lain tidak ikut berubah.
-- - Semua akun boleh membaca (rapor dan portal orang tua perlu tahu);
--   hanya Admin yang boleh mengubah.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.branch_semester_settings (
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
    attendance_enabled BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (branch_id, semester_id)
);

DROP TRIGGER IF EXISTS trg_branch_semester_settings_updated_at ON public.branch_semester_settings;
CREATE TRIGGER trg_branch_semester_settings_updated_at
BEFORE UPDATE ON public.branch_semester_settings
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.branch_semester_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "branch_semester_settings_select" ON public.branch_semester_settings;
CREATE POLICY "branch_semester_settings_select"
ON public.branch_semester_settings FOR SELECT TO authenticated
USING (public.get_my_role() IS NOT NULL);

DROP POLICY IF EXISTS "branch_semester_settings_admin_all" ON public.branch_semester_settings;
CREATE POLICY "branch_semester_settings_admin_all"
ON public.branch_semester_settings FOR ALL
USING (public.get_my_role() = 'admin')
WITH CHECK (public.get_my_role() = 'admin');

COMMIT;
