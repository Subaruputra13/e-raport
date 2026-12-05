-- ============================================================================
-- MIGRASI 0005: BATASI PERSONAL BEST PER CABANG
-- Jalankan sekali di Supabase SQL Editor setelah 0004.
-- ============================================================================

BEGIN;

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

COMMIT;
