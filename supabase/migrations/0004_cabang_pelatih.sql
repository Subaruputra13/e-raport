-- ============================================================================
-- MIGRASI 0004: CABANG & PELATIH PENANGGUNG JAWAB (REVISI v1.2)
-- Jalankan sekali di Supabase SQL Editor setelah 0001, 0002, dan 0003.
-- Dibungkus BEGIN/COMMIT: jika ada error, tidak ada perubahan yang tersimpan.
-- ============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Tabel cabang
-- ---------------------------------------------------------------------------
CREATE TABLE public.branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_branch_name_not_blank CHECK (length(btrim(name)) > 0)
);

CREATE TRIGGER trg_branches_updated_at
BEFORE UPDATE ON public.branches
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Cabang awal untuk menampung seluruh data lama (nama dapat diganti Admin)
INSERT INTO public.branches (name) VALUES ('Cabang 1')
ON CONFLICT (name) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Kolom baru
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles
    ADD COLUMN branch_id UUID REFERENCES public.branches(id) ON DELETE RESTRICT;

ALTER TABLE public.athletes
    ADD COLUMN branch_id UUID REFERENCES public.branches(id) ON DELETE RESTRICT,
    ADD COLUMN coach_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.training_sessions
    ADD COLUMN branch_id UUID REFERENCES public.branches(id) ON DELETE RESTRICT;

ALTER TABLE public.semester_reports
    ADD COLUMN branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
    ADD COLUMN evaluator_name TEXT;

-- ---------------------------------------------------------------------------
-- 3. Isi data lama ke "Cabang 1"
-- ---------------------------------------------------------------------------
UPDATE public.profiles
SET branch_id = (SELECT id FROM public.branches WHERE name = 'Cabang 1')
WHERE role = 'coach' AND branch_id IS NULL;

UPDATE public.athletes
SET branch_id = (SELECT id FROM public.branches WHERE name = 'Cabang 1')
WHERE branch_id IS NULL;

UPDATE public.training_sessions
SET branch_id = (SELECT id FROM public.branches WHERE name = 'Cabang 1')
WHERE branch_id IS NULL;

-- Rapor lama: trigger dimatikan sementara agar isi rapor (kehadiran, status,
-- tanggal terbit, updated_at) tidak dihitung ulang. evaluator_name diisi dengan
-- nama yang tercetak di PDF sebelum revisi ini, sehingga PDF lama tidak berubah.
ALTER TABLE public.semester_reports DISABLE TRIGGER USER;

UPDATE public.semester_reports r
SET branch_id = (SELECT a.branch_id FROM public.athletes a WHERE a.id = r.athlete_id),
    evaluator_name = COALESCE(
        NULLIF(btrim((SELECT s.head_coach_name FROM public.semesters s WHERE s.id = r.semester_id)), ''),
        (SELECT p.full_name FROM public.profiles p WHERE p.id = r.coach_id),
        'Kepala Pelatih SF Winner'
    );

ALTER TABLE public.semester_reports ENABLE TRIGGER USER;

-- ---------------------------------------------------------------------------
-- 4. Kolom wajib & konsistensi role
-- ---------------------------------------------------------------------------
ALTER TABLE public.athletes ALTER COLUMN branch_id SET NOT NULL;
ALTER TABLE public.training_sessions ALTER COLUMN branch_id SET NOT NULL;

-- Pelatih WAJIB punya cabang; role lain TIDAK boleh punya cabang
ALTER TABLE public.profiles
    ADD CONSTRAINT chk_profile_branch_by_role
    CHECK ((role = 'coach') = (branch_id IS NOT NULL));

-- ---------------------------------------------------------------------------
-- 5. Sesi latihan unik per cabang (dua cabang boleh latihan di jam yang sama)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
    v_name TEXT;
BEGIN
    SELECT conname INTO v_name
    FROM pg_constraint
    WHERE conrelid = 'public.training_sessions'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) = 'UNIQUE (semester_id, session_date, session_time, category)';

    IF v_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.training_sessions DROP CONSTRAINT %I', v_name);
    ELSE
        RAISE NOTICE 'Constraint unik lama training_sessions tidak ditemukan, dilewati.';
    END IF;
END;
$$;

ALTER TABLE public.training_sessions
    ADD CONSTRAINT uq_training_sessions_branch_slot
    UNIQUE (branch_id, semester_id, session_date, session_time, category);

-- ---------------------------------------------------------------------------
-- 6. Index
-- ---------------------------------------------------------------------------
CREATE INDEX idx_athletes_branch ON public.athletes(branch_id);
CREATE INDEX idx_athletes_coach ON public.athletes(coach_id);
CREATE INDEX idx_profiles_branch ON public.profiles(branch_id);

-- ---------------------------------------------------------------------------
-- 7. Fungsi bantu akses
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_branch_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT branch_id
    FROM public.profiles
    WHERE id = auth.uid() AND is_active = true;
$$;

-- Atlet berada di cabang pengguna yang sedang login
CREATE OR REPLACE FUNCTION public.is_in_my_branch(p_athlete_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.athletes a
        WHERE a.id = p_athlete_id
          AND a.branch_id = public.get_my_branch_id()
    );
$$;

-- Pengguna yang sedang login adalah pelatih penanggung jawab atlet
CREATE OR REPLACE FUNCTION public.is_coach_of(p_athlete_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.athletes a
        WHERE a.id = p_athlete_id
          AND a.coach_id = auth.uid()
          AND a.branch_id = public.get_my_branch_id()
    );
$$;

-- ---------------------------------------------------------------------------
-- 8. Pengguna non-admin tidak boleh mengubah cabangnya sendiri
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Jika bukan admin dan bukan eksekusi service_role (auth.uid() IS NOT NULL)
    IF auth.uid() IS NOT NULL AND public.get_my_role() IS DISTINCT FROM 'admin' THEN
        IF NEW.role IS DISTINCT FROM OLD.role THEN
            RAISE EXCEPTION 'Akses ditolak: Anda tidak berwenang mengubah role pengguna.';
        END IF;
        IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
            RAISE EXCEPTION 'Akses ditolak: Anda tidak berwenang mengubah status aktif akun.';
        END IF;
        IF NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN
            RAISE EXCEPTION 'Akses ditolak: Anda tidak berwenang mengubah cabang akun.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 9. Validasi pelatih penanggung jawab atlet
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_athlete_coach()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role public.user_role;
    v_branch_id UUID;
    v_is_active BOOLEAN;
BEGIN
    IF NEW.coach_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT p.role, p.branch_id, p.is_active
    INTO v_role, v_branch_id, v_is_active
    FROM public.profiles p
    WHERE p.id = NEW.coach_id;

    IF v_role IS DISTINCT FROM 'coach' THEN
        RAISE EXCEPTION 'Pelatih penanggung jawab harus akun dengan role Pelatih.';
    END IF;

    IF v_branch_id IS DISTINCT FROM NEW.branch_id THEN
        RAISE EXCEPTION 'Pelatih penanggung jawab harus berasal dari cabang yang sama dengan atlet.';
    END IF;

    IF NOT v_is_active THEN
        IF TG_OP = 'INSERT' THEN
            RAISE EXCEPTION 'Pelatih yang dipilih sudah nonaktif.';
        ELSIF NEW.coach_id IS DISTINCT FROM OLD.coach_id THEN
            RAISE EXCEPTION 'Pelatih yang dipilih sudah nonaktif.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_athlete_coach
BEFORE INSERT OR UPDATE OF branch_id, coach_id ON public.athletes
FOR EACH ROW EXECUTE FUNCTION public.validate_athlete_coach();

-- Jika cabang pelatih diubah Admin, lepaskan atlet binaannya di cabang lama
CREATE OR REPLACE FUNCTION public.release_athletes_on_coach_branch_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN
        UPDATE public.athletes
        SET coach_id = NULL
        WHERE coach_id = NEW.id
          AND branch_id IS DISTINCT FROM NEW.branch_id;
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_release_athletes_on_coach_branch_change
AFTER UPDATE OF branch_id ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.release_athletes_on_coach_branch_change();

-- ---------------------------------------------------------------------------
-- 10. Rekap kehadiran satu atlet: hanya sesi cabang atlet
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_athlete_attendance_summary(
    p_semester_id UUID,
    p_athlete_id UUID
)
RETURNS TABLE (
    pool_total_sessions INTEGER,
    pool_present_count INTEGER,
    dryland_total_sessions INTEGER,
    dryland_present_count INTEGER,
    sick_count INTEGER,
    permit_count INTEGER,
    absent_count INTEGER,
    commitment_percentage NUMERIC(5,2)
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role public.user_role;
    v_join_date DATE;
    v_branch_id UUID;
    v_total_scheduled INTEGER;
    v_total_present INTEGER;
BEGIN
    v_role := public.get_my_role();

    -- Otorisasi: owner/admin, pelatih di cabang yang sama, atau orang tua atlet
    IF NOT COALESCE(
        v_role IN ('owner', 'admin')
        OR (v_role = 'coach' AND public.is_in_my_branch(p_athlete_id))
        OR public.is_parent_of(p_athlete_id),
        false
    ) THEN
        RAISE EXCEPTION 'Akses ditolak untuk melihat rekap kehadiran atlet ini.';
    END IF;

    SELECT a.join_date, a.branch_id INTO v_join_date, v_branch_id
    FROM public.athletes a
    WHERE a.id = p_athlete_id;

    SELECT
        COUNT(*) FILTER (WHERE ts.category = 'pool')::INTEGER,
        COUNT(*) FILTER (WHERE ts.category = 'pool' AND att.status = 'present')::INTEGER,
        COUNT(*) FILTER (WHERE ts.category = 'dryland')::INTEGER,
        COUNT(*) FILTER (WHERE ts.category = 'dryland' AND att.status = 'present')::INTEGER,
        COUNT(*) FILTER (WHERE att.status = 'sick')::INTEGER,
        COUNT(*) FILTER (WHERE att.status = 'permit')::INTEGER,
        COUNT(*) FILTER (WHERE att.status = 'absent')::INTEGER
    INTO
        pool_total_sessions,
        pool_present_count,
        dryland_total_sessions,
        dryland_present_count,
        sick_count,
        permit_count,
        absent_count
    FROM public.training_sessions ts
    LEFT JOIN public.attendances att
        ON att.session_id = ts.id AND att.athlete_id = p_athlete_id
    WHERE ts.semester_id = p_semester_id
      AND ts.branch_id = v_branch_id
      AND ts.session_date >= COALESCE(v_join_date, '1900-01-01'::DATE);

    v_total_scheduled := COALESCE(pool_total_sessions, 0) + COALESCE(dryland_total_sessions, 0);
    v_total_present := COALESCE(pool_present_count, 0) + COALESCE(dryland_present_count, 0);

    IF v_total_scheduled > 0 THEN
        commitment_percentage := ROUND((v_total_present::NUMERIC / v_total_scheduled::NUMERIC) * 100, 2);
    ELSE
        commitment_percentage := 0.00;
    END IF;

    RETURN NEXT;
END;
$$;

-- ---------------------------------------------------------------------------
-- 11. Rekap kehadiran semua atlet: per cabang; pelatih hanya cabangnya
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_semester_attendance_summaries(p_semester_id UUID)
RETURNS TABLE (
    athlete_id UUID,
    pool_total_sessions INTEGER,
    pool_present_count INTEGER,
    dryland_total_sessions INTEGER,
    dryland_present_count INTEGER,
    sick_count INTEGER,
    permit_count INTEGER,
    absent_count INTEGER,
    unrecorded_count INTEGER,
    commitment_percentage NUMERIC(5,2)
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role public.user_role;
    v_my_branch_id UUID;
BEGIN
    v_role := public.get_my_role();

    IF v_role IS NULL OR v_role NOT IN ('owner', 'admin', 'coach') THEN
        RAISE EXCEPTION 'Akses ditolak untuk melihat rekap kehadiran semester.';
    END IF;

    v_my_branch_id := public.get_my_branch_id();

    RETURN QUERY
    SELECT
        a.id AS athlete_id,
        COUNT(ts.id) FILTER (WHERE ts.category = 'pool')::INTEGER AS pool_total_sessions,
        COUNT(ts.id) FILTER (WHERE ts.category = 'pool' AND att.status = 'present')::INTEGER AS pool_present_count,
        COUNT(ts.id) FILTER (WHERE ts.category = 'dryland')::INTEGER AS dryland_total_sessions,
        COUNT(ts.id) FILTER (WHERE ts.category = 'dryland' AND att.status = 'present')::INTEGER AS dryland_present_count,
        COUNT(ts.id) FILTER (WHERE att.status = 'sick')::INTEGER AS sick_count,
        COUNT(ts.id) FILTER (WHERE att.status = 'permit')::INTEGER AS permit_count,
        COUNT(ts.id) FILTER (WHERE att.status = 'absent')::INTEGER AS absent_count,
        COUNT(ts.id) FILTER (WHERE att.status IS NULL)::INTEGER AS unrecorded_count,
        CASE
            WHEN COUNT(ts.id) > 0 THEN
                ROUND(
                    (COUNT(ts.id) FILTER (WHERE att.status = 'present')::NUMERIC / COUNT(ts.id)::NUMERIC) * 100,
                    2
                )
            ELSE 0.00
        END AS commitment_percentage
    FROM public.athletes a
    LEFT JOIN public.training_sessions ts
        ON ts.semester_id = p_semester_id
       AND ts.branch_id = a.branch_id
       AND ts.session_date >= a.join_date
    LEFT JOIN public.attendances att
        ON att.session_id = ts.id
       AND att.athlete_id = a.id
    WHERE a.is_active = true
      AND (v_role IN ('owner', 'admin') OR a.branch_id = v_my_branch_id)
    GROUP BY a.id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 12. Salinan cabang, pelatih evaluasi, KU & kehadiran di rapor
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_report_publication_snapshot()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_birth_date DATE;
    v_branch_id UUID;
    v_coach_id UUID;
    v_academic_year INTEGER;
    v_summary RECORD;
BEGIN
    -- Selama rapor masih draft (atau baru dibuat), salinan selalu disegarkan
    IF TG_OP = 'INSERT' OR OLD.status = 'draft' THEN
        SELECT a.birth_date, a.branch_id, a.coach_id
        INTO v_birth_date, v_branch_id, v_coach_id
        FROM public.athletes a
        WHERE a.id = NEW.athlete_id;

        SELECT s.academic_year INTO v_academic_year
        FROM public.semesters s
        WHERE s.id = NEW.semester_id;

        IF NEW.status = 'published' AND v_coach_id IS NULL THEN
            RAISE EXCEPTION 'Atlet belum memiliki pelatih penanggung jawab. Minta Admin menetapkan pelatih sebelum rapor diterbitkan.';
        END IF;

        NEW.age_group_ku := public.calculate_ku_group(v_birth_date, v_academic_year);
        NEW.branch_id := v_branch_id;
        NEW.coach_id := v_coach_id;
        NEW.evaluator_name := (SELECT p.full_name FROM public.profiles p WHERE p.id = v_coach_id);

        SELECT * INTO v_summary
        FROM public.get_athlete_attendance_summary(NEW.semester_id, NEW.athlete_id);

        NEW.pool_total_sessions := v_summary.pool_total_sessions;
        NEW.pool_present_count := v_summary.pool_present_count;
        NEW.dryland_total_sessions := v_summary.dryland_total_sessions;
        NEW.dryland_present_count := v_summary.dryland_present_count;
        NEW.sick_count := v_summary.sick_count;
        NEW.permit_count := v_summary.permit_count;
        NEW.absent_count := v_summary.absent_count;
        NEW.commitment_percentage := v_summary.commitment_percentage;
    END IF;

    -- Catat metadata saat transisi ke 'published'
    IF NEW.status = 'published' AND (TG_OP = 'INSERT' OR OLD.status = 'draft') THEN
        NEW.published_at := NOW();
        NEW.published_by := auth.uid();
    ELSIF NEW.status = 'draft' THEN
        NEW.published_at := NULL;
        NEW.published_by := NULL;
    END IF;

    RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 13. Row Level Security
-- ---------------------------------------------------------------------------

-- 13.1 branches
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "branches_select"
ON public.branches FOR SELECT TO authenticated
USING (public.get_my_role() IS NOT NULL);

CREATE POLICY "branches_admin_all"
ON public.branches FOR ALL
USING (public.get_my_role() = 'admin')
WITH CHECK (public.get_my_role() = 'admin');

-- 13.2 athletes: pelatih hanya melihat atlet cabangnya
DROP POLICY IF EXISTS "athletes_select" ON public.athletes;
CREATE POLICY "athletes_select"
ON public.athletes FOR SELECT
USING (
    public.get_my_role() IN ('owner', 'admin')
    OR (public.get_my_role() = 'coach' AND branch_id = public.get_my_branch_id())
    OR public.is_parent_of(id)
);

-- 13.3 training_sessions: pelatih hanya sesi cabangnya
DROP POLICY IF EXISTS "training_sessions_select" ON public.training_sessions;
DROP POLICY IF EXISTS "training_sessions_staff_manage" ON public.training_sessions;

CREATE POLICY "training_sessions_select"
ON public.training_sessions FOR SELECT
USING (
    public.get_my_role() IN ('owner', 'admin')
    OR (public.get_my_role() = 'coach' AND branch_id = public.get_my_branch_id())
);

CREATE POLICY "training_sessions_admin_all"
ON public.training_sessions FOR ALL
USING (public.get_my_role() = 'admin')
WITH CHECK (public.get_my_role() = 'admin');

CREATE POLICY "training_sessions_coach_manage"
ON public.training_sessions FOR ALL
USING (public.get_my_role() = 'coach' AND branch_id = public.get_my_branch_id())
WITH CHECK (public.get_my_role() = 'coach' AND branch_id = public.get_my_branch_id());

-- 13.4 attendances: semua pelatih cabang boleh mengabsen atlet cabangnya
DROP POLICY IF EXISTS "attendances_select" ON public.attendances;
DROP POLICY IF EXISTS "attendances_staff_manage" ON public.attendances;

CREATE POLICY "attendances_select"
ON public.attendances FOR SELECT
USING (
    public.get_my_role() IN ('owner', 'admin')
    OR (public.get_my_role() = 'coach' AND public.is_in_my_branch(athlete_id))
    OR public.is_parent_of(athlete_id)
);

CREATE POLICY "attendances_admin_all"
ON public.attendances FOR ALL
USING (public.get_my_role() = 'admin')
WITH CHECK (public.get_my_role() = 'admin');

CREATE POLICY "attendances_coach_manage"
ON public.attendances FOR ALL
USING (public.get_my_role() = 'coach' AND public.is_in_my_branch(athlete_id))
WITH CHECK (
    public.get_my_role() = 'coach'
    AND public.is_in_my_branch(athlete_id)
    AND EXISTS (
        SELECT 1
        FROM public.training_sessions ts
        WHERE ts.id = attendances.session_id
          AND ts.branch_id = public.get_my_branch_id()
    )
);

-- 13.5 semester_targets: lihat se-cabang, ubah hanya atlet binaan
DROP POLICY IF EXISTS "semester_targets_select" ON public.semester_targets;
DROP POLICY IF EXISTS "semester_targets_staff_manage" ON public.semester_targets;

CREATE POLICY "semester_targets_select"
ON public.semester_targets FOR SELECT
USING (
    public.get_my_role() IN ('owner', 'admin')
    OR (public.get_my_role() = 'coach' AND public.is_in_my_branch(athlete_id))
    OR public.is_parent_of(athlete_id)
);

CREATE POLICY "semester_targets_admin_all"
ON public.semester_targets FOR ALL
USING (public.get_my_role() = 'admin')
WITH CHECK (public.get_my_role() = 'admin');

CREATE POLICY "semester_targets_coach_manage"
ON public.semester_targets FOR ALL
USING (public.get_my_role() = 'coach' AND public.is_coach_of(athlete_id))
WITH CHECK (public.get_my_role() = 'coach' AND public.is_coach_of(athlete_id));

-- 13.6 time_trials: lihat se-cabang, ubah hanya atlet binaan
DROP POLICY IF EXISTS "time_trials_select" ON public.time_trials;
DROP POLICY IF EXISTS "time_trials_staff_manage" ON public.time_trials;

CREATE POLICY "time_trials_select"
ON public.time_trials FOR SELECT
USING (
    public.get_my_role() IN ('owner', 'admin')
    OR (public.get_my_role() = 'coach' AND public.is_in_my_branch(athlete_id))
    OR public.is_parent_of(athlete_id)
);

CREATE POLICY "time_trials_admin_all"
ON public.time_trials FOR ALL
USING (public.get_my_role() = 'admin')
WITH CHECK (public.get_my_role() = 'admin');

CREATE POLICY "time_trials_coach_manage"
ON public.time_trials FOR ALL
USING (public.get_my_role() = 'coach' AND public.is_coach_of(athlete_id))
WITH CHECK (public.get_my_role() = 'coach' AND public.is_coach_of(athlete_id));

-- 13.7 semester_reports: lihat se-cabang, isi hanya atlet binaan
DROP POLICY IF EXISTS "semester_reports_select" ON public.semester_reports;
DROP POLICY IF EXISTS "semester_reports_coach_insert" ON public.semester_reports;
DROP POLICY IF EXISTS "semester_reports_coach_update_draft_only" ON public.semester_reports;

CREATE POLICY "semester_reports_select"
ON public.semester_reports FOR SELECT
USING (
    public.get_my_role() IN ('owner', 'admin')
    OR (public.get_my_role() = 'coach' AND public.is_in_my_branch(athlete_id))
    OR (public.is_parent_of(athlete_id) AND status = 'published')
);

CREATE POLICY "semester_reports_coach_insert"
ON public.semester_reports FOR INSERT
WITH CHECK (
    public.get_my_role() = 'coach'
    AND public.is_coach_of(athlete_id)
    AND public.is_semester_report_open(semester_id)
);

CREATE POLICY "semester_reports_coach_update_draft_only"
ON public.semester_reports FOR UPDATE
USING (
    public.get_my_role() = 'coach'
    AND public.is_coach_of(athlete_id)
    AND status = 'draft'
    AND public.is_semester_report_open(semester_id)
)
WITH CHECK (
    public.get_my_role() = 'coach'
    AND public.is_coach_of(athlete_id)
    AND status IN ('draft', 'published')
    AND public.is_semester_report_open(semester_id)
);

COMMIT;
