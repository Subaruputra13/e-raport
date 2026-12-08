-- ============================================================================
-- FRESH INSTALL: SF Winner E-Rapor (GABUNGAN 0001 s/d 0012)
--
-- Pakai file ini HANYA untuk proyek Supabase yang masih KOSONG.
-- Jika 0001 dan 0002 sudah pernah dijalankan, JANGAN jalankan file ini
-- (akan gagal karena tipe/tabel sudah ada).
-- Cukup jalankan migrasi yang belum pernah dijalankan, berurutan (0003 s/d 0012).
--
-- Cara: Supabase Dashboard -> SQL Editor -> New query -> tempel seluruh isi -> Run.
-- File ini dibungkus BEGIN/COMMIT: jika ada error, tidak ada yang tersimpan setengah.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. CUSTOM ENUMS
-- ============================================================================
CREATE TYPE public.user_role AS ENUM ('owner', 'admin', 'coach', 'parent');
CREATE TYPE public.gender_type AS ENUM ('male', 'female');
CREATE TYPE public.pool_course_type AS ENUM ('lcm_50m', 'scm_25m');
CREATE TYPE public.session_time_type AS ENUM ('pagi', 'sore');
CREATE TYPE public.training_category_type AS ENUM ('pool', 'dryland');
CREATE TYPE public.attendance_status_type AS ENUM ('present', 'sick', 'permit', 'absent');
CREATE TYPE public.stroke_type AS ENUM ('freestyle', 'breaststroke', 'backstroke', 'butterfly', 'individual_medley');
CREATE TYPE public.record_source_type AS ENUM ('time_trial', 'official_meet');
CREATE TYPE public.trial_result_status_type AS ENUM ('valid', 'dq', 'dnf', 'dns');
CREATE TYPE public.report_status_type AS ENUM ('draft', 'published');

-- ============================================================================
-- 2. VALIDATION & UTILITY FUNCTIONS (IMMUTABLE)
-- ============================================================================

-- 2.1 Validator Struktur JSONB Skor Rubrik (Wajib Bulat 1 s/d 5 untuk semua key)
CREATE OR REPLACE FUNCTION public.is_valid_score_map(p_scores JSONB, p_required_keys TEXT[])
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    v_key TEXT;
    v_val NUMERIC;
BEGIN
    IF p_scores IS NULL OR jsonb_typeof(p_scores) <> 'object' THEN
        RETURN FALSE;
    END IF;

    FOREACH v_key IN ARRAY p_required_keys LOOP
        IF NOT (p_scores ? v_key) THEN
            RETURN FALSE;
        END IF;
        IF jsonb_typeof(p_scores -> v_key) <> 'number' THEN
            RETURN FALSE;
        END IF;
        v_val := (p_scores ->> v_key)::NUMERIC;
        IF v_val < 1 OR v_val > 5 OR MOD(v_val, 1) <> 0 THEN
            RETURN FALSE;
        END IF;
    END LOOP;

    RETURN TRUE;
END;
$$;

-- 2.2 Konversi Milidetik ke Format Standar Renang (MM:SS.cc)
CREATE OR REPLACE FUNCTION public.format_swim_time(p_ms INTEGER)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    v_minutes INTEGER;
    v_seconds INTEGER;
    v_centiseconds INTEGER;
BEGIN
    IF p_ms IS NULL THEN
        RETURN '-';
    END IF;
    v_minutes := p_ms / 60000;
    v_seconds := (p_ms % 60000) / 1000;
    v_centiseconds := (p_ms % 1000) / 10;
    RETURN LPAD(v_minutes::TEXT, 2, '0') || ':' ||
           LPAD(v_seconds::TEXT, 2, '0') || '.' ||
           LPAD(v_centiseconds::TEXT, 2, '0');
END;
$$;

-- 2.3 Kalkulasi Kelompok Umur (KU) Standar Akuatik Indonesia
CREATE OR REPLACE FUNCTION public.calculate_ku_group(
    p_birth_date DATE,
    p_ref_year INTEGER DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER
)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    v_age INTEGER;
BEGIN
    IF p_birth_date IS NULL THEN
        RETURN '-';
    END IF;
    v_age := p_ref_year - EXTRACT(YEAR FROM p_birth_date)::INTEGER;

    IF v_age <= 9 THEN
        RETURN 'KU V (<= 9 Tahun)';
    ELSIF v_age BETWEEN 10 AND 11 THEN
        RETURN 'KU IV (10-11 Tahun)';
    ELSIF v_age BETWEEN 12 AND 13 THEN
        RETURN 'KU III (12-13 Tahun)';
    ELSIF v_age BETWEEN 14 AND 15 THEN
        RETURN 'KU II (14-15 Tahun)';
    ELSIF v_age BETWEEN 16 AND 18 THEN
        RETURN 'KU I (16-18 Tahun)';
    ELSE
        RETURN 'Senior (>= 19 Tahun)';
    END IF;
END;
$$;

-- ============================================================================
-- 3. CORE TABLES
-- ============================================================================

-- 3.1 Tabel Profiles (Terhubung 1-to-1 dengan Supabase auth.users)
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    role public.user_role NOT NULL DEFAULT 'parent',
    phone TEXT, -- Format rekomendasi: 628xxxxxxxxxx untuk fitur wa.me
    avatar_url TEXT,
    must_change_password BOOLEAN NOT NULL DEFAULT true,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.2 Tabel Semesters (Periode Evaluasi & Kontrol Buka/Tutup Rapor)
CREATE TABLE public.semesters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL, -- Contoh: 'Semester Ganjil (Jul - Des 2026)'
    academic_year INTEGER NOT NULL, -- Contoh: 2026 (Acuan hitung usia KU)
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT false,
    is_report_open BOOLEAN NOT NULL DEFAULT false,
    head_coach_name TEXT,
    club_leader_name TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_semester_dates CHECK (end_date >= start_date)
);

-- Menjamin maksimal hanya ada 1 semester yang berstatus aktif pada satu waktu
CREATE UNIQUE INDEX idx_only_one_active_semester
ON public.semesters (is_active)
WHERE is_active = true;

-- 3.3 Tabel Athletes (Khusus Kelompok Prestasi SF Winner)
CREATE TABLE public.athletes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    nickname TEXT,
    birth_date DATE NOT NULL,
    gender public.gender_type NOT NULL,
    nisn_or_member_id TEXT UNIQUE,
    main_stroke TEXT,
    squad_level TEXT NOT NULL DEFAULT 'Prestasi',
    join_date DATE NOT NULL DEFAULT CURRENT_DATE, -- Acuan awal hitung pembagi absensi
    avatar_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.4 Tabel Relasi Orang Tua & Atlet (Mendukung Kakak-Beradik & Ayah-Ibu)
CREATE TABLE public.parent_athletes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    athlete_id UUID NOT NULL REFERENCES public.athletes(id) ON DELETE CASCADE,
    relationship TEXT NOT NULL DEFAULT 'Orang Tua', -- 'Ayah', 'Ibu', 'Wali'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (parent_id, athlete_id)
);

-- 3.5 Tabel Master Nomor Lomba (Swim Events)
CREATE TABLE public.swim_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    distance_m INTEGER NOT NULL CHECK (distance_m IN (50, 100, 200, 400, 800, 1500)),
    stroke public.stroke_type NOT NULL,
    display_name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    UNIQUE (distance_m, stroke)
);

-- 3.6 Tabel Sesi Latihan (Dibuka Pelatih saat akan Absen)
CREATE TABLE public.training_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
    coach_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    session_date DATE NOT NULL DEFAULT CURRENT_DATE,
    session_time public.session_time_type NOT NULL,
    category public.training_category_type NOT NULL DEFAULT 'pool',
    topic_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (semester_id, session_date, session_time, category)
);

-- 3.7 Tabel Detail Absensi Harian Atlet
CREATE TABLE public.attendances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES public.training_sessions(id) ON DELETE CASCADE,
    athlete_id UUID NOT NULL REFERENCES public.athletes(id) ON DELETE CASCADE,
    status public.attendance_status_type NOT NULL DEFAULT 'present',
    notes TEXT,
    recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (session_id, athlete_id)
);

-- 3.8 Tabel Target & Limit Semester per Nomor Lomba & Ukuran Kolam
CREATE TABLE public.semester_targets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
    athlete_id UUID NOT NULL REFERENCES public.athletes(id) ON DELETE CASCADE,
    swim_event_id UUID NOT NULL REFERENCES public.swim_events(id) ON DELETE RESTRICT,
    pool_course public.pool_course_type NOT NULL DEFAULT 'lcm_50m',
    initial_time_ms INTEGER NOT NULL CHECK (initial_time_ms > 0),
    target_time_ms INTEGER NOT NULL CHECK (target_time_ms > 0),
    competition_limit_ms INTEGER CHECK (competition_limit_ms > 0),
    best_time_ms INTEGER CHECK (best_time_ms > 0),
    best_time_source public.record_source_type,
    best_time_event_name TEXT,
    best_time_date DATE,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (semester_id, athlete_id, swim_event_id, pool_course)
);

-- 3.9 Tabel Riwayat Time Trial & Hasil Kejuaraan (Mendukung DQ/DNF/DNS & Cumulative Splits)
CREATE TABLE public.time_trials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    target_id UUID REFERENCES public.semester_targets(id) ON DELETE SET NULL,
    semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
    athlete_id UUID NOT NULL REFERENCES public.athletes(id) ON DELETE CASCADE,
    swim_event_id UUID NOT NULL REFERENCES public.swim_events(id) ON DELETE RESTRICT,
    pool_course public.pool_course_type NOT NULL DEFAULT 'lcm_50m',
    recorded_date DATE NOT NULL DEFAULT CURRENT_DATE,
    result_status public.trial_result_status_type NOT NULL DEFAULT 'valid',
    result_time_ms INTEGER,
    dq_or_status_reason TEXT, -- Contoh: 'False start' / 'Underwater > 15m'
    splits_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- Format splits_json: [{"distance_m": 50, "cumulative_ms": 34100, "lap_ms": 34100}, {"distance_m": 100, "cumulative_ms": 72900, "lap_ms": 38800}]
    source public.record_source_type NOT NULL DEFAULT 'time_trial',
    event_name TEXT NOT NULL DEFAULT 'Time Trial Internal SF Winner',
    notes TEXT,
    coach_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_trial_result_consistency CHECK (
        (result_status = 'valid' AND result_time_ms IS NOT NULL AND result_time_ms > 0)
        OR (result_status <> 'valid' AND result_time_ms IS NULL)
    ),
    CONSTRAINT chk_splits_is_array CHECK (jsonb_typeof(splits_json) = 'array')
);

-- 3.10 Tabel Utama Rapor Semester Kelompok Prestasi
CREATE TABLE public.semester_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
    athlete_id UUID NOT NULL REFERENCES public.athletes(id) ON DELETE CASCADE,
    coach_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,

    -- Snapshot Antropometri & Klasifikasi KU Semester Berjalan
    age_group_ku TEXT NOT NULL,
    height_cm NUMERIC(5,2) CHECK (height_cm > 0),
    weight_kg NUMERIC(5,2) CHECK (weight_kg > 0),
    arm_span_cm NUMERIC(5,2) CHECK (arm_span_cm > 0),

    -- Snapshot Rekapitulasi Kehadiran (Dihitung sejak join_date atlet)
    pool_total_sessions INTEGER NOT NULL DEFAULT 0 CHECK (pool_total_sessions >= 0),
    pool_present_count INTEGER NOT NULL DEFAULT 0 CHECK (pool_present_count >= 0),
    dryland_total_sessions INTEGER NOT NULL DEFAULT 0 CHECK (dryland_total_sessions >= 0),
    dryland_present_count INTEGER NOT NULL DEFAULT 0 CHECK (dryland_present_count >= 0),
    sick_count INTEGER NOT NULL DEFAULT 0 CHECK (sick_count >= 0),
    permit_count INTEGER NOT NULL DEFAULT 0 CHECK (permit_count >= 0),
    absent_count INTEGER NOT NULL DEFAULT 0 CHECK (absent_count >= 0),
    commitment_percentage NUMERIC(5,2) NOT NULL DEFAULT 0.00 CHECK (commitment_percentage >= 0 AND commitment_percentage <= 100),

    -- Evaluasi Teknik Balap (Race Mechanics, Skala Bulat 1-5)
    race_mechanics_scores JSONB NOT NULL DEFAULT '{
        "start_underwater": 3,
        "stroke_efficiency_dps": 3,
        "tempo_stroke_rate": 3,
        "turn_push_off": 3,
        "pacing_finish": 3
    }'::jsonb,

    -- Penguasaan 4 Gaya Utama (Skala Bulat 1-5)
    stroke_mastery_scores JSONB NOT NULL DEFAULT '{
        "butterfly": 3,
        "backstroke": 3,
        "breaststroke": 3,
        "freestyle": 3
    }'::jsonb,

    -- Kondisi Fisik & Mental Kompetisi (Skala Bulat 1-5)
    physical_mental_scores JSONB NOT NULL DEFAULT '{
        "aerobic_endurance": 3,
        "sprint_anaerobic_power": 3,
        "dryland_core_strength": 3,
        "race_mentality": 3,
        "discipline_coachability": 3
    }'::jsonb,

    -- Catatan Evaluasi Pelatih & Proyeksi Kompetisi
    coach_evaluation_notes TEXT,
    next_semester_focus TEXT,
    focus_events_projection TEXT,
    competition_readiness_status TEXT DEFAULT 'Siap Diturunkan pada Kejuaraan Antar Perkumpulan / Kejurda',

    -- Status Publikasi & Jejak Audit
    status public.report_status_type NOT NULL DEFAULT 'draft',
    published_at TIMESTAMPTZ,
    published_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (semester_id, athlete_id),
    CONSTRAINT chk_race_mechanics_scores CHECK (
        public.is_valid_score_map(
            race_mechanics_scores,
            ARRAY['start_underwater', 'stroke_efficiency_dps', 'tempo_stroke_rate', 'turn_push_off', 'pacing_finish']
        )
    ),
    CONSTRAINT chk_stroke_mastery_scores CHECK (
        public.is_valid_score_map(
            stroke_mastery_scores,
            ARRAY['butterfly', 'backstroke', 'breaststroke', 'freestyle']
        )
    ),
    CONSTRAINT chk_physical_mental_scores CHECK (
        public.is_valid_score_map(
            physical_mental_scores,
            ARRAY['aerobic_endurance', 'sprint_anaerobic_power', 'dryland_core_strength', 'race_mentality', 'discipline_coachability']
        )
    )
);

-- ============================================================================
-- 4. PERFORMANCE INDEXES (UNTUK QUERY ANALITIK & RLS CEPAT)
-- ============================================================================
CREATE INDEX idx_parent_athletes_parent ON public.parent_athletes(parent_id);
CREATE INDEX idx_parent_athletes_athlete ON public.parent_athletes(athlete_id);
CREATE INDEX idx_training_sessions_semester_date ON public.training_sessions(semester_id, session_date);
CREATE INDEX idx_attendances_athlete ON public.attendances(athlete_id);
CREATE INDEX idx_attendances_session ON public.attendances(session_id);
CREATE INDEX idx_semester_targets_lookup ON public.semester_targets(semester_id, athlete_id, swim_event_id, pool_course);
CREATE INDEX idx_time_trials_best_lookup ON public.time_trials(semester_id, athlete_id, swim_event_id, pool_course, result_time_ms)
WHERE result_status = 'valid';
CREATE INDEX idx_time_trials_alltime_pb ON public.time_trials(athlete_id, swim_event_id, pool_course, result_time_ms)
WHERE result_status = 'valid';
CREATE INDEX idx_semester_reports_lookup ON public.semester_reports(semester_id, athlete_id, status);

-- ============================================================================
-- 5. BUSINESS LOGIC FUNCTIONS & AUTOMATION TRIGGERS
-- ============================================================================

-- 5.1 Trigger Otomatis Update `updated_at`
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_semesters_updated_at BEFORE UPDATE ON public.semesters FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_athletes_updated_at BEFORE UPDATE ON public.athletes FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_training_sessions_updated_at BEFORE UPDATE ON public.training_sessions FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_attendances_updated_at BEFORE UPDATE ON public.attendances FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_semester_targets_updated_at BEFORE UPDATE ON public.semester_targets FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_time_trials_updated_at BEFORE UPDATE ON public.time_trials FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_semester_reports_updated_at BEFORE UPDATE ON public.semester_reports FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 5.2 Helper: Ambil Role User Aktif Saat Ini (Aman dari search_path hijacking)
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role
    FROM public.profiles
    WHERE id = auth.uid() AND is_active = true;
$$;

-- 5.3 Helper: Cek Apakah User Aktif Adalah Orang Tua dari Atlet Tertentu
CREATE OR REPLACE FUNCTION public.is_parent_of(p_athlete_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.parent_athletes pa
        JOIN public.profiles pr ON pr.id = pa.parent_id
        WHERE pa.parent_id = auth.uid()
          AND pa.athlete_id = p_athlete_id
          AND pr.is_active = true
    );
$$;

-- 5.4 Helper: Cek Apakah Periode Pengisian Rapor Semester Sedang Dibuka
CREATE OR REPLACE FUNCTION public.is_semester_report_open(p_semester_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        (SELECT is_report_open FROM public.semesters WHERE id = p_semester_id),
        false
    );
$$;

-- 5.5 Proteksi Kolom Sensitif `profiles` Saat User Mengupdate Profilnya Sendiri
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
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_profile_columns
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_columns();

-- 5.6 Fungsi Tarik Otomatis All-Time Personal Best (Per Nomor Lomba & Ukuran Kolam)
CREATE OR REPLACE FUNCTION public.get_all_time_pb_ms(
    p_athlete_id UUID,
    p_swim_event_id UUID,
    p_pool_course public.pool_course_type
)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_pb INTEGER;
BEGIN
    IF auth.uid() IS NOT NULL
       AND public.get_my_role() NOT IN ('owner', 'admin', 'coach')
       AND NOT public.is_parent_of(p_athlete_id) THEN
        RAISE EXCEPTION 'Akses ditolak untuk melihat Personal Best atlet ini.';
    END IF;

    SELECT MIN(pb_candidate) INTO v_pb
    FROM (
        SELECT tt.result_time_ms AS pb_candidate
        FROM public.time_trials tt
        WHERE tt.athlete_id = p_athlete_id
          AND tt.swim_event_id = p_swim_event_id
          AND tt.pool_course = p_pool_course
          AND tt.result_status = 'valid'
          AND tt.result_time_ms IS NOT NULL
        UNION ALL
        SELECT st.initial_time_ms AS pb_candidate
        FROM public.semester_targets st
        WHERE st.athlete_id = p_athlete_id
          AND st.swim_event_id = p_swim_event_id
          AND st.pool_course = p_pool_course
    ) AS history;

    RETURN v_pb;
END;
$$;

-- 5.7 Fungsi Kalkulasi Kehadiran Atlet Berbasis `join_date`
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
    v_join_date DATE;
    v_total_scheduled INTEGER;
    v_total_present INTEGER;
BEGIN
    -- Otorisasi: hanya staf internal atau orang tua dari atlet bersangkutan
    IF public.get_my_role() NOT IN ('owner', 'admin', 'coach')
       AND NOT public.is_parent_of(p_athlete_id) THEN
        RAISE EXCEPTION 'Akses ditolak untuk melihat rekap kehadiran atlet ini.';
    END IF;

    SELECT a.join_date INTO v_join_date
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

-- 5.8 Sinkronisasi `best_time_ms` Dua Arah (Menangani INSERT/UPDATE/DELETE & Mengabaikan DQ/DNF/DNS)
CREATE OR REPLACE FUNCTION public.recalculate_single_target_best_time(
    p_semester_id UUID,
    p_athlete_id UUID,
    p_swim_event_id UUID,
    p_pool_course public.pool_course_type
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_fastest RECORD;
BEGIN
    SELECT tt.result_time_ms, tt.source, tt.event_name, tt.recorded_date
    INTO v_fastest
    FROM public.time_trials tt
    WHERE tt.semester_id = p_semester_id
      AND tt.athlete_id = p_athlete_id
      AND tt.swim_event_id = p_swim_event_id
      AND tt.pool_course = p_pool_course
      AND tt.result_status = 'valid'
      AND tt.result_time_ms IS NOT NULL
    ORDER BY tt.result_time_ms ASC, tt.recorded_date ASC
    LIMIT 1;

    UPDATE public.semester_targets
    SET best_time_ms = v_fastest.result_time_ms,
        best_time_source = v_fastest.source,
        best_time_event_name = v_fastest.event_name,
        best_time_date = v_fastest.recorded_date,
        updated_at = NOW()
    WHERE semester_id = p_semester_id
      AND athlete_id = p_athlete_id
      AND swim_event_id = p_swim_event_id
      AND pool_course = p_pool_course;
END;
$$;

-- Auto-link `target_id` saat `time_trials` diinput atau diubah
CREATE OR REPLACE FUNCTION public.link_time_trial_to_target()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    SELECT st.id INTO NEW.target_id
    FROM public.semester_targets st
    WHERE st.semester_id = NEW.semester_id
      AND st.athlete_id = NEW.athlete_id
      AND st.swim_event_id = NEW.swim_event_id
      AND st.pool_course = NEW.pool_course
    LIMIT 1;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_link_time_trial_target
BEFORE INSERT OR UPDATE ON public.time_trials
FOR EACH ROW EXECUTE FUNCTION public.link_time_trial_to_target();

-- Trigger utama sinkronisasi Best Time pada `time_trials`
CREATE OR REPLACE FUNCTION public.sync_best_time_on_target()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        PERFORM public.recalculate_single_target_best_time(
            OLD.semester_id, OLD.athlete_id, OLD.swim_event_id, OLD.pool_course
        );
    END IF;

    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        IF TG_OP = 'INSERT' OR (
            NEW.semester_id IS DISTINCT FROM OLD.semester_id OR
            NEW.athlete_id IS DISTINCT FROM OLD.athlete_id OR
            NEW.swim_event_id IS DISTINCT FROM OLD.swim_event_id OR
            NEW.pool_course IS DISTINCT FROM OLD.pool_course OR
            NEW.result_time_ms IS DISTINCT FROM OLD.result_time_ms OR
            NEW.result_status IS DISTINCT FROM OLD.result_status OR
            NEW.source IS DISTINCT FROM OLD.source OR
            NEW.event_name IS DISTINCT FROM OLD.event_name
        ) THEN
            PERFORM public.recalculate_single_target_best_time(
                NEW.semester_id, NEW.athlete_id, NEW.swim_event_id, NEW.pool_course
            );
        END IF;
    END IF;

    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_sync_best_time
AFTER INSERT OR UPDATE OR DELETE ON public.time_trials
FOR EACH ROW EXECUTE FUNCTION public.sync_best_time_on_target();

-- Jika Target Semester baru dibuat setelah Time Trial terlanjur diinput, langsung sinkronkan!
CREATE OR REPLACE FUNCTION public.sync_target_on_create()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.time_trials
    SET target_id = NEW.id
    WHERE semester_id = NEW.semester_id
      AND athlete_id = NEW.athlete_id
      AND swim_event_id = NEW.swim_event_id
      AND pool_course = NEW.pool_course;

    PERFORM public.recalculate_single_target_best_time(
        NEW.semester_id, NEW.athlete_id, NEW.swim_event_id, NEW.pool_course
    );

    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_sync_target_on_create
AFTER INSERT ON public.semester_targets
FOR EACH ROW EXECUTE FUNCTION public.sync_target_on_create();

-- 5.9 Otomatisasi Snapshot Kehadiran, KU & Timestamp Saat Rapor Dipublikasikan
CREATE OR REPLACE FUNCTION public.handle_report_publication_snapshot()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_birth_date DATE;
    v_academic_year INTEGER;
    v_summary RECORD;
BEGIN
    -- Isi KU otomatis dan rekap kehadiran terbaru selama status masih draft atau baru saja dipublish
    IF TG_OP = 'INSERT' OR OLD.status = 'draft' THEN
        SELECT a.birth_date INTO v_birth_date FROM public.athletes a WHERE a.id = NEW.athlete_id;
        SELECT s.academic_year INTO v_academic_year FROM public.semesters s WHERE s.id = NEW.semester_id;

        NEW.age_group_ku := public.calculate_ku_group(v_birth_date, v_academic_year);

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

CREATE TRIGGER trg_report_publication_snapshot
BEFORE INSERT OR UPDATE ON public.semester_reports
FOR EACH ROW EXECUTE FUNCTION public.handle_report_publication_snapshot();

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.semesters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.athletes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_athletes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.swim_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.semester_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_trials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.semester_reports ENABLE ROW LEVEL SECURITY;

-- 6.1 Policies untuk `profiles`
CREATE POLICY "profiles_select"
ON public.profiles FOR SELECT
USING (id = auth.uid() OR public.get_my_role() IN ('owner', 'admin', 'coach'));

CREATE POLICY "profiles_update_self"
ON public.profiles FOR UPDATE
USING (id = auth.uid() AND is_active = true)
WITH CHECK (id = auth.uid() AND is_active = true);

CREATE POLICY "profiles_admin_all"
ON public.profiles FOR ALL
USING (public.get_my_role() = 'admin')
WITH CHECK (public.get_my_role() = 'admin');

-- 6.2 Policies untuk Master Data (`semesters` & `swim_events`)
CREATE POLICY "semesters_select"
ON public.semesters FOR SELECT TO authenticated
USING (public.get_my_role() IS NOT NULL);

CREATE POLICY "semesters_admin_all"
ON public.semesters FOR ALL
USING (public.get_my_role() = 'admin')
WITH CHECK (public.get_my_role() = 'admin');

CREATE POLICY "swim_events_select"
ON public.swim_events FOR SELECT TO authenticated
USING (public.get_my_role() IS NOT NULL);

CREATE POLICY "swim_events_admin_all"
ON public.swim_events FOR ALL
USING (public.get_my_role() = 'admin')
WITH CHECK (public.get_my_role() = 'admin');

-- 6.3 Policies untuk `athletes` & `parent_athletes`
CREATE POLICY "athletes_select"
ON public.athletes FOR SELECT
USING (
    public.get_my_role() IN ('owner', 'admin', 'coach')
    OR public.is_parent_of(id)
);

CREATE POLICY "athletes_admin_all"
ON public.athletes FOR ALL
USING (public.get_my_role() = 'admin')
WITH CHECK (public.get_my_role() = 'admin');

CREATE POLICY "parent_athletes_select"
ON public.parent_athletes FOR SELECT
USING (
    public.get_my_role() IN ('owner', 'admin', 'coach')
    OR (parent_id = auth.uid() AND public.get_my_role() = 'parent')
);

CREATE POLICY "parent_athletes_admin_all"
ON public.parent_athletes FOR ALL
USING (public.get_my_role() = 'admin')
WITH CHECK (public.get_my_role() = 'admin');

-- 6.4 Policies untuk `training_sessions` & `attendances`
CREATE POLICY "training_sessions_select"
ON public.training_sessions FOR SELECT TO authenticated
USING (public.get_my_role() IS NOT NULL);

CREATE POLICY "training_sessions_staff_manage"
ON public.training_sessions FOR ALL
USING (public.get_my_role() IN ('admin', 'coach'))
WITH CHECK (public.get_my_role() IN ('admin', 'coach'));

CREATE POLICY "attendances_select"
ON public.attendances FOR SELECT
USING (
    public.get_my_role() IN ('owner', 'admin', 'coach')
    OR public.is_parent_of(athlete_id)
);

CREATE POLICY "attendances_staff_manage"
ON public.attendances FOR ALL
USING (public.get_my_role() IN ('admin', 'coach'))
WITH CHECK (public.get_my_role() IN ('admin', 'coach'));

-- 6.5 Policies untuk `semester_targets` & `time_trials`
CREATE POLICY "semester_targets_select"
ON public.semester_targets FOR SELECT
USING (
    public.get_my_role() IN ('owner', 'admin', 'coach')
    OR public.is_parent_of(athlete_id)
);

CREATE POLICY "semester_targets_staff_manage"
ON public.semester_targets FOR ALL
USING (public.get_my_role() IN ('admin', 'coach'))
WITH CHECK (public.get_my_role() IN ('admin', 'coach'));

CREATE POLICY "time_trials_select"
ON public.time_trials FOR SELECT
USING (
    public.get_my_role() IN ('owner', 'admin', 'coach')
    OR public.is_parent_of(athlete_id)
);

CREATE POLICY "time_trials_staff_manage"
ON public.time_trials FOR ALL
USING (public.get_my_role() IN ('admin', 'coach'))
WITH CHECK (public.get_my_role() IN ('admin', 'coach'));

-- 6.6 Policies untuk `semester_reports` (Proteksi Periode Buka/Tutup & Lock Published)
-- Orang Tua HANYA bisa melihat rapor anaknya yang berstatus 'published'
CREATE POLICY "semester_reports_select"
ON public.semester_reports FOR SELECT
USING (
    public.get_my_role() IN ('owner', 'admin', 'coach')
    OR (public.is_parent_of(athlete_id) AND status = 'published')
);

-- Admin memegang kendali penuh (termasuk Unpublish dari 'published' -> 'draft' & Delete)
CREATE POLICY "semester_reports_admin_all"
ON public.semester_reports FOR ALL
USING (public.get_my_role() = 'admin')
WITH CHECK (public.get_my_role() = 'admin');

-- Pelatih hanya bisa membuat rapor baru jika periode rapor dibuka oleh Admin
CREATE POLICY "semester_reports_coach_insert"
ON public.semester_reports FOR INSERT
WITH CHECK (
    public.get_my_role() = 'coach'
    AND public.is_semester_report_open(semester_id)
);

-- Pelatih hanya bisa mengedit rapor yang MASIH 'draft' saat periode rapor dibuka
-- (Pelatih dapat mengubah 'draft' -> 'published', namun setelah 'published' baris otomatis terkunci bagi Pelatih)
CREATE POLICY "semester_reports_coach_update_draft_only"
ON public.semester_reports FOR UPDATE
USING (
    public.get_my_role() = 'coach'
    AND status = 'draft'
    AND public.is_semester_report_open(semester_id)
)
WITH CHECK (
    public.get_my_role() = 'coach'
    AND status IN ('draft', 'published')
    AND public.is_semester_report_open(semester_id)
);

-- ============================================================================
-- 7. SEEDER DATA AWAL: NOMOR LOMBA RESMI KELOMPOK PRESTASI
-- ============================================================================
INSERT INTO public.swim_events (distance_m, stroke, display_name, sort_order) VALUES
    (50, 'freestyle', '50m Gaya Bebas', 1),
    (100, 'freestyle', '100m Gaya Bebas', 2),
    (200, 'freestyle', '200m Gaya Bebas', 3),
    (400, 'freestyle', '400m Gaya Bebas', 4),
    (800, 'freestyle', '800m Gaya Bebas', 5),
    (1500, 'freestyle', '1500m Gaya Bebas', 6),
    (50, 'butterfly', '50m Gaya Kupu-kupu', 7),
    (100, 'butterfly', '100m Gaya Kupu-kupu', 8),
    (200, 'butterfly', '200m Gaya Kupu-kupu', 9),
    (50, 'backstroke', '50m Gaya Punggung', 10),
    (100, 'backstroke', '100m Gaya Punggung', 11),
    (200, 'backstroke', '200m Gaya Punggung', 12),
    (50, 'breaststroke', '50m Gaya Dada', 13),
    (100, 'breaststroke', '100m Gaya Dada', 14),
    (200, 'breaststroke', '200m Gaya Dada', 15),
    (100, 'individual_medley', '100m Gaya Ganti Perorangan (IM - Kolam 25m)', 16),
    (200, 'individual_medley', '200m Gaya Ganti Perorangan (IM)', 17),
    (400, 'individual_medley', '400m Gaya Ganti Perorangan (IM)', 18)
ON CONFLICT (distance_m, stroke) DO NOTHING;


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


-- ============================================================================
-- MIGRASI 0003: REVISI V1.1 (KEAMANAN DATA, TRANSAKSI ATOMIK & RPC SKALA KLUB)
-- ============================================================================

-- 1. Hapus fungsi SQL yang tidak terpakai (Audit #13)
DROP FUNCTION IF EXISTS public.format_swim_time(INTEGER);

-- 2. Pergantian Semester Aktif secara Atomik dalam 1 Transaksi (Audit #8)
CREATE OR REPLACE FUNCTION public.set_active_semester(p_semester_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF public.get_my_role() IS DISTINCT FROM 'admin' THEN
        RAISE EXCEPTION 'Akses ditolak: Hanya Admin yang dapat mengubah semester aktif.';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.semesters WHERE id = p_semester_id) THEN
        RAISE EXCEPTION 'Semester tidak ditemukan.';
    END IF;

    UPDATE public.semesters
    SET is_active = false
    WHERE is_active = true AND id <> p_semester_id;

    UPDATE public.semesters
    SET is_active = true
    WHERE id = p_semester_id AND is_active = false;
END;
$$;

-- 3. Perbarui get_all_time_pb_ms agar mendukung pengecualian semester aktif (Audit #7)
DROP FUNCTION IF EXISTS public.get_all_time_pb_ms(UUID, UUID, public.pool_course_type);

CREATE OR REPLACE FUNCTION public.get_all_time_pb_ms(
    p_athlete_id UUID,
    p_swim_event_id UUID,
    p_pool_course public.pool_course_type,
    p_exclude_semester_id UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_pb INTEGER;
BEGIN
    IF auth.uid() IS NOT NULL
       AND public.get_my_role() NOT IN ('owner', 'admin', 'coach')
       AND NOT public.is_parent_of(p_athlete_id) THEN
        RAISE EXCEPTION 'Akses ditolak untuk melihat Personal Best atlet ini.';
    END IF;

    SELECT MIN(pb_candidate) INTO v_pb
    FROM (
        SELECT tt.result_time_ms AS pb_candidate
        FROM public.time_trials tt
        WHERE tt.athlete_id = p_athlete_id
          AND tt.swim_event_id = p_swim_event_id
          AND tt.pool_course = p_pool_course
          AND tt.result_status = 'valid'
          AND tt.result_time_ms IS NOT NULL
          AND (p_exclude_semester_id IS NULL OR tt.semester_id <> p_exclude_semester_id)
        UNION ALL
        SELECT st.initial_time_ms AS pb_candidate
        FROM public.semester_targets st
        WHERE st.athlete_id = p_athlete_id
          AND st.swim_event_id = p_swim_event_id
          AND st.pool_course = p_pool_course
          AND (p_exclude_semester_id IS NULL OR st.semester_id <> p_exclude_semester_id)
    ) AS history;

    RETURN v_pb;
END;
$$;

-- 4. RPC Rekap Kehadiran Seluruh Atlet Aktif per Semester (Bebas Limit 1000 Baris - Audit #3, #13, #14)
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
BEGIN
    IF public.get_my_role() NOT IN ('owner', 'admin', 'coach') THEN
        RAISE EXCEPTION 'Akses ditolak untuk melihat rekap kehadiran semester.';
    END IF;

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
       AND ts.session_date >= a.join_date
    LEFT JOIN public.attendances att
        ON att.session_id = ts.id
       AND att.athlete_id = a.id
    WHERE a.is_active = true
    GROUP BY a.id;
END;
$$;

-- ============================================================================
-- MIGRASI 0004: CABANG & PELATIH PENANGGUNG JAWAB (REVISI v1.2)
-- Jalankan sekali di Supabase SQL Editor setelah 0001, 0002, dan 0003.
-- Dibungkus BEGIN/COMMIT: jika ada error, tidak ada perubahan yang tersimpan.
-- ============================================================================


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

-- Cabang awal klub: Depok dan Bekasi (nama dapat diganti Admin)
INSERT INTO public.branches (name) VALUES ('Depok'), ('Bekasi')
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
-- 3. Isi data lama ke cabang "Depok" (pada instalasi baru tabel masih kosong)
-- ---------------------------------------------------------------------------
UPDATE public.profiles
SET branch_id = (SELECT id FROM public.branches WHERE name = 'Depok')
WHERE role = 'coach' AND branch_id IS NULL;

UPDATE public.athletes
SET branch_id = (SELECT id FROM public.branches WHERE name = 'Depok')
WHERE branch_id IS NULL;

UPDATE public.training_sessions
SET branch_id = (SELECT id FROM public.branches WHERE name = 'Depok')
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

-- Personal Best: pelatih hanya boleh melihat atlet cabangnya (aturan R6)
CREATE OR REPLACE FUNCTION public.get_all_time_pb_ms(
    p_athlete_id UUID,
    p_swim_event_id UUID,
    p_pool_course public.pool_course_type,
    p_exclude_semester_id UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_pb INTEGER;
BEGIN
    -- Otorisasi: owner/admin, pelatih di cabang yang sama, atau orang tua atlet.
    -- COALESCE menolak juga pemanggil tanpa login (get_my_role() bernilai NULL).
    IF NOT COALESCE(
        public.get_my_role() IN ('owner', 'admin')
        OR (public.get_my_role() = 'coach' AND public.is_in_my_branch(p_athlete_id))
        OR public.is_parent_of(p_athlete_id),
        false
    ) THEN
        RAISE EXCEPTION 'Akses ditolak untuk melihat Personal Best atlet ini.';
    END IF;

    SELECT MIN(pb_candidate) INTO v_pb
    FROM (
        SELECT tt.result_time_ms AS pb_candidate
        FROM public.time_trials tt
        WHERE tt.athlete_id = p_athlete_id
          AND tt.swim_event_id = p_swim_event_id
          AND tt.pool_course = p_pool_course
          AND tt.result_status = 'valid'
          AND tt.result_time_ms IS NOT NULL
          AND (p_exclude_semester_id IS NULL OR tt.semester_id <> p_exclude_semester_id)
        UNION ALL
        SELECT st.initial_time_ms AS pb_candidate
        FROM public.semester_targets st
        WHERE st.athlete_id = p_athlete_id
          AND st.swim_event_id = p_swim_event_id
          AND st.pool_course = p_pool_course
          AND (p_exclude_semester_id IS NULL OR st.semester_id <> p_exclude_semester_id)
    ) AS history;

    RETURN v_pb;
END;
$$;

-- ============================================================================
-- 0006: NOMOR LOMBA 25m UNTUK EMPAT GAYA
-- ============================================================================

ALTER TABLE public.swim_events DROP CONSTRAINT IF EXISTS swim_events_distance_m_check;
ALTER TABLE public.swim_events
    ADD CONSTRAINT swim_events_distance_m_check
    CHECK (distance_m IN (25, 50, 100, 200, 400, 800, 1500));

-- Beri jarak antar urutan supaya nomor 25m bisa berada di depan nomor 50m tiap gaya
UPDATE public.swim_events
SET sort_order = sort_order * 10
WHERE NOT EXISTS (SELECT 1 FROM public.swim_events WHERE distance_m = 25);

INSERT INTO public.swim_events (distance_m, stroke, display_name, sort_order) VALUES
    (25, 'freestyle', '25m Gaya Bebas', 5),
    (25, 'butterfly', '25m Gaya Kupu-kupu', 65),
    (25, 'backstroke', '25m Gaya Punggung', 95),
    (25, 'breaststroke', '25m Gaya Dada', 125)
ON CONFLICT (distance_m, stroke) DO NOTHING;


-- ============================================================================
-- 0007: STATUS ABSENSI "TELAT" (late)
-- Telat dihitung hadir pada persentase komitmen. Nilai 'absent' dipertahankan
-- untuk data lama. Fungsi rekap versi akhir ada di bagian 0008 di bawah.
-- ============================================================================

ALTER TYPE public.attendance_status_type ADD VALUE IF NOT EXISTS 'late' AFTER 'present';

-- ============================================================================
-- 0008: HITUNGAN "TELAT" DI REKAP DAN RAPOR
-- ============================================================================

ALTER TABLE public.semester_reports
    ADD COLUMN IF NOT EXISTS late_count INTEGER NOT NULL DEFAULT 0 CHECK (late_count >= 0);

-- Tipe kembalian berubah, jadi fungsi harus dihapus dulu
DROP FUNCTION IF EXISTS public.get_athlete_attendance_summary(UUID, UUID);
DROP FUNCTION IF EXISTS public.get_semester_attendance_summaries(UUID);

-- ---------------------------------------------------------------------------
-- Rekap kehadiran satu atlet
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.get_athlete_attendance_summary(
    p_semester_id UUID,
    p_athlete_id UUID
)
RETURNS TABLE (
    pool_total_sessions INTEGER,
    pool_present_count INTEGER,
    dryland_total_sessions INTEGER,
    dryland_present_count INTEGER,
    late_count INTEGER,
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
        COUNT(*) FILTER (WHERE ts.category = 'pool' AND att.status IN ('present', 'late'))::INTEGER,
        COUNT(*) FILTER (WHERE ts.category = 'dryland')::INTEGER,
        COUNT(*) FILTER (WHERE ts.category = 'dryland' AND att.status IN ('present', 'late'))::INTEGER,
        COUNT(*) FILTER (WHERE att.status = 'late')::INTEGER,
        COUNT(*) FILTER (WHERE att.status = 'sick')::INTEGER,
        COUNT(*) FILTER (WHERE att.status = 'permit')::INTEGER,
        COUNT(*) FILTER (WHERE att.status = 'absent')::INTEGER
    INTO
        pool_total_sessions,
        pool_present_count,
        dryland_total_sessions,
        dryland_present_count,
        late_count,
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
-- Rekap kehadiran semua atlet
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.get_semester_attendance_summaries(p_semester_id UUID)
RETURNS TABLE (
    athlete_id UUID,
    pool_total_sessions INTEGER,
    pool_present_count INTEGER,
    dryland_total_sessions INTEGER,
    dryland_present_count INTEGER,
    late_count INTEGER,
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
        COUNT(ts.id) FILTER (WHERE ts.category = 'pool' AND att.status IN ('present', 'late'))::INTEGER AS pool_present_count,
        COUNT(ts.id) FILTER (WHERE ts.category = 'dryland')::INTEGER AS dryland_total_sessions,
        COUNT(ts.id) FILTER (WHERE ts.category = 'dryland' AND att.status IN ('present', 'late'))::INTEGER AS dryland_present_count,
        COUNT(ts.id) FILTER (WHERE att.status = 'late')::INTEGER AS late_count,
        COUNT(ts.id) FILTER (WHERE att.status = 'sick')::INTEGER AS sick_count,
        COUNT(ts.id) FILTER (WHERE att.status = 'permit')::INTEGER AS permit_count,
        COUNT(ts.id) FILTER (WHERE att.status = 'absent')::INTEGER AS absent_count,
        COUNT(ts.id) FILTER (WHERE att.status IS NULL)::INTEGER AS unrecorded_count,
        CASE
            WHEN COUNT(ts.id) > 0 THEN
                ROUND(
                    (COUNT(ts.id) FILTER (WHERE att.status IN ('present', 'late'))::NUMERIC / COUNT(ts.id)::NUMERIC) * 100,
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
-- Salinan rapor: tambah late_count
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
        NEW.late_count := v_summary.late_count;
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

-- ============================================================================
-- 0009: BIODATA & FOTO ATLET UNTUK HALAMAN 1 RAPOR
-- Kolom tempat lahir & path foto atlet, bucket privat `athlete-photos`.
-- ============================================================================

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


-- ============================================================================
-- 0010: KOLAM 20m UNTUK TIME TRIAL LATIHAN
-- Hanya untuk time trial nomor 20m di cabang yang punya kolam 20m (Bekasi);
-- tidak bisa jadi target semester/kejuaraan resmi dan tidak terlihat orang tua.
-- Nilai enum baru dibandingkan sebagai teks karena belum boleh dipakai
-- langsung di transaksi yang sama.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Ukuran kolam & nomor lomba 20m
-- ---------------------------------------------------------------------------
ALTER TYPE public.pool_course_type ADD VALUE IF NOT EXISTS 'pool_20m';

ALTER TABLE public.swim_events DROP CONSTRAINT IF EXISTS swim_events_distance_m_check;
ALTER TABLE public.swim_events
    ADD CONSTRAINT swim_events_distance_m_check
    CHECK (distance_m IN (20, 25, 50, 100, 200, 400, 800, 1500));

-- Urutan: tepat sebelum nomor 25m tiap gaya
INSERT INTO public.swim_events (distance_m, stroke, display_name, sort_order) VALUES
    (20, 'freestyle', '20m Gaya Bebas', 3),
    (20, 'butterfly', '20m Gaya Kupu-kupu', 63),
    (20, 'backstroke', '20m Gaya Punggung', 93),
    (20, 'breaststroke', '20m Gaya Dada', 123)
ON CONFLICT (distance_m, stroke) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Penanda cabang yang punya kolam 20m
-- ---------------------------------------------------------------------------
ALTER TABLE public.branches
    ADD COLUMN IF NOT EXISTS has_pool_20m BOOLEAN NOT NULL DEFAULT false;

UPDATE public.branches SET has_pool_20m = true WHERE name = 'Bekasi';

-- ---------------------------------------------------------------------------
-- 3. Validasi kolam 20m pada time trial & target semester
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_pool_20m()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_distance INTEGER;
    v_is_pool_20m BOOLEAN := NEW.pool_course::text = 'pool_20m';
    v_has_pool BOOLEAN;
BEGIN
    SELECT e.distance_m INTO v_distance
    FROM public.swim_events e
    WHERE e.id = NEW.swim_event_id;

    IF (v_distance = 20) IS DISTINCT FROM v_is_pool_20m AND v_distance IS NOT NULL THEN
        RAISE EXCEPTION 'Nomor 20m hanya bisa dicatat di kolam 20m, dan kolam 20m hanya untuk nomor 20m.';
    END IF;

    IF v_is_pool_20m THEN
        IF TG_TABLE_NAME = 'semester_targets' THEN
            RAISE EXCEPTION 'Kolam 20m hanya untuk catatan time trial latihan, tidak bisa dijadikan target semester.';
        END IF;

        IF NEW.source::text <> 'time_trial' THEN
            RAISE EXCEPTION 'Kolam 20m hanya untuk time trial latihan, bukan kejuaraan resmi.';
        END IF;

        SELECT b.has_pool_20m INTO v_has_pool
        FROM public.athletes a
        JOIN public.branches b ON b.id = a.branch_id
        WHERE a.id = NEW.athlete_id;

        IF NOT COALESCE(v_has_pool, false) THEN
            RAISE EXCEPTION 'Cabang atlet ini tidak memiliki kolam 20m.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_pool_20m ON public.time_trials;
CREATE TRIGGER trg_validate_pool_20m
BEFORE INSERT OR UPDATE OF pool_course, swim_event_id, source, athlete_id ON public.time_trials
FOR EACH ROW EXECUTE FUNCTION public.validate_pool_20m();

DROP TRIGGER IF EXISTS trg_validate_pool_20m ON public.semester_targets;
CREATE TRIGGER trg_validate_pool_20m
BEFORE INSERT OR UPDATE OF pool_course, swim_event_id, athlete_id ON public.semester_targets
FOR EACH ROW EXECUTE FUNCTION public.validate_pool_20m();

-- ---------------------------------------------------------------------------
-- 4. Orang tua tidak melihat catatan kolam 20m
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "time_trials_select" ON public.time_trials;
CREATE POLICY "time_trials_select"
ON public.time_trials FOR SELECT
USING (
    public.get_my_role() IN ('owner', 'admin')
    OR (public.get_my_role() = 'coach' AND public.is_in_my_branch(athlete_id))
    OR (public.is_parent_of(athlete_id) AND pool_course::text <> 'pool_20m')
);

-- Personal Best kolam 20m juga hanya untuk staf
CREATE OR REPLACE FUNCTION public.get_all_time_pb_ms(
    p_athlete_id UUID,
    p_swim_event_id UUID,
    p_pool_course public.pool_course_type,
    p_exclude_semester_id UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_pb INTEGER;
BEGIN
    -- Otorisasi: owner/admin, pelatih di cabang yang sama, atau orang tua atlet.
    -- COALESCE menolak juga pemanggil tanpa login (get_my_role() bernilai NULL).
    IF NOT COALESCE(
        public.get_my_role() IN ('owner', 'admin')
        OR (public.get_my_role() = 'coach' AND public.is_in_my_branch(p_athlete_id))
        OR (public.is_parent_of(p_athlete_id) AND p_pool_course::text <> 'pool_20m'),
        false
    ) THEN
        RAISE EXCEPTION 'Akses ditolak untuk melihat Personal Best atlet ini.';
    END IF;

    SELECT MIN(pb_candidate) INTO v_pb
    FROM (
        SELECT tt.result_time_ms AS pb_candidate
        FROM public.time_trials tt
        WHERE tt.athlete_id = p_athlete_id
          AND tt.swim_event_id = p_swim_event_id
          AND tt.pool_course = p_pool_course
          AND tt.result_status = 'valid'
          AND tt.result_time_ms IS NOT NULL
          AND (p_exclude_semester_id IS NULL OR tt.semester_id <> p_exclude_semester_id)
        UNION ALL
        SELECT st.initial_time_ms AS pb_candidate
        FROM public.semester_targets st
        WHERE st.athlete_id = p_athlete_id
          AND st.swim_event_id = p_swim_event_id
          AND st.pool_course = p_pool_course
          AND (p_exclude_semester_id IS NULL OR st.semester_id <> p_exclude_semester_id)
    ) AS history;

    RETURN v_pb;
END;
$$;

-- ============================================================================
-- 0011. ABSENSI BISA DINONAKTIFKAN PER CABANG PER SEMESTER
-- Tanpa baris setelan, absensi dianggap aktif.
-- ============================================================================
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

-- ============================================================================
-- 0012. KOTAK IDENTITAS & ANTROPOMETRI RAPOR BISA DISEMBUNYIKAN PER SEMESTER
-- Bawaan true: semester baru menampilkan kotak ini.
-- ============================================================================
ALTER TABLE public.semesters
    ADD COLUMN IF NOT EXISTS show_report_identity BOOLEAN NOT NULL DEFAULT true;

COMMIT;
