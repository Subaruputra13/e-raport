-- ============================================================================
-- MIGRASI 0010: KOLAM 20m UNTUK TIME TRIAL LATIHAN (CABANG BEKASI)
-- Jalankan sekali di Supabase SQL Editor setelah 0009.
--
-- - Ukuran kolam baru `pool_20m` dan nomor lomba 20m untuk 4 gaya.
-- - branches.has_pool_20m: cabang yang punya kolam 20m (awal: Bekasi).
-- - Kolam 20m hanya untuk TIME TRIAL latihan nomor 20m:
--     * tidak bisa dijadikan target semester (jadi tidak masuk rapor),
--     * tidak bisa dicatat sebagai kejuaraan resmi,
--     * hanya untuk atlet di cabang yang punya kolam 20m,
--     * tidak terlihat oleh orang tua (catatan pelatih).
--
-- Catatan: nilai enum baru dibandingkan sebagai teks (`::text`) karena nilai
-- enum yang baru ditambah belum boleh dipakai di transaksi yang sama.
-- ============================================================================

BEGIN;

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

COMMIT;
