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
