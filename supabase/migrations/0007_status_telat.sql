-- ============================================================================
-- MIGRASI 0007: STATUS ABSENSI "TELAT" (late)
-- Jalankan sekali di Supabase SQL Editor setelah 0006.
--
-- Pilihan status absensi di aplikasi menjadi: Hadir, Telat, Sakit, Izin.
-- Nilai enum 'absent' (Alpa) TIDAK dihapus agar data lama tetap valid dan
-- tetap terhitung di kolom absent_count; aplikasi hanya tidak menawarkannya lagi.
-- Telat dihitung sebagai hadir pada persentase komitmen.
-- ============================================================================

-- ADD VALUE dijalankan di luar transaksi: nilai baru baru bisa dipakai setelah commit.
ALTER TYPE public.attendance_status_type ADD VALUE IF NOT EXISTS 'late' AFTER 'present';

BEGIN;

-- ---------------------------------------------------------------------------
-- Rekap kehadiran satu atlet: 'late' ikut dihitung hadir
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
        COUNT(*) FILTER (WHERE ts.category = 'pool' AND att.status IN ('present', 'late'))::INTEGER,
        COUNT(*) FILTER (WHERE ts.category = 'dryland')::INTEGER,
        COUNT(*) FILTER (WHERE ts.category = 'dryland' AND att.status IN ('present', 'late'))::INTEGER,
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
-- Rekap kehadiran semua atlet: 'late' ikut dihitung hadir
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
        COUNT(ts.id) FILTER (WHERE ts.category = 'pool' AND att.status IN ('present', 'late'))::INTEGER AS pool_present_count,
        COUNT(ts.id) FILTER (WHERE ts.category = 'dryland')::INTEGER AS dryland_total_sessions,
        COUNT(ts.id) FILTER (WHERE ts.category = 'dryland' AND att.status IN ('present', 'late'))::INTEGER AS dryland_present_count,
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

COMMIT;
