# Dokumen Revisi Teknis v1.2 — Cabang & Pelatih Penanggung Jawab

**Target Eksekutor:** Coding Agent / Model AI Hemat Token (*Small / Fast Coding Model*)
**Basis Kode:** `sf-winner-e-raport` (Next.js 15 App Router, TypeScript, Tailwind CSS v4, Supabase SSR)
**Dasar:** PRD v2.1 (`docs/prd_sf_winner_v2.1.md`) dan Revisi v1.1 (`docs/revisi_v1.1.md`, sudah diterapkan).

---

## Aturan Eksekusi untuk Model AI (WAJIB DIIKUTI)

1. **Kerjakan berurutan dari Fase 1 sampai Fase 6.** Tipe di Fase 1 dipakai oleh fase berikutnya.
2. **Jangan menambah paket npm baru.**
3. **Gunakan nama file, fungsi, kolom, dan tipe persis seperti dokumen ini.**
4. **Baca file target sebelum mengedit.** Jangan menghapus kode di sekitar bagian yang diubah.
5. **Jangan mengubah migrasi lama** (`0001`, `0002`, `0003`). Semua SQL baru masuk ke `supabase/migrations/0004_cabang_pelatih.sql`.
6. **Jangan mengubah `.env.local`.**
7. **Teks antarmuka dan pesan error dalam Bahasa Indonesia.** Nama variabel dan fungsi dalam Bahasa Inggris.
8. **Jangan menambah fitur di luar dokumen ini** (lihat bagian "Di Luar Cakupan").
9. Jalankan `npm run typecheck` di akhir Fase 1 sampai Fase 5. Jalankan seluruh gerbang verifikasi di Fase 6.

---

## Ringkasan Kebutuhan (Keputusan Final)

SF Winner Swimming Club punya **2 cabang** kelompok prestasi. Aturan bisnis yang sudah disepakati:

| No | Aturan |
| :---: | :--- |
| R1 | Setiap atlet berada di **tepat 1 cabang**. |
| R2 | Setiap pelatih berada di **tepat 1 cabang**. Tidak ada pelatih yang mengajar di 2 cabang. |
| R3 | Setiap atlet punya **1 pelatih penanggung jawab** (`athletes.coach_id`) dari cabang yang sama. Cabang 1 punya 3 pelatih yang masing-masing memegang sebagian atlet; cabang 2 punya 1 pelatih yang memegang semua atletnya. Aturannya sama untuk kedua cabang. |
| R4 | **Absensi dipisah per cabang.** Semua pelatih di satu cabang latihan bersama, jadi satu sesi latihan dimiliki satu cabang. Semua pelatih di cabang itu boleh mengisi absensinya. |
| R5 | Rekap kehadiran atlet hanya menghitung sesi cabang atlet tersebut sejak `join_date`. |
| R6 | Target, time trial, dan E-Rapor atlet **hanya boleh diubah oleh pelatih penanggung jawabnya** (dan Admin). Pelatih boleh **melihat** data atlet lain di cabangnya, tetapi tidak boleh melihat data cabang lain. |
| R7 | **Tidak ada lagi "Kepala Pelatih"** di rapor. PDF hanya memuat 2 tanda tangan: **Pelatih Evaluasi** (pelatih penanggung jawab atlet) dan **Ketua Klub**. |
| R8 | Nama Pelatih Evaluasi **disalin ke rapor** (`semester_reports.evaluator_name`) setiap kali rapor draft disimpan atau diterbitkan. Setelah terbit, nama itu terkunci sehingga PDF tidak berubah walau pelatihnya diganti. |
| R9 | Rapor tidak bisa diterbitkan bila atlet belum punya pelatih penanggung jawab. |
| R10 | **Semester aktif tetap 1** dan **periode rapor (`is_report_open`) tetap 1 tombol untuk semua cabang.** |
| R11 | Kolom `semesters.head_coach_name` **tidak dihapus** dari database, tetapi tidak dipakai lagi di form dan PDF. |
| R12 | Data lama (atlet, pelatih, sesi, rapor) dimasukkan ke cabang bernama **"Cabang 1"** lewat migrasi. Admin bisa mengganti namanya. Rapor lama yang sudah terbit tetap mencetak nama yang sama seperti sebelum revisi. |
| R13 | Admin, Owner, dan Orang Tua tidak terikat cabang. Owner dan Admin melihat semua cabang dengan filter per cabang. |

### Di Luar Cakupan (JANGAN DIKERJAKAN)

- Periode rapor berbeda per cabang.
- Pelatih yang mengajar di lebih dari 1 cabang.
- Rubrik atau format rapor berbeda per cabang.
- Pemindahan otomatis riwayat absensi saat atlet pindah cabang.
- Fitur kepala pelatih (akses atau tanda tangan).

---

## Peta Kebutuhan ke Task

| Kebutuhan | Task |
| :--- | :--- |
| R1, R2, R3, R12 (skema & data lama) | 1.1, 1.2 |
| R4, R5 (absensi per cabang) | 1.1, 3.1, 4.1 |
| R6 (hak akses) | 1.1, 2.2, 3.1, 3.2, 4.2–4.5 |
| R7, R8, R9, R11 (pelatih evaluasi) | 1.1, 3.2, 3.3, 5.3, 5.4 |
| R13 (filter per cabang) | 5.1, 5.2 |
| Manajemen cabang & penugasan | 3.3, 5.5–5.8 |

---

## Fase 1 — Migrasi Database & Tipe TypeScript

### Task 1.1: Buat `supabase/migrations/0004_cabang_pelatih.sql`

**Aksi:** Buat file baru dengan isi **persis** seperti di bawah.

**Isi singkat:** tabel `branches`, kolom cabang dan pelatih, pengisian data lama, aturan unik sesi per cabang, fungsi bantu akses, validasi pelatih atlet, rekap kehadiran per cabang, salinan nama Pelatih Evaluasi di rapor, dan aturan RLS baru.

Fungsi rekap kehadiran yang ditulis ulang di sini juga menutup celah lama: sebelumnya fungsi itu tidak menolak pemanggil tanpa login (`get_my_role()` bernilai `NULL`).

```sql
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
```

> Policy `semester_reports_admin_all` dari `0001` **tidak diubah** dan tetap berlaku.

### Task 1.2: Perbarui `src/types/database.ts`

**Aksi:** Edit file ini sesuai skema baru. Jangan mengubah bagian lain.

1. **Tambahkan tabel `branches`** di dalam `Tables`, tepat sebelum `profiles: {`:
   ```ts
         branches: {
           Row: {
             id: string;
             name: string;
             is_active: boolean;
             created_at: string;
             updated_at: string;
           };
           Insert: {
             id?: string;
             name: string;
             is_active?: boolean;
             created_at?: string;
             updated_at?: string;
           };
           Update: {
             id?: string;
             name?: string;
             is_active?: boolean;
             created_at?: string;
             updated_at?: string;
           };
           Relationships: [];
         };
   ```
2. **`profiles`**: tambahkan `branch_id: string | null;` di `Row`, dan `branch_id?: string | null;` di `Insert` dan `Update` (letakkan setelah `is_active`).
3. **`athletes`**:
   - `Row`: tambahkan `branch_id: string;` dan `coach_id: string | null;` setelah `is_active`.
   - `Insert`: tambahkan `branch_id: string;` (**wajib**, tanpa `?`) dan `coach_id?: string | null;`.
   - `Update`: tambahkan `branch_id?: string;` dan `coach_id?: string | null;`.
4. **`training_sessions`**:
   - `Row`: tambahkan `branch_id: string;` setelah `semester_id`.
   - `Insert`: tambahkan `branch_id: string;` (**wajib**).
   - `Update`: tambahkan `branch_id?: string;`.
5. **`semester_reports`**:
   - `Row`: tambahkan `branch_id: string | null;` dan `evaluator_name: string | null;` setelah `coach_id`.
   - `Insert` dan `Update`: tambahkan `branch_id?: string | null;` dan `evaluator_name?: string | null;`.
6. **`Functions`**: tambahkan tiga fungsi berikut setelah `get_my_role`:
   ```ts
         get_my_branch_id: {
           Args: Record<string, never>;
           Returns: string | null;
         };
         is_in_my_branch: {
           Args: { p_athlete_id: string };
           Returns: boolean;
         };
         is_coach_of: {
           Args: { p_athlete_id: string };
           Returns: boolean;
         };
   ```
7. **Jangan menghapus** `head_coach_name` dari tipe `semesters`. Kolomnya masih ada di database.

> **Checkpoint Fase 1:** Jalankan `npm run typecheck`. Error di `createAthleteAction` (kolom `branch_id` wajib) dan `saveAttendanceSessionAction` (`branch_id` wajib) memang **diharapkan** dan diperbaiki di Fase 3. Error lain harus diperbaiki sekarang.

---

## Fase 2 — Pustaka Bersama

### Task 2.1: Tambahkan helper di `src/lib/domain.ts`

**Aksi:** Tambahkan dua fungsi berikut di bagian paling bawah `src/lib/domain.ts`:

```ts
/** Daftar pelatih yang berada di cabang tertentu (dipakai form penugasan atlet). */
export function filterCoachesByBranch<T extends { branch_id: string | null }>(
  coaches: T[],
  branchId: string
): T[] {
  if (!branchId) return [];
  return coaches.filter((c) => c.branch_id === branchId);
}

/** Nama yang tercetak pada tanda tangan "Pelatih Evaluasi" di PDF rapor. */
export function getEvaluatorSignatureName(
  evaluatorName: string | null | undefined,
  coachName: string | null | undefined
): string {
  return evaluatorName?.trim() || coachName?.trim() || "Pelatih Evaluasi SF Winner";
}
```

### Task 2.2: Buat `src/lib/athlete-access.ts`

**Aksi:** Buat file baru dengan isi persis:

```ts
import type { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/types/database";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Pelatih hanya boleh mengubah target, time trial, dan rapor atlet binaannya.
 * Admin selalu boleh. Mengembalikan pesan error, atau null bila diizinkan.
 * RLS di database tetap menjadi pengaman utama; fungsi ini memberi pesan yang jelas.
 */
export async function checkAthleteOwnership(
  supabase: ServerClient,
  role: UserRole,
  userId: string,
  athleteId: string
): Promise<string | null> {
  if (role === "admin") return null;

  const { data } = await supabase
    .from("athletes")
    .select("coach_id")
    .eq("id", athleteId)
    .maybeSingle();

  if (!data || data.coach_id !== userId) {
    return "Anda hanya dapat mengubah data atlet binaan Anda.";
  }
  return null;
}
```

---

## Fase 3 — Server Actions (`src/app/actions/*`)

### Task 3.1: Edit `src/app/actions/coach.ts`

1. Tambahkan impor:
   ```ts
   import { checkAthleteOwnership } from "@/lib/athlete-access";
   ```
2. **`saveAttendanceSessionAction`**:
   - Ganti `const { userId } = await requireAuth(["coach", "admin"]);` menjadi:
     ```ts
     const { userId, profile } = await requireAuth(["coach", "admin"]);
     const branchId = profile.branch_id;
     if (!branchId) {
       return { ok: false, error: "Akun Anda belum terhubung ke cabang. Hubungi Admin." };
     }
     ```
   - Pada objek `.upsert({...})` ke `training_sessions`, tambahkan `branch_id: branchId,` tepat di bawah `semester_id: payload.semesterId,`.
   - Ganti `{ onConflict: "semester_id,session_date,session_time,category" }` menjadi:
     ```ts
     { onConflict: "branch_id,semester_id,session_date,session_time,category" }
     ```
   - **Jangan** menerima `branchId` dari payload klien. Cabang selalu diambil dari profil di server.
3. **`upsertSemesterTargetAction`**:
   - Ganti `const { userId } = await requireAuth(["coach", "admin"]);` menjadi `const { userId, profile } = await requireAuth(["coach", "admin"]);`.
   - Tepat setelah `const supabase = await createClient();`, tambahkan:
     ```ts
     const ownershipError = await checkAthleteOwnership(
       supabase,
       profile.role,
       userId,
       payload.athleteId
     );
     if (ownershipError) return { ok: false, error: ownershipError };
     ```
4. **`saveTimeTrialAction`**:
   - Ganti `const { userId } = await requireAuth(["coach", "admin"]);` menjadi `const { userId, profile } = await requireAuth(["coach", "admin"]);`.
   - Tepat setelah `const supabase = await createClient();` (sebelum `if (payload.resultStatus === "valid")`), tambahkan blok `checkAthleteOwnership` yang sama seperti langkah 3.
5. Fungsi lain di file ini tidak berubah.

### Task 3.2: Edit `src/app/actions/reports.ts`

1. Tambahkan impor `import { checkAthleteOwnership } from "@/lib/athlete-access";`.
2. Di `saveSemesterReportAction`:
   - Ganti `const { userId } = await requireAuth(["coach", "admin"]);` menjadi `const { userId, profile } = await requireAuth(["coach", "admin"]);`.
   - Tepat setelah `const supabase = await createClient();`, tambahkan:
     ```ts
     const ownershipError = await checkAthleteOwnership(
       supabase,
       profile.role,
       userId,
       payload.athleteId
     );
     if (ownershipError) return { ok: false, error: ownershipError };
     ```
   - **Hapus** baris `coach_id: userId,` dari objek `.upsert({...})`. Kolom `coach_id`, `branch_id`, dan `evaluator_name` diisi otomatis oleh trigger database dari pelatih penanggung jawab atlet. Ini mencegah nama Admin tercetak sebagai Pelatih Evaluasi.
3. `unpublishReportAction` tidak berubah.

### Task 3.3: Edit `src/app/actions/admin.ts`

1. **`createUserAction`**:
   - Setelah baris `const phone = normalizeWaPhone(rawPhone);`, tambahkan:
     ```ts
     const branchId = String(formData.get("branch_id") ?? "").trim();
     ```
   - Setelah pemeriksaan `if (!VALID_ROLES.includes(role)) {...}`, tambahkan:
     ```ts
     if (role === "coach" && !branchId) {
       return { error: "Pilih cabang untuk akun Pelatih." };
     }
     ```
   - Pada `admin.from("profiles").insert({...})`, tambahkan:
     ```ts
     branch_id: role === "coach" ? branchId : null,
     ```
2. **`createSemesterAction`**: hapus baris `const headCoachName = ...` dan hapus `head_coach_name: headCoachName,` dari objek insert.
3. **`createAthleteAction`**:
   - Setelah baris `const joinDate = ...`, tambahkan:
     ```ts
     const branchId = String(formData.get("branch_id") ?? "").trim();
     const coachId = String(formData.get("coach_id") ?? "").trim() || null;
     ```
   - Setelah pemeriksaan wajib isi yang sudah ada, tambahkan:
     ```ts
     if (!branchId) {
       return { error: "Pilih cabang atlet." };
     }
     ```
   - Pada objek insert `athletes`, tambahkan `branch_id: branchId,` dan `coach_id: coachId,`.
4. **Tambahkan action baru** di bawah `toggleAthleteActiveAction`:
   ```ts
   /** Admin menetapkan cabang & pelatih penanggung jawab atlet. */
   export async function updateAthleteAssignmentAction(formData: FormData) {
     await requireAuth(["admin"]);
     const athleteId = String(formData.get("id") ?? "");
     const branchId = String(formData.get("branch_id") ?? "").trim();
     const coachId = String(formData.get("coach_id") ?? "").trim() || null;
     if (!athleteId || !branchId) return;

     const supabase = await createClient();
     const { error } = await supabase
       .from("athletes")
       .update({ branch_id: branchId, coach_id: coachId })
       .eq("id", athleteId);

     if (error) {
       redirect(`/admin/athletes?err=${encodeURIComponent(error.message)}`);
     }

     revalidatePath("/admin");
     revalidatePath("/admin/athletes");
     revalidatePath("/admin/reports");
   }
   ```
5. **Tambahkan action baru** di bawah `resetUserPasswordAction`:
   ```ts
   /** Admin memindahkan pelatih ke cabang lain. Atlet binaannya di cabang lama otomatis dilepas oleh trigger database. */
   export async function updateCoachBranchAction(formData: FormData) {
     await requireAuth(["admin"]);
     const coachId = String(formData.get("id") ?? "");
     const branchId = String(formData.get("branch_id") ?? "").trim();
     if (!coachId || !branchId) return;

     const supabase = await createClient();
     const { error } = await supabase
       .from("profiles")
       .update({ branch_id: branchId })
       .eq("id", coachId)
       .eq("role", "coach");

     if (error) {
       redirect(`/admin/users?err=${encodeURIComponent(error.message)}`);
     }

     revalidatePath("/admin/users");
     revalidatePath("/admin/athletes");
   }
   ```
6. **Tambahkan bagian baru** di bawah blok "FR-03: MANAJEMEN SEMESTER" (sebelum "FR-04: PROFIL ATLET"):
   ```ts
   // ============================================================================
   // FR-17: MANAJEMEN CABANG
   // ============================================================================

   export async function createBranchAction(
     _prev: AdminActionState,
     formData: FormData
   ): Promise<AdminActionState> {
     await requireAuth(["admin"]);
     const name = String(formData.get("name") ?? "").trim();
     if (!name) return { error: "Nama cabang wajib diisi." };

     const supabase = await createClient();
     const { error } = await supabase.from("branches").insert({ name });

     if (error) {
       if (error.code === "23505") return { error: "Nama cabang sudah dipakai." };
       return { error: error.message };
     }

     revalidatePath("/admin/branches");
     return { success: `Cabang "${name}" berhasil ditambahkan.` };
   }

   export async function renameBranchAction(formData: FormData) {
     await requireAuth(["admin"]);
     const branchId = String(formData.get("id") ?? "");
     const name = String(formData.get("name") ?? "").trim();
     if (!branchId) return;
     if (!name) {
       redirect(`/admin/branches?err=${encodeURIComponent("Nama cabang wajib diisi.")}`);
     }

     const supabase = await createClient();
     const { error } = await supabase
       .from("branches")
       .update({ name })
       .eq("id", branchId);

     if (error) {
       const message = error.code === "23505" ? "Nama cabang sudah dipakai." : error.message;
       redirect(`/admin/branches?err=${encodeURIComponent(message)}`);
     }

     revalidatePath("/admin/branches");
     revalidatePath("/admin/athletes");
     revalidatePath("/admin/users");
   }

   export async function toggleBranchActiveAction(formData: FormData) {
     await requireAuth(["admin"]);
     const branchId = String(formData.get("id") ?? "");
     const nextActive = formData.get("next_active") === "true";
     if (!branchId) return;

     const supabase = await createClient();
     const { error } = await supabase
       .from("branches")
       .update({ is_active: nextActive })
       .eq("id", branchId);

     if (error) {
       redirect(`/admin/branches?err=${encodeURIComponent(error.message)}`);
     }

     revalidatePath("/admin/branches");
   }
   ```

> **Checkpoint Fase 2–3:** Jalankan `npm run typecheck`. Error di komponen halaman yang dikerjakan di Fase 4–5 boleh tersisa.

---

## Fase 4 — Halaman Pelatih (`src/app/coach/*`)

Konstanta berikut dipakai di beberapa halaman agar query `.in()` tidak pernah menerima array kosong:

```ts
const NO_MATCH_ID = "00000000-0000-0000-0000-000000000000";
```

Deklarasikan konstanta ini di bagian atas **setiap** file yang memakainya (di luar fungsi komponen).

### Task 4.1: Edit `src/app/coach/attendance/page.tsx`

1. Tambahkan impor `import { requireAuth } from "@/lib/auth";`.
2. Baris pertama di dalam fungsi `CoachAttendancePage`, sebelum `const { session: requestedSessionId } = ...`:
   ```ts
   const { profile } = await requireAuth(["coach"]);
   ```
3. Setelah blok `if (!activeSemester) {...}`, tambahkan:
   ```ts
   if (!profile.branch_id) {
     return (
       <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm font-medium text-amber-900">
         Akun Anda belum terhubung ke cabang. Hubungi Admin.
       </div>
     );
   }

   const { data: myBranch } = await supabase
     .from("branches")
     .select("name")
     .eq("id", profile.branch_id)
     .maybeSingle();
   ```
4. Query `athletes` dan `training_sessions` **tidak perlu diubah**. RLS sudah membatasi pelatih ke atlet dan sesi cabangnya.
5. Di header halaman, ganti paragraf `Semester Aktif: ...` menjadi:
   ```tsx
   <p className="text-sm text-slate-600">
     Cabang:{" "}
     <span className="font-semibold text-slate-900">{myBranch?.name ?? "-"}</span>
     {" • "}Semester Aktif:{" "}
     <span className="font-semibold text-slate-900">{activeSemester.name}</span>
   </p>
   ```
6. Ganti teks keterangan rekap `Dihitung hanya dari sesi latihan sejak tanggal bergabung (join_date) tiap atlet.` menjadi:
   `Dihitung hanya dari sesi latihan cabang Anda sejak tanggal bergabung (join_date) tiap atlet.`

### Task 4.2: Edit `src/app/coach/targets/page.tsx`

1. Tambahkan impor `import { requireAuth } from "@/lib/auth";` dan konstanta `NO_MATCH_ID` di atas komponen.
2. Baris pertama di dalam fungsi: `const { userId } = await requireAuth(["coach"]);`
3. Ganti blok `const [{ data: athletes }, { data: events }, { data: targets }] = await Promise.all([...]);` dengan:
   ```ts
   // Hanya atlet binaan pelatih ini (termasuk yang nonaktif agar namanya tetap tampil)
   const { data: athletes } = await supabase
     .from("athletes")
     .select("id, full_name, is_active")
     .eq("coach_id", userId)
     .order("full_name");

   const myAthleteIds = (athletes ?? []).map((a) => a.id);

   const [{ data: events }, { data: targets }] = await Promise.all([
     supabase
       .from("swim_events")
       .select("id, display_name, distance_m")
       .order("sort_order"),
     supabase
       .from("semester_targets")
       .select("*")
       .eq("semester_id", activeSemester.id)
       .in("athlete_id", myAthleteIds.length > 0 ? myAthleteIds : [NO_MATCH_ID])
       .order("updated_at", { ascending: false }),
   ]);
   ```
4. Tepat sebelum `<TargetForm ... />`, tambahkan pesan bila pelatih belum punya atlet binaan:
   ```tsx
   {myAthleteIds.length === 0 && (
     <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
       Anda belum memiliki atlet binaan. Minta Admin menetapkan pelatih penanggung jawab atlet.
     </p>
   )}
   ```
5. Ubah judul `Daftar Target Semester (...)` menjadi `Target Atlet Binaan Saya (...)`.

### Task 4.3: Edit `src/app/coach/time-trials/page.tsx`

1. Tambahkan impor `requireAuth` dan konstanta `NO_MATCH_ID`.
2. Baris pertama di dalam fungsi: `const { userId } = await requireAuth(["coach"]);`
3. Ganti blok `Promise.all` dengan pola yang sama seperti Task 4.2:
   - Query `athletes` dengan `.eq("coach_id", userId)` (tanpa filter `is_active`), lalu `myAthleteIds`.
   - Query `time_trials` tambahkan `.in("athlete_id", myAthleteIds.length > 0 ? myAthleteIds : [NO_MATCH_ID])` sebelum `.order(...)`, dan **pertahankan** `.limit(50)`.
4. Tambahkan pesan "Anda belum memiliki atlet binaan..." yang sama seperti Task 4.2 tepat sebelum `<TimeTrialForm ... />`.
5. Ubah judul `Riwayat Time Trial Semester Ini (...)` menjadi `Riwayat Time Trial Atlet Binaan Saya (...)`.

### Task 4.4: Edit `src/app/coach/reports/page.tsx`

1. Tambahkan impor `import { requireAuth } from "@/lib/auth";`.
2. Baris pertama di dalam fungsi: `const { userId } = await requireAuth(["coach"]);`
3. Pada query `athletes`, tambahkan `.eq("coach_id", userId)` setelah `.eq("is_active", true)`.
4. Ubah teks kolom pertama tabel dari `Atlet` menjadi `Atlet Binaan`.
5. Bila daftar atlet kosong, tampilkan di dalam `<div className="rounded-xl border border-slate-200 bg-white p-6">` (sebelum tabel):
   ```tsx
   {(athletes ?? []).length === 0 && (
     <p className="mb-4 text-sm text-slate-600">
       Anda belum memiliki atlet binaan. Minta Admin menetapkan pelatih penanggung jawab atlet.
     </p>
   )}
   ```

### Task 4.5: Edit `src/app/coach/reports/[athleteId]/page.tsx`

1. Tambahkan impor `import { requireAuth } from "@/lib/auth";`.
2. Baris pertama di dalam fungsi: `const { userId } = await requireAuth(["coach"]);`
3. Tepat setelah `if (!athlete) notFound();`, tambahkan:
   ```tsx
   if (athlete.coach_id !== userId) {
     return (
       <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm font-medium text-amber-900">
         Atlet ini bukan binaan Anda. E-Rapor hanya dapat diisi oleh pelatih penanggung jawab.
         Hubungi Admin bila penugasan pelatih perlu diubah.
       </div>
     );
   }
   ```
   Atlet dari cabang lain otomatis `null` karena RLS, sehingga tetap jatuh ke `notFound()`.

### Task 4.6: Edit `src/app/coach/page.tsx`

1. Tambahkan impor `import { requireAuth } from "@/lib/auth";`.
2. Baris pertama di dalam fungsi: `const { userId } = await requireAuth(["coach"]);`
3. Tambahkan query ketiga di `Promise.all` awal, dan ubah destrukturisasinya menjadi `[{ data: activeSemester }, { count: athleteCount }, { count: myAthleteCount }]`:
   ```ts
   supabase
     .from("athletes")
     .select("id", { count: "exact", head: true })
     .eq("is_active", true)
     .eq("coach_id", userId),
   ```
4. Ubah grid kartu `sm:grid-cols-3` menjadi `sm:grid-cols-2 lg:grid-cols-4`.
5. Ubah label kartu `Atlet Aktif` menjadi `Atlet Aktif Cabang`.
6. Tambahkan kartu baru setelah kartu tersebut:
   ```tsx
   <div className="rounded-xl border border-slate-200 bg-white p-5">
     <p className="text-xs font-semibold uppercase text-slate-500">Atlet Binaan Saya</p>
     <p className="mt-2 text-3xl font-bold text-slate-900">{myAthleteCount ?? 0}</p>
   </div>
   ```

> **Checkpoint Fase 4:** Jalankan `npm run typecheck`.

---

## Fase 5 — Panel Admin, Dashboard Owner & PDF Rapor

### Task 5.1: Ganti seluruh isi `src/app/admin/reports/page.tsx`

**Aksi:** Ganti seluruh isi file dengan kode berikut (menambah filter cabang, kolom Cabang & Pelatih Evaluasi, dan progres rapor per pelatih):

```tsx
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { unpublishReportAction } from "@/app/actions/reports";

function chipClass(active: boolean): string {
  return `inline-flex min-h-12 items-center rounded-lg border px-4 text-sm font-semibold ${
    active
      ? "border-blue-700 bg-blue-700 text-white"
      : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
  }`;
}

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; branch?: string }>;
}) {
  const { err, branch } = await searchParams;
  const supabase = await createClient();

  const { data: activeSemester } = await supabase
    .from("semesters")
    .select("*")
    .eq("is_active", true)
    .maybeSingle();

  if (!activeSemester) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm font-medium text-amber-900">
        Belum ada semester aktif.
      </div>
    );
  }

  const [{ data: reports }, { data: athletes }, { data: branches }, { data: coaches }] =
    await Promise.all([
      supabase
        .from("semester_reports")
        .select(
          "id, athlete_id, age_group_ku, commitment_percentage, status, published_at, evaluator_name"
        )
        .eq("semester_id", activeSemester.id)
        .order("updated_at", { ascending: false }),
      supabase.from("athletes").select("id, full_name, branch_id, coach_id, is_active"),
      supabase.from("branches").select("id, name").order("name"),
      supabase.from("profiles").select("id, full_name, is_active").eq("role", "coach"),
    ]);

  const branchList = branches ?? [];
  const selectedBranchId =
    branch && branchList.some((b) => b.id === branch) ? branch : null;
  const branchMap = new Map(branchList.map((b) => [b.id, b.name]));
  const coachMap = new Map(
    (coaches ?? []).map((c) => [
      c.id,
      c.is_active ? c.full_name : `${c.full_name} (Nonaktif)`,
    ])
  );

  const athleteList = (athletes ?? []).filter(
    (a) => !selectedBranchId || a.branch_id === selectedBranchId
  );
  const athleteMap = new Map(athleteList.map((a) => [a.id, a]));
  const reportList = (reports ?? []).filter((r) => athleteMap.has(r.athlete_id));
  const reportByAthlete = new Map(reportList.map((r) => [r.athlete_id, r]));

  // Progres rapor per pelatih penanggung jawab (hanya atlet aktif)
  const progressMap = new Map<
    string,
    {
      key: string;
      coachName: string;
      total: number;
      published: number;
      draft: number;
      notCreated: number;
    }
  >();
  for (const a of athleteList) {
    if (!a.is_active) continue;
    const key = a.coach_id ?? "none";
    const row = progressMap.get(key) ?? {
      key,
      coachName: a.coach_id
        ? coachMap.get(a.coach_id) ?? "Pelatih tidak dikenal"
        : "Belum ada pelatih",
      total: 0,
      published: 0,
      draft: 0,
      notCreated: 0,
    };
    row.total += 1;
    const rep = reportByAthlete.get(a.id);
    if (!rep) row.notCreated += 1;
    else if (rep.status === "published") row.published += 1;
    else row.draft += 1;
    progressMap.set(key, row);
  }
  const progressRows = [...progressMap.values()].sort((x, y) =>
    x.coachName.localeCompare(y.coachName)
  );

  return (
    <div className="space-y-6">
      {err && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
        >
          {err}
        </div>
      )}

      <nav aria-label="Filter cabang" className="flex flex-wrap gap-2">
        <Link href="/admin/reports" className={chipClass(!selectedBranchId)}>
          Semua Cabang
        </Link>
        {branchList.map((b) => (
          <Link
            key={b.id}
            href={`/admin/reports?branch=${b.id}`}
            className={chipClass(selectedBranchId === b.id)}
          >
            {b.name}
          </Link>
        ))}
      </nav>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-slate-900">
          Progres E-Rapor per Pelatih
        </h2>
        {progressRows.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada atlet aktif.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="py-3 pr-4">Pelatih</th>
                  <th className="py-3 pr-4">Atlet</th>
                  <th className="py-3 pr-4">Terbit</th>
                  <th className="py-3 pr-4">Draft</th>
                  <th className="py-3">Belum Dibuat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {progressRows.map((row) => (
                  <tr key={row.key}>
                    <td className="py-3 pr-4 font-semibold text-slate-900">{row.coachName}</td>
                    <td className="py-3 pr-4 font-mono text-slate-800">{row.total}</td>
                    <td className="py-3 pr-4 font-mono text-emerald-800">{row.published}</td>
                    <td className="py-3 pr-4 font-mono text-amber-900">{row.draft}</td>
                    <td className="py-3 font-mono text-slate-700">{row.notCreated}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-1 text-lg font-bold text-slate-900">
          Kontrol Publikasi &amp; Unpublish E-Rapor (FR-14)
        </h2>
        <p className="mb-4 text-xs text-slate-500">
          Semester Aktif: {activeSemester.name} • Hanya Admin yang dapat membuka kunci (Unpublish) rapor yang sudah terbit.
        </p>

        {reportList.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada rapor dibuat di semester ini.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="py-3 pr-4">Atlet</th>
                  <th className="py-3 pr-4">Cabang</th>
                  <th className="py-3 pr-4">Pelatih Evaluasi</th>
                  <th className="py-3 pr-4">KU</th>
                  <th className="py-3 pr-4">Komitmen</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportList.map((r) => {
                  const athlete = athleteMap.get(r.athlete_id);
                  return (
                    <tr key={r.id}>
                      <td className="py-3 pr-4 font-semibold text-slate-900">
                        {athlete
                          ? athlete.is_active
                            ? athlete.full_name
                            : `${athlete.full_name} (Nonaktif)`
                          : "-"}
                      </td>
                      <td className="py-3 pr-4 text-slate-700">
                        {(athlete && branchMap.get(athlete.branch_id)) ?? "-"}
                      </td>
                      <td className="py-3 pr-4 text-slate-700">{r.evaluator_name ?? "-"}</td>
                      <td className="py-3 pr-4 text-slate-700">{r.age_group_ku}</td>
                      <td className="py-3 pr-4 font-mono text-slate-800">
                        {Number(r.commitment_percentage).toFixed(1)}%
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            r.status === "published"
                              ? "bg-emerald-100 text-emerald-900"
                              : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {r.status === "published" ? "Published" : "Draft"}
                        </span>
                      </td>
                      <td className="py-3">
                        <div className="flex flex-wrap gap-2">
                          <Link
                            href={`/reports/${r.id}`}
                            className="inline-flex min-h-12 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                          >
                            Lihat PDF
                          </Link>
                          {r.status === "published" && (
                            <form action={unpublishReportAction}>
                              <input type="hidden" name="id" value={r.id} />
                              <button
                                type="submit"
                                className="min-h-12 rounded-lg border border-amber-400 bg-amber-50 px-3 text-xs font-bold text-amber-950 hover:bg-amber-100"
                              >
                                Unpublish (Buka Kunci)
                              </button>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
```

### Task 5.2: Edit `src/app/owner/page.tsx` (filter cabang)

1. Ubah tanda tangan fungsi menjadi:
   ```tsx
   export default async function OwnerHomePage({
     searchParams,
   }: {
     searchParams: Promise<{ branch?: string }>;
   }) {
     const { branch } = await searchParams;
   ```
   (`const { profile } = await requireAuth(["owner"]);` tetap di baris berikutnya.)
2. Di `Promise.all` utama:
   - Query `athletes`: ubah select menjadi `"id, full_name, nickname, birth_date, join_date, is_active, branch_id"`.
   - Query `training_sessions`: ubah select menjadi `"id, session_date, category, branch_id"`.
   - Tambahkan query ketujuh `supabase.from("branches").select("id, name").order("name"),` dan tambahkan `{ data: branches },` di akhir destrukturisasi.
3. Ganti blok mulai `const allAthletes = athletes ?? [];` sampai `const eventMap = ...;` dengan:
   ```ts
   const branchList = branches ?? [];
   const selectedBranchId =
     branch && branchList.some((b) => b.id === branch) ? branch : null;

   const allAthletes = (athletes ?? []).filter(
     (a) => !selectedBranchId || a.branch_id === selectedBranchId
   );
   const athleteMap = new Map(allAthletes.map((a) => [a.id, a]));
   const athleteList = allAthletes.filter((a) => a.is_active);
   const activeAthleteIds = new Set(athleteList.map((a) => a.id));
   const sessionList = (sessions ?? []).filter(
     (s) => !selectedBranchId || s.branch_id === selectedBranchId
   );
   const targetList = (targets ?? []).filter((t) => athleteMap.has(t.athlete_id));
   const reportList = (reports ?? []).filter((r) => athleteMap.has(r.athlete_id));
   const eventMap = new Map((events ?? []).map((e) => [e.id, e.display_name]));
   ```
   Loop rekap kehadiran tidak perlu diubah: atlet di luar filter sudah dilewati oleh `if (!athlete || !athlete.is_active) continue;`.
4. Tambahkan fungsi `chipClass` yang sama seperti Task 5.1 di atas komponen.
5. Tepat di bawah `<div className="flex flex-wrap items-center justify-between gap-2">...</div>` (baris "Semester Aktif" dan "Akses Read-Only"), tambahkan:
   ```tsx
   <nav aria-label="Filter cabang" className="flex flex-wrap gap-2">
     <Link href="/owner" className={chipClass(!selectedBranchId)}>
       Semua Cabang
     </Link>
     {branchList.map((b) => (
       <Link
         key={b.id}
         href={`/owner?branch=${b.id}`}
         className={chipClass(selectedBranchId === b.id)}
       >
         {b.name}
       </Link>
     ))}
   </nav>
   ```

### Task 5.3: Edit `src/app/reports/[id]/page.tsx` (PDF rapor)

1. Tambahkan `getEvaluatorSignatureName` ke impor dari `@/lib/domain`:
   ```ts
   import { getCommitmentStatus, getEvaluatorSignatureName } from "@/lib/domain";
   ```
2. Di `Promise.all`, tambahkan item keenam dan `{ data: branch },` di akhir destrukturisasi:
   ```ts
   report.branch_id
     ? supabase
         .from("branches")
         .select("name")
         .eq("id", report.branch_id)
         .maybeSingle()
     : Promise.resolve({ data: null }),
   ```
3. Di header, ganti paragraf `{semester.name} • Periode {semester.start_date} s/d {semester.end_date}` menjadi:
   ```tsx
   <p className="text-xs text-slate-600">
     {semester.name}
     {branch ? ` • ${branch.name}` : ""} • Periode {semester.start_date} s/d{" "}
     {semester.end_date}
   </p>
   ```
4. Di `<footer>`, ganti blok kolom kiri (tanda tangan pelatih) menjadi:
   ```tsx
   <div>
     <p className="text-slate-600">Pelatih Evaluasi</p>
     <div className="h-14" />
     <p className="font-bold text-slate-900 underline">
       {getEvaluatorSignatureName(report.evaluator_name, coachProfile?.full_name)}
     </p>
   </div>
   ```
   Kolom kanan (Ketua Klub) **tidak diubah**. Pastikan `semester.head_coach_name` tidak lagi dipakai di file ini.

### Task 5.4: Hapus input Kepala Pelatih dari halaman Semester

1. **`src/app/admin/semesters/CreateSemesterForm.tsx`**: hapus seluruh blok `<div>` yang berisi `<label htmlFor="s_coach" ...>Nama Kepala Pelatih (TTD PDF)</label>` dan `<input id="s_coach" name="head_coach_name" .../>`.
2. **`src/app/admin/semesters/page.tsx`**: ganti blok
   ```tsx
   {(s.head_coach_name || s.club_leader_name) && ( ... Kepala Pelatih: ... Ketua Klub: ... )}
   ```
   menjadi:
   ```tsx
   {s.club_leader_name && (
     <p className="mt-0.5 text-xs text-slate-500">Ketua Klub: {s.club_leader_name}</p>
   )}
   ```

### Task 5.5: Halaman baru Manajemen Cabang

1. **Edit `src/app/admin/layout.tsx`**: tambahkan `{ href: "/admin/branches", label: "Cabang" },` ke `ADMIN_NAV` tepat setelah item `Semester`.
2. **Buat `src/app/admin/branches/CreateBranchForm.tsx`**:
   ```tsx
   "use client";

   import { useActionState } from "react";
   import { createBranchAction, type AdminActionState } from "@/app/actions/admin";

   const initialState: AdminActionState = {};

   export function CreateBranchForm() {
     const [state, formAction, pending] = useActionState(createBranchAction, initialState);

     return (
       <form action={formAction} className="space-y-4">
         {state.error && (
           <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
             {state.error}
           </div>
         )}
         {state.success && (
           <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
             {state.success}
           </div>
         )}

         <div>
           <label htmlFor="b_name" className="mb-1 block text-sm font-semibold text-slate-800">
             Nama Cabang
           </label>
           <input
             id="b_name"
             name="name"
             required
             placeholder="Contoh: Cabang Kolam Tirta"
             className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
           />
         </div>

         <button
           type="submit"
           disabled={pending}
           className="min-h-12 rounded-lg bg-blue-700 px-6 text-base font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
         >
           {pending ? "Menyimpan..." : "Tambah Cabang"}
         </button>
       </form>
     );
   }
   ```
3. **Buat `src/app/admin/branches/page.tsx`**:
   ```tsx
   import { createClient } from "@/lib/supabase/server";
   import { renameBranchAction, toggleBranchActiveAction } from "@/app/actions/admin";
   import { CreateBranchForm } from "./CreateBranchForm";

   function countByBranch(rows: { branch_id: string | null }[] | null): Map<string, number> {
     const counts = new Map<string, number>();
     for (const row of rows ?? []) {
       if (!row.branch_id) continue;
       counts.set(row.branch_id, (counts.get(row.branch_id) ?? 0) + 1);
     }
     return counts;
   }

   export default async function AdminBranchesPage({
     searchParams,
   }: {
     searchParams: Promise<{ err?: string }>;
   }) {
     const { err } = await searchParams;
     const supabase = await createClient();

     const [{ data: branches }, { data: athletes }, { data: coaches }] = await Promise.all([
       supabase.from("branches").select("*").order("name"),
       supabase.from("athletes").select("branch_id").eq("is_active", true),
       supabase
         .from("profiles")
         .select("branch_id")
         .eq("role", "coach")
         .eq("is_active", true),
     ]);

     const athleteCount = countByBranch(athletes);
     const coachCount = countByBranch(coaches);

     return (
       <div className="space-y-6">
         {err && (
           <div
             role="alert"
             className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
           >
             {err}
           </div>
         )}

         <section className="rounded-xl border border-slate-200 bg-white p-6">
           <h2 className="mb-4 text-lg font-bold text-slate-900">Tambah Cabang (FR-17)</h2>
           <CreateBranchForm />
         </section>

         <section className="rounded-xl border border-slate-200 bg-white p-6">
           <h2 className="mb-1 text-lg font-bold text-slate-900">
             Daftar Cabang ({branches?.length ?? 0})
           </h2>
           <p className="mb-4 text-xs text-slate-500">
             Cabang nonaktif tidak bisa dipilih untuk atlet atau pelatih baru. Data lamanya tetap tersimpan.
           </p>

           <div className="space-y-3">
             {(branches ?? []).map((b) => (
               <div
                 key={b.id}
                 className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3"
               >
                 <form action={renameBranchAction} className="flex flex-wrap items-center gap-2">
                   <input type="hidden" name="id" value={b.id} />
                   <input
                     name="name"
                     defaultValue={b.name}
                     required
                     aria-label={`Nama cabang ${b.name}`}
                     className="min-h-12 rounded-lg border border-slate-300 px-3.5 text-base"
                   />
                   <button
                     type="submit"
                     className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                   >
                     Simpan Nama
                   </button>
                 </form>

                 <div className="flex flex-wrap items-center gap-3">
                   <p className="text-xs text-slate-600">
                     {athleteCount.get(b.id) ?? 0} atlet aktif • {coachCount.get(b.id) ?? 0} pelatih aktif
                   </p>
                   <span
                     className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                       b.is_active ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"
                     }`}
                   >
                     {b.is_active ? "Aktif" : "Nonaktif"}
                   </span>
                   <form action={toggleBranchActiveAction}>
                     <input type="hidden" name="id" value={b.id} />
                     <input type="hidden" name="next_active" value={String(!b.is_active)} />
                     <button
                       type="submit"
                       className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                     >
                       {b.is_active ? "Nonaktifkan" : "Aktifkan"}
                     </button>
                   </form>
                 </div>
               </div>
             ))}
           </div>
         </section>
       </div>
     );
   }
   ```

### Task 5.6: Cabang pada akun Pelatih (`src/app/admin/users/*`)

1. **Edit `src/app/admin/users/CreateUserForm.tsx`**:
   - Ubah impor React menjadi `import { useActionState, useState } from "react";`.
   - Ubah tanda tangan komponen:
     ```tsx
     export function CreateUserForm({
       branches,
     }: {
       branches: { id: string; name: string }[];
     }) {
     ```
   - Tambahkan state setelah `useActionState`: `const [role, setRole] = useState("parent");`
   - Pada `<select id="u_role" ...>`: ganti `defaultValue="parent"` menjadi `value={role}` dan tambahkan `onChange={(e) => setRole(e.target.value)}`.
   - Tambahkan field berikut tepat setelah `<div>` yang berisi `u_role`:
     ```tsx
     {role === "coach" && (
       <div>
         <label htmlFor="u_branch" className="mb-1 block text-sm font-semibold text-slate-800">
           Cabang Pelatih
         </label>
         <select
           id="u_branch"
           name="branch_id"
           required
           defaultValue=""
           className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base"
         >
           <option value="" disabled>
             Pilih cabang
           </option>
           {branches.map((b) => (
             <option key={b.id} value={b.id}>
               {b.name}
             </option>
           ))}
         </select>
       </div>
     )}
     ```
2. **Edit `src/app/admin/users/page.tsx`**:
   - Tambahkan `updateCoachBranchAction` ke impor dari `@/app/actions/admin`.
   - Tambahkan query ketiga di `Promise.all`: `supabase.from("branches").select("id, name, is_active").order("name"),` dan tambahkan `{ data: branches }` di destrukturisasi.
   - Tambahkan setelah `emailMap`:
     ```ts
     const branchList = branches ?? [];
     const branchMap = new Map(branchList.map((b) => [b.id, b.name]));
     ```
   - Ganti `<CreateUserForm />` menjadi `<CreateUserForm branches={branchList.filter((b) => b.is_active)} />`.
   - Di kolom Role, tepat setelah `<span>{ROLE_LABEL[p.role]}</span>`, tambahkan:
     ```tsx
     {p.role === "coach" && (
       <p className="mt-1 text-xs text-slate-600">
         Cabang: {p.branch_id ? branchMap.get(p.branch_id) ?? "-" : "-"}
       </p>
     )}
     ```
   - Di kolom Aksi, di dalam `<div className="flex flex-wrap items-start gap-2">` sebelum `<ResetPasswordInline ... />`, tambahkan:
     ```tsx
     {p.role === "coach" && (
       <form action={updateCoachBranchAction} className="flex items-center gap-2">
         <input type="hidden" name="id" value={p.id} />
         <select
           name="branch_id"
           defaultValue={p.branch_id ?? ""}
           required
           aria-label={`Cabang ${p.full_name}`}
           className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-sm"
         >
           {branchList.map((b) => (
             <option key={b.id} value={b.id} disabled={!b.is_active && b.id !== p.branch_id}>
               {b.is_active ? b.name : `${b.name} (Nonaktif)`}
             </option>
           ))}
         </select>
         <button
           type="submit"
           className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
         >
           Pindah Cabang
         </button>
       </form>
     )}
     ```

### Task 5.7: Form penugasan atlet (`src/app/admin/athletes/AthleteAssignmentForm.tsx`)

**Aksi:** Buat file baru:

```tsx
"use client";

import { useState } from "react";
import { updateAthleteAssignmentAction } from "@/app/actions/admin";
import { filterCoachesByBranch } from "@/lib/domain";

export interface BranchOption {
  id: string;
  name: string;
  is_active: boolean;
}

export interface CoachOption {
  id: string;
  full_name: string;
  branch_id: string | null;
  is_active: boolean;
}

export function AthleteAssignmentForm({
  athleteId,
  athleteName,
  initialBranchId,
  initialCoachId,
  branches,
  coaches,
}: {
  athleteId: string;
  athleteName: string;
  initialBranchId: string;
  initialCoachId: string | null;
  branches: BranchOption[];
  coaches: CoachOption[];
}) {
  const [branchId, setBranchId] = useState(initialBranchId);
  const [coachId, setCoachId] = useState(initialCoachId ?? "");

  const branchCoaches = filterCoachesByBranch(coaches, branchId).filter(
    (c) => c.is_active || c.id === initialCoachId
  );

  return (
    <form action={updateAthleteAssignmentAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={athleteId} />
      <select
        name="branch_id"
        value={branchId}
        onChange={(e) => {
          setBranchId(e.target.value);
          setCoachId("");
        }}
        aria-label={`Cabang ${athleteName}`}
        className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-sm"
      >
        {branches.map((b) => (
          <option key={b.id} value={b.id} disabled={!b.is_active && b.id !== initialBranchId}>
            {b.is_active ? b.name : `${b.name} (Nonaktif)`}
          </option>
        ))}
      </select>
      <select
        name="coach_id"
        value={coachId}
        onChange={(e) => setCoachId(e.target.value)}
        aria-label={`Pelatih ${athleteName}`}
        className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-sm"
      >
        <option value="">Belum ada pelatih</option>
        {branchCoaches.map((c) => (
          <option key={c.id} value={c.id}>
            {c.is_active ? c.full_name : `${c.full_name} (Nonaktif)`}
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
      >
        Simpan
      </button>
    </form>
  );
}
```

### Task 5.8: Cabang & pelatih di halaman Atlet (`src/app/admin/athletes/*`)

1. **Edit `src/app/admin/athletes/CreateAthleteForm.tsx`**:
   - Ubah impor React menjadi `import { useActionState, useState } from "react";` dan tambahkan:
     ```ts
     import { filterCoachesByBranch, getTodayJakarta } from "@/lib/domain";
     import type { BranchOption, CoachOption } from "./AthleteAssignmentForm";
     ```
     (hapus impor `getTodayJakarta` yang lama agar tidak dobel).
   - Ubah tanda tangan komponen:
     ```tsx
     export function CreateAthleteForm({
       branches,
       coaches,
     }: {
       branches: BranchOption[];
       coaches: CoachOption[];
     }) {
     ```
   - Tambahkan state setelah `const today = getTodayJakarta();`:
     ```ts
     const [branchId, setBranchId] = useState("");
     const branchCoaches = filterCoachesByBranch(coaches, branchId).filter((c) => c.is_active);
     ```
   - Tambahkan dua field berikut tepat sebelum `<div className="sm:col-span-2">` (field NISN):
     ```tsx
     <div>
       <label htmlFor="a_branch" className="mb-1 block text-sm font-semibold text-slate-800">
         Cabang
       </label>
       <select
         id="a_branch"
         name="branch_id"
         required
         value={branchId}
         onChange={(e) => setBranchId(e.target.value)}
         className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base"
       >
         <option value="" disabled>
           Pilih cabang
         </option>
         {branches
           .filter((b) => b.is_active)
           .map((b) => (
             <option key={b.id} value={b.id}>
               {b.name}
             </option>
           ))}
       </select>
     </div>

     <div>
       <label htmlFor="a_coach" className="mb-1 block text-sm font-semibold text-slate-800">
         Pelatih Penanggung Jawab
       </label>
       <select
         id="a_coach"
         name="coach_id"
         defaultValue=""
         key={branchId}
         disabled={!branchId}
         className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base disabled:bg-slate-100"
       >
         <option value="">Tetapkan nanti</option>
         {branchCoaches.map((c) => (
           <option key={c.id} value={c.id}>
             {c.full_name}
           </option>
         ))}
       </select>
     </div>
     ```
     (`key={branchId}` mengosongkan pilihan pelatih setiap kali cabang diganti.)
2. **Edit `src/app/admin/athletes/page.tsx`**:
   - Tambahkan impor `import { AthleteAssignmentForm } from "./AthleteAssignmentForm";`.
   - Ubah `Promise.all` menjadi 4 query dan destrukturisasi `[{ data: athletes }, { data: activeSemester }, { data: branches }, { data: coaches }]`. Dua query baru:
     ```ts
     supabase.from("branches").select("id, name, is_active").order("name"),
     supabase
       .from("profiles")
       .select("id, full_name, branch_id, is_active")
       .eq("role", "coach")
       .order("full_name"),
     ```
   - Tambahkan setelah `const refYear = ...;`:
     ```ts
     const branchList = branches ?? [];
     const coachList = coaches ?? [];
     const branchMap = new Map(branchList.map((b) => [b.id, b.name]));
     const activeCoachIds = new Set(coachList.filter((c) => c.is_active).map((c) => c.id));
     const unassigned = (athletes ?? []).filter(
       (a) => a.is_active && (!a.coach_id || !activeCoachIds.has(a.coach_id))
     );
     ```
   - Ganti `<CreateAthleteForm />` menjadi `<CreateAthleteForm branches={branchList} coaches={coachList} />`.
   - Tepat setelah banner `err`, tambahkan:
     ```tsx
     {unassigned.length > 0 && (
       <div
         role="status"
         className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
       >
         <p className="font-semibold">
           {unassigned.length} atlet aktif belum punya pelatih penanggung jawab yang aktif.
         </p>
         <p className="mt-1">
           Rapor atlet ini belum bisa diisi atau diterbitkan: {unassigned.map((a) => a.full_name).join(", ")}.
         </p>
       </div>
     )}
     ```
   - Di bawah judul `Daftar Atlet`, tambahkan keterangan:
     ```tsx
     <p className="mb-4 text-xs text-slate-500">
       Pindahkan atlet ke cabang lain hanya saat pergantian semester agar rekap kehadiran tidak tercampur.
     </p>
     ```
   - Di tabel, tambahkan kolom header `<th className="py-3 pr-4">Cabang &amp; Pelatih</th>` setelah kolom `Atlet`, dan sel berikut di setiap baris setelah sel atlet:
     ```tsx
     <td className="py-3 pr-4">
       <p className="mb-1 text-xs text-slate-600">{branchMap.get(a.branch_id) ?? "-"}</p>
       <AthleteAssignmentForm
         athleteId={a.id}
         athleteName={a.full_name}
         initialBranchId={a.branch_id}
         initialCoachId={a.coach_id}
         branches={branchList}
         coaches={coachList}
       />
     </td>
     ```

> **Checkpoint Fase 5:** Jalankan `npm run typecheck`. Wajib tanpa error sebelum lanjut.

---

## Fase 6 — Deploy SQL Gabungan, Tes & Verifikasi

### Task 6.1: Perbarui `supabase/deploy/fresh_install_full.sql`

1. Ubah komentar header baris 2 menjadi:
   `-- FRESH INSTALL: SF Winner E-Rapor (GABUNGAN 0001 + 0002 + 0003 + 0004 / REVISI v1.2)`
2. Ubah kalimat di header yang menyebut `supabase/migrations/0003_revisi_v1_1.sql` menjadi:
   `-- Cukup jalankan migrasi yang belum pernah dijalankan (0003, lalu 0004).`
3. Salin isi `supabase/migrations/0004_cabang_pelatih.sql` **tanpa** baris `BEGIN;` dan `COMMIT;` miliknya, lalu tempel tepat **sebelum** baris `COMMIT;` terakhir di `fresh_install_full.sql`. File gabungan tetap hanya punya satu `BEGIN;` di atas dan satu `COMMIT;` di bawah.

### Task 6.2: Tambah tes di `scripts/check-domain.mjs`

1. Tambahkan `filterCoachesByBranch` dan `getEvaluatorSignatureName` ke impor dari `../src/lib/domain.ts`.
2. Tambahkan asersi berikut sebelum baris `console.log(...)`:
   ```js
   // Pelatih difilter per cabang (form penugasan atlet)
   const coaches = [
     { id: "c1", branch_id: "b1" },
     { id: "c2", branch_id: "b1" },
     { id: "c3", branch_id: "b2" },
   ];
   assert.deepEqual(
     filterCoachesByBranch(coaches, "b1").map((c) => c.id),
     ["c1", "c2"]
   );
   assert.deepEqual(filterCoachesByBranch(coaches, ""), []);

   // Nama tanda tangan Pelatih Evaluasi di PDF
   assert.equal(getEvaluatorSignatureName("Coach Budi", "Coach Lain"), "Coach Budi");
   assert.equal(getEvaluatorSignatureName("  ", "Coach Lain"), "Coach Lain");
   assert.equal(getEvaluatorSignatureName(null, null), "Pelatih Evaluasi SF Winner");
   ```

### Task 6.3: Jalankan gerbang verifikasi wajib

Jalankan dan pastikan semuanya keluar dengan kode `0`:

```bash
npm run typecheck
npm test
npm run build
```

Pastikan juga:
- File `supabase/migrations/0004_cabang_pelatih.sql` ada dan isinya sama persis dengan Task 1.1.
- Pencarian `head_coach_name` di folder `src/` hanya menemukan `src/types/database.ts`.
- Pencarian `coach_id: userId` di `src/app/actions/reports.ts` tidak menemukan apa pun.
- Pencarian `onConflict: "semester_id,session_date` di `src/` tidak menemukan apa pun.

---

## Skenario Uji Manual (Setelah Migrasi Dijalankan)

Jalankan di proyek Supabase **uji**, bukan produksi. Siapkan: Cabang 1 dengan pelatih A1, A2, A3; Cabang 2 dengan pelatih B1; beberapa atlet di tiap cabang dengan pelatih penanggung jawab.

| No | Langkah | Hasil yang benar |
| :---: | :--- | :--- |
| 1 | A1 dan B1 sama-sama menyimpan absensi tanggal sama, Pagi, Latihan Air | Tersimpan 2 sesi terpisah, masing-masing hanya berisi atlet cabangnya |
| 2 | Lihat rekap kehadiran atlet Cabang 1 | Jumlah sesi hanya menghitung sesi Cabang 1 |
| 3 | A2 membuka absensi | Bisa mengisi absensi semua atlet Cabang 1, termasuk binaan A1 |
| 4 | B1 membuka halaman absensi, target, time trial, rapor | Tidak ada atlet Cabang 1 yang muncul |
| 5 | A2 membuka `/coach/reports/<id atlet binaan A1>` | Muncul pesan "Atlet ini bukan binaan Anda..." |
| 6 | A1 menerbitkan rapor atlet binaannya | PDF menampilkan "Pelatih Evaluasi: A1" dan nama Ketua Klub; tidak ada Kepala Pelatih |
| 7 | Admin mengosongkan pelatih satu atlet, lalu rapornya diterbitkan | Ditolak dengan pesan "Atlet belum memiliki pelatih penanggung jawab..." |
| 8 | Admin memindahkan pelatih atlet yang rapornya sudah terbit | PDF lama tetap menampilkan nama pelatih lama |
| 9 | Admin memindahkan A3 ke Cabang 2 | Semua atlet binaan A3 di Cabang 1 menjadi "Belum ada pelatih" |
| 10 | Admin memilih pelatih Cabang 2 untuk atlet Cabang 1 (lewat SQL atau manipulasi form) | Ditolak: "Pelatih penanggung jawab harus berasal dari cabang yang sama dengan atlet." |
| 11 | Buka PDF rapor yang terbit **sebelum** migrasi | Nama tanda tangan sama seperti sebelum migrasi (label berubah menjadi "Pelatih Evaluasi") |
| 12 | Owner dan Admin memilih filter cabang | Angka KPI dan daftar rapor hanya untuk cabang terpilih |

Kueri SQL pemeriksaan cepat:

```sql
-- Harus kosong: tidak ada sesi ganda dalam satu cabang
SELECT branch_id, semester_id, session_date, session_time, category, COUNT(*)
FROM public.training_sessions
GROUP BY 1, 2, 3, 4, 5
HAVING COUNT(*) > 1;

-- Atlet aktif yang masih perlu dibagi ke pelatih
SELECT a.full_name, b.name AS cabang
FROM public.athletes a
JOIN public.branches b ON b.id = a.branch_id
WHERE a.is_active AND a.coach_id IS NULL
ORDER BY b.name, a.full_name;
```

---

## Catatan Pasca-Eksekusi untuk Pengguna (Deploy ke Supabase)

1. **Waktu penerapan:** terapkan sebelum semester baru dimulai. Jika kedua cabang sudah mengabsen di aplikasi pada semester berjalan, sesi mereka sudah tergabung dan **tidak bisa dipisahkan otomatis**.
2. **Backup database** sebelum menjalankan migrasi (Supabase Dashboard → Database → Backups).
3. Buka **Supabase Dashboard → SQL Editor**, salin isi `supabase/migrations/0004_cabang_pelatih.sql`, lalu klik **Run** satu kali.
4. Di Panel Admin → **Cabang**: ganti nama "Cabang 1" sesuai nama sebenarnya, lalu tambahkan cabang kedua.
5. Di Panel Admin → **Akun**: pindahkan pelatih cabang kedua ke cabangnya.
6. Di Panel Admin → **Atlet**: tetapkan cabang dan pelatih penanggung jawab setiap atlet. Pastikan peringatan "atlet aktif belum punya pelatih" sudah hilang **sebelum periode rapor dibuka**.
7. Rapor yang terbit sebelum migrasi tetap mencetak nama yang sama, tetapi labelnya berubah dari "Kepala Pelatih / Pelatih Evaluasi" menjadi "Pelatih Evaluasi".
