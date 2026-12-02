# Dokumen Revisi Teknis v1.1 — SF Winner E-Rapor Atlet

**Target Eksekutor:** Coding Agent / Model AI Hemat Token (*Small / Fast Coding Model*)  
**Basis Kode:** `sf-winner-e-raport` (Next.js 15 App Router, TypeScript, Tailwind CSS v4, Supabase SSR)  
**Sumber Revisi:** Hasil Audit Kualitas & Keamanan v1.0 (14 Temuan: #1–#8 *Must Fix*, #9–#13 *Should Fix*, #14 *Nice to Have*)

---

## Aturan Eksekusi untuk Model AI (WAJIB DIIKUTI)

1. **Kerjakan berurutan dari Fase 1 sampai Fase 6.** Jangan melompati fase karena tipe dan fungsi di Fase 1–2 dipakai oleh Fase 3–5.
2. **Jangan menambah paket npm baru.** Seluruh solusi hanya menggunakan fitur bawaan platform, TypeScript, Next.js, dan PostgreSQL yang sudah terpasang.
3. **Gunakan nama fungsi, parameter, dan tipe persis seperti dokumen ini.** Jangan mengubah nama ekspor agar impor lintas file tidak rusak.
4. **Baca file target terlebih dahulu sebelum mengedit** agar baris kode di sekitarnya tidak terhapus secara tidak sengaja.
5. **Jalankan perintah verifikasi di akhir setiap fase** (`npm run typecheck` dan `npm test`). Jangan lanjut ke fase berikutnya bila masih ada error kompilasi.
6. **Jangan mengubah `.env.local` atau migrasi lama (`0001`, `0002`).** Seluruh perubahan SQL diletakkan di file migrasi baru `supabase/migrations/0003_revisi_v1_1.sql`.

---

## Peta Temuan Audit ke Task Revisi

| No Audit | Kategori | Ringkasan Masalah | Task Penyelesaian |
| :---: | :--- | :--- | :--- |
| **#1** | Must Fix | Ketikan pertama split terakhir mengunci Waktu Akhir di `00:00.01` & merusak PB | Fase 2.3, Fase 3.3, Fase 4.3 |
| **#2** | Must Fix | Ganti tab Pagi/Sore/Air/Darat mereset sesi tersimpan menjadi semua "Hadir" | Fase 3.3, Fase 4.1 |
| **#3** | Must Fix | Batas 1.000 baris Supabase memotong rekap kehadiran di Dashboard Owner & Pelatih | Fase 1.1, Fase 4.1, Fase 5.1 |
| **#4** | Must Fix | Service Worker menyimpan HTML privat lintas akun di perangkat bersama | Fase 2.4 |
| **#5** | Must Fix | Reload halaman *Time Trial* menghapus seluruh draf *Cumulative Split* lokal | Fase 4.3 |
| **#6** | Must Fix | `toISOString()` memakai jam UTC sehingga latihan pagi (< 07:00 WIB) mundur 1 hari | Fase 2.2, Fase 4.1, Fase 4.3, Fase 5.3 |
| **#7** | Must Fix | Edit target di tengah semester menimpa *Limit Awal* (`t_awal`) dengan *Time Trial* baru | Fase 1.1, Fase 3.3, Fase 4.2 |
| **#8** | Must Fix | Pergantian semester aktif berjalan 2 query tanpa transaksi (bisa 0 semester aktif) | Fase 1.1, Fase 3.2 |
| **#9** | Should Fix | Input antropometri `>= 1000` memicu error SQL mentah atau berubah jadi `null` diam-diam | Fase 3.4, Fase 4.4 |
| **#10** | Should Fix | Atlet/akun nonaktif menampilkan UUID mentah & mengacaukan angka "Belum Dibuat" | Fase 4.2, Fase 4.3, Fase 5.1, Fase 5.3 |
| **#11** | Should Fix | Pesan WA tanpa URL portal & normalisasi nomor HP di profil tidak konsisten | Fase 2.1, Fase 2.2, Fase 3.1, Fase 3.2, Fase 4.4 |
| **#12** | Should Fix | Aksi tombol hapus/toggle menelan error DB & skrip tes belum masuk `package.json` | Fase 3.2–3.4, Fase 5.2–5.3, Fase 6.1 |
| **#13** | Should Fix | File/SQL mati (`client.ts`, `format_swim_time`), logo asli belum dipakai, duplikasi kode | Fase 1.1, Fase 2.1, Fase 2.2, Fase 5.4 |
| **#14** | Nice to Have | Tanggal sesi tidak divalidasi terhadap rentang semester & selisih sesi belum tercatat | Fase 1.1, Fase 3.3, Fase 5.4 |

---

## Fase 1 — Database Migration & Sinkronisasi Tipe TypeScript

### Task 1.1: Buat `supabase/migrations/0003_revisi_v1_1.sql`
**Aksi:** Buat file baru `supabase/migrations/0003_revisi_v1_1.sql`.  
**Tujuan:** Menghapus fungsi SQL mati (#13), membuat pergantian semester aktif atomik dalam 1 transaksi (#8), mengecualikan semester berjalan saat menarik *baseline* PB bila diminta (#7), dan menyediakan RPC rekap kehadiran satu semester agar tidak pernah terkena batas 1.000 baris PostgREST (#3, #13, #14).

Isi persis dengan SQL berikut:

```sql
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
```

### Task 1.2: Perbarui `src/types/database.ts`
**Aksi:** Edit bagian `Functions` pada `src/types/database.ts` (sekitar baris 509–551).
1. **Hapus** definisi `format_swim_time`.
2. **Perbarui** `get_all_time_pb_ms.Args` dengan menambahkan `p_exclude_semester_id?: string | null;`.
3. **Tambahkan** `set_active_semester` dan `get_semester_attendance_summaries` ke dalam `Functions`:

```ts
      get_all_time_pb_ms: {
        Args: {
          p_athlete_id: string;
          p_swim_event_id: string;
          p_pool_course: PoolCourseType;
          p_exclude_semester_id?: string | null;
        };
        Returns: number | null;
      };
      get_semester_attendance_summaries: {
        Args: { p_semester_id: string };
        Returns: {
          athlete_id: string;
          pool_total_sessions: number;
          pool_present_count: number;
          dryland_total_sessions: number;
          dryland_present_count: number;
          sick_count: number;
          permit_count: number;
          absent_count: number;
          unrecorded_count: number;
          commitment_percentage: number;
        }[];
      };
      set_active_semester: {
        Args: { p_semester_id: string };
        Returns: undefined;
      };
```

---

## Fase 2 — Pembersihan Aset, Pustaka Domain & Service Worker

### Task 2.1: Hapus Kode Mati, Rapikan Nama Logo & `.env.example`
1. **Hapus file** `src/lib/supabase/client.ts` (tidak dipakai di mana pun — Audit #13).
2. **Ganti nama file** `public/logo swim.png` menjadi `public/logo-swim.png` (tanpa spasi agar aman untuk URL cetak PDF dan cache — Audit #13).
   - Di PowerShell: `Move-Item "public/logo swim.png" "public/logo-swim.png"`
3. **Edit `.env.example`**: tambahkan baris berikut di bawah `# Supabase` (Audit #11):
   ```env
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   ```

### Task 2.2: Satukan Konstanta Role, Tanggal WIB & URL Portal (`src/lib/domain.ts`, `src/lib/auth.ts`, `src/middleware.ts`, `src/lib/report-rubric.ts`)
1. **Edit `src/lib/domain.ts`**:
   - Impor `import type { UserRole } from "@/types/database";` di baris paling atas.
   - Tambahkan `ROLE_HOME`, `ROLE_LABEL`, `getTodayJakarta`, `getPortalUrl`, dan validator antropometri `parseAnthropometryInput`:
     ```ts
     export const ROLE_HOME: Record<UserRole, string> = {
       owner: "/owner",
       admin: "/admin",
       coach: "/coach",
       parent: "/parent",
     };

     export const ROLE_LABEL: Record<UserRole, string> = {
       owner: "Owner",
       admin: "Admin",
       coach: "Pelatih",
       parent: "Orang Tua",
     };

     /** Tanggal hari ini YYYY-MM-DD dalam zona waktu Asia/Jakarta (WIB) agar latihan pagi < 07:00 tidak mundur ke kemarin. */
     export function getTodayJakarta(now: Date = new Date()): string {
       return new Intl.DateTimeFormat("en-CA", {
         timeZone: "Asia/Jakarta",
         year: "numeric",
         month: "2-digit",
         day: "2-digit",
       }).format(now);
     }

     /** Ambil URL dasar portal dari env publik (tanpa garis miring penutup). */
     export function getPortalUrl(): string | undefined {
       const url = process.env.NEXT_PUBLIC_APP_URL?.trim();
       return url ? url.replace(/\/+$/, "") : undefined;
     }

     /** Validasi input tinggi/berat/rentang lengan (opsional, mendukung koma/titik, rentang > 0 s/d 300). */
     export function parseAnthropometryInput(
       raw: string | number | null | undefined,
       fieldLabel: string
     ): { ok: true; value: number | null } | { ok: false; error: string } {
       if (raw === null || raw === undefined) return { ok: true, value: null };
       const trimmed = String(raw).trim().replace(",", ".");
       if (!trimmed) return { ok: true, value: null };
       const num = Number(trimmed);
       if (!Number.isFinite(num) || num <= 0 || num > 300) {
         return {
           ok: false,
           error: `${fieldLabel} harus berupa angka antara 0.1 hingga 300.`,
         };
       }
       return { ok: true, value: Math.round(num * 100) / 100 };
     }
     ```
2. **Edit `src/lib/auth.ts`**:
   - Hapus deklarasi duplikat `ROLE_HOME` dan `ROLE_LABEL`, ganti dengan `export { ROLE_HOME, ROLE_LABEL } from "@/lib/domain";` serta impor `ROLE_HOME` untuk dipakai di `requireAuth` (sehingga seluruh file lain yang mengimpor dari `@/lib/auth` tetap berjalan tanpa perlu diubah).
3. **Edit `src/middleware.ts`**:
   - Hapus deklarasi lokal `const ROLE_HOME = ...` (baris 5–10) dan impor `import { ROLE_HOME } from "@/lib/domain";`.
4. **Edit `src/lib/report-rubric.ts`**:
   - Pada `buildReportPublishedWaMessage`, tambahkan parameter opsional `portalUrl?: string`:
     ```ts
     export function buildReportPublishedWaMessage(params: {
       parentName: string;
       athleteName: string;
       semesterName: string;
       portalUrl?: string;
     }): string {
       const portalLine = params.portalUrl ? `\nPortal: ${params.portalUrl}` : "";
       return [
         `Halo Bapak/Ibu ${params.parentName},`,
         `E-Rapor Evaluasi ${params.semesterName} untuk ananda ${params.athleteName} telah terbit di Portal SF Winner Swimming Club.`,
         `Silakan login ke portal untuk melihat progres waktu dan mengunduh PDF E-Rapor resmi.${portalLine}`,
       ].join("\n");
     }
     ```

### Task 2.3: Tambahkan Validator Konsistensi Split & Waktu Akhir di `src/lib/swim-time.ts`
**Aksi:** Tambahkan fungsi murni `getSplitCountForDistance` dan `validateTrialSplitsAndFinalTime` di `src/lib/swim-time.ts` (Audit #1):

```ts
/** Jumlah input split 50m untuk tepi kolam (hanya untuk nomor 100m s/d 400m). */
export function getSplitCountForDistance(distanceM: number | null | undefined): number {
  if (!distanceM || distanceM < 100 || distanceM > 400) return 0;
  return distanceM / 50;
}

/** Validasi daftar Cumulative Split terhadap jarak lomba dan Waktu Akhir. */
export function validateTrialSplitsAndFinalTime(params: {
  distanceM: number;
  resultTimeMs: number;
  cumulativeSplitMs: number[];
}): { ok: true; splits: SplitItem[] } | { ok: false; error: string } {
  const { distanceM, resultTimeMs, cumulativeSplitMs } = params;
  if (cumulativeSplitMs.length === 0) {
    return { ok: true, splits: [] };
  }

  const expectedCount = distanceM / 50;
  if (distanceM < 100 || cumulativeSplitMs.length !== expectedCount) {
    return {
      ok: false,
      error: `Nomor ${distanceM}m membutuhkan tepat ${expectedCount} catatan split 50m.`,
    };
  }

  const splitRes = buildSplitsFromCumulative(cumulativeSplitMs);
  if (!splitRes.ok) return splitRes;

  const lastSplitMs = cumulativeSplitMs[cumulativeSplitMs.length - 1];
  if (lastSplitMs !== resultTimeMs) {
    return {
      ok: false,
      error: `Split kumulatif terakhir (${formatMsToSwimTime(lastSplitMs)}) harus sama dengan Catatan Waktu Akhir (${formatMsToSwimTime(resultTimeMs)}).`,
    };
  }

  return splitRes;
}
```

### Task 2.4: Amankan `public/sw.js` agar Tidak Menyimpan HTML Privat Lintas Akun (Audit #4)
**Aksi:** Ganti seluruh isi `public/sw.js` dengan kode di bawah ini.  
**Penjelasan:** Menaikkan `CACHE_NAME` ke `sf-winner-v2` otomatis menghapus cache `sf-winner-v1` lama yang telanjur menyimpan HTML privat. *Service Worker* kini hanya menyimpan aset statis publik (`/_next/static/`, ikon, logo, manifest) dan tidak menyimpan halaman HTML berautentikasi maupun respons *redirect*.

```js
const CACHE_NAME = "sf-winner-v2";
const PRECACHE_URLS = ["/icon.svg", "/logo-swim.png", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Hanya cache aset statis publik; JANGAN cache HTML berautentikasi agar aman di perangkat bersama
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname === "/icon.svg" ||
    url.pathname === "/logo-swim.png";

  if (!isStaticAsset) return;

  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((res) => {
          if (res.ok && !res.redirected) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return res;
        })
    )
  );
});
```

---

## Fase 3 — Perbaikan Server Actions (`src/app/actions/*`)

### Task 3.1: Normalisasi Nomor WA di `src/app/actions/auth.ts` (Audit #11)
**Aksi:** Edit `updateProfileAction` di `src/app/actions/auth.ts`:
1. Impor `import { normalizeWaPhone } from "@/lib/domain";`.
2. Ganti pengolahan `phone`:
   ```ts
   const rawPhone = String(formData.get("phone") ?? "").trim();
   const normalizedPhone = rawPhone ? normalizeWaPhone(rawPhone) : null;
   if (rawPhone && !normalizedPhone) {
     return { error: "Nomor WhatsApp tidak valid." };
   }
   ```
3. Gunakan `phone: normalizedPhone` pada objek `updates`.

### Task 3.2: Transaksi Semester, Link Portal WA & Penanganan Error di `src/app/actions/admin.ts` (Audit #8, #11, #12)
**Aksi:** Edit `src/app/actions/admin.ts`:
1. Impor `redirect` dari `"next/navigation"`, dan impor `getPortalUrl` dari `"@/lib/domain"`.
2. Di `createUserAction` dan `resetUserPasswordAction`: tambahkan `portalUrl: getPortalUrl()` ke pemanggilan `buildCredentialWaMessage({...})`.
3. Ganti `setActiveSemesterAction` agar memanggil RPC transaksional `set_active_semester`:
   ```ts
   export async function setActiveSemesterAction(formData: FormData) {
     await requireAuth(["admin"]);
     const semesterId = String(formData.get("id") ?? "");
     if (!semesterId) return;

     const supabase = await createClient();
     const { error } = await supabase.rpc("set_active_semester", {
       p_semester_id: semesterId,
     });

     if (error) {
       redirect(`/admin/semesters?err=${encodeURIComponent(error.message)}`);
     }

     revalidatePath("/admin");
     revalidatePath("/admin/semesters");
   }
   ```
4. Tambahkan pengecekan `if (error) redirect(...)` (Catatan penting: **jangan** me-return objek `{ error }` pada fungsi `<form action={...}>` karena tipe kembaliannya wajib `Promise<void>`):
   - `toggleUserActiveAction`: tangkap `const { error } = await supabase...` → `if (error) redirect(\`/admin/users?err=\${encodeURIComponent(error.message)}\`);`
   - `toggleReportOpenAction`: tangkap `const { error } = await supabase...` → `if (error) redirect(\`/admin/semesters?err=\${encodeURIComponent(error.message)}\`);`
   - `toggleAthleteActiveAction`: tangkap `const { error } = await supabase...` → `if (error) redirect(\`/admin/athletes?err=\${encodeURIComponent(error.message)}\`);`
   - `deleteParentAthleteAction`: tangkap `const { error } = await supabase...` → `if (error) redirect(\`/admin/relations?err=\${encodeURIComponent(error.message)}\`);`

### Task 3.3: Perbaikan Aksi Pelatih di `src/app/actions/coach.ts` (Audit #1, #2, #7, #12, #14)
**Aksi:** Edit `src/app/actions/coach.ts`:
1. Impor `redirect` dari `"next/navigation"`, dan ganti impor `@/lib/swim-time` menjadi `import { validateTrialSplitsAndFinalTime } from "@/lib/swim-time";`.
2. **Validasi tanggal sesi terhadap rentang semester** di `saveAttendanceSessionAction` (sebelum `.from("training_sessions").upsert(...)`):
   ```ts
   const { data: semester } = await supabase
     .from("semesters")
     .select("start_date, end_date")
     .eq("id", payload.semesterId)
     .maybeSingle();

   if (!semester) {
     return { ok: false, error: "Semester tidak ditemukan." };
   }
   if (payload.sessionDate < semester.start_date || payload.sessionDate > semester.end_date) {
     return {
       ok: false,
       error: `Tanggal sesi harus berada dalam periode semester (${semester.start_date} s/d ${semester.end_date}).`,
     };
   }
   ```
3. **Tambahkan Server Action pemuat sesi saat pelatih berpindah tab** (Audit #2) tepat di bawah `saveAttendanceSessionAction`:
   ```ts
   export async function fetchAttendanceRecordsBySessionAction(
     sessionId: string
   ): Promise<{
     ok: boolean;
     records: Record<string, { status: AttendanceStatusType; notes: string }>;
   }> {
     await requireAuth(["coach", "admin"]);
     if (!sessionId) return { ok: true, records: {} };

     const supabase = await createClient();
     const { data, error } = await supabase
       .from("attendances")
       .select("athlete_id, status, notes")
       .eq("session_id", sessionId);

     if (error || !data) return { ok: false, records: {} };

     const records: Record<string, { status: AttendanceStatusType; notes: string }> = {};
     for (const row of data) {
       records[row.athlete_id] = {
         status: row.status,
         notes: row.notes ?? "",
       };
     }
     return { ok: true, records };
   }
   ```
4. **Perbarui `fetchAllTimePbAction`** agar menerima parameter ke-4 `excludeSemesterId?: string` dan meneruskannya ke RPC `get_all_time_pb_ms` (Audit #7):
   ```ts
   export async function fetchAllTimePbAction(
     athleteId: string,
     swimEventId: string,
     poolCourse: PoolCourseType,
     excludeSemesterId?: string
   ): Promise<{ pbMs: number | null }> {
     await requireAuth(["coach", "admin"]);
     if (!athleteId || !swimEventId || !VALID_COURSES.includes(poolCourse)) {
       return { pbMs: null };
     }

     const supabase = await createClient();
     const { data } = await supabase.rpc("get_all_time_pb_ms", {
       p_athlete_id: athleteId,
       p_swim_event_id: swimEventId,
       p_pool_course: poolCourse,
       p_exclude_semester_id: excludeSemesterId ?? null,
     });

     return { pbMs: typeof data === "number" ? data : null };
   }
   ```
5. **Perbarui `saveTimeTrialAction`** agar memvalidasi kecocokan split kumulatif dengan `resultTimeMs` dan jarak lomba (Audit #1):
   - Pindahkan `const supabase = await createClient();` ke atas blok `if (payload.resultStatus === "valid")`.
   - Di dalam blok `if (payload.resultStatus === "valid")`:
     ```ts
     if (!Number.isInteger(payload.resultTimeMs) || (payload.resultTimeMs ?? 0) <= 0) {
       return { ok: false, error: "Waktu akhir wajib diisi untuk status Valid." };
     }
     resultTimeMs = payload.resultTimeMs as number;

     if (payload.cumulativeSplitMs.length > 0) {
       const { data: ev } = await supabase
         .from("swim_events")
         .select("distance_m")
         .eq("id", payload.swimEventId)
         .maybeSingle();

       if (!ev) {
         return { ok: false, error: "Nomor lomba tidak ditemukan." };
       }

       const splitRes = validateTrialSplitsAndFinalTime({
         distanceM: ev.distance_m,
         resultTimeMs,
         cumulativeSplitMs: payload.cumulativeSplitMs,
       });
       if (!splitRes.ok) {
         return { ok: false, error: splitRes.error };
       }
       splitsJson = splitRes.splits as unknown as Json;
     }
     ```
6. **Tangani error pada `deleteSemesterTargetAction` & `deleteTimeTrialAction`** (Audit #12):
   - `deleteSemesterTargetAction`: `if (error) redirect(\`/coach/targets?err=\${encodeURIComponent(error.message)}\`);`
   - `deleteTimeTrialAction`: `if (error) redirect(\`/coach/time-trials?err=\${encodeURIComponent(error.message)}\`);`

### Task 3.4: Validasi Antropometri & Error Unpublish di `src/app/actions/reports.ts` (Audit #9, #12)
**Aksi:** Edit `src/app/actions/reports.ts`:
1. Impor `redirect` dari `"next/navigation"` dan `parseAnthropometryInput` dari `"@/lib/domain"`.
2. Di `saveSemesterReportAction`, validasi `heightCm`, `weightKg`, dan `armSpanCm` sebelum `upsert`:
   ```ts
   const hCheck = parseAnthropometryInput(payload.heightCm, "Tinggi badan");
   if (!hCheck.ok) return { ok: false, error: hCheck.error };
   const wCheck = parseAnthropometryInput(payload.weightKg, "Berat badan");
   if (!wCheck.ok) return { ok: false, error: wCheck.error };
   const aCheck = parseAnthropometryInput(payload.armSpanCm, "Rentang lengan");
   if (!aCheck.ok) return { ok: false, error: aCheck.error };
   ```
   Lalu gunakan `height_cm: hCheck.value`, `weight_kg: wCheck.value`, `arm_span_cm: aCheck.value`.
3. Di `unpublishReportAction`: tangkap `const { error } = await supabase...` dan tambahkan `if (error) redirect(\`/admin/reports?err=\${encodeURIComponent(error.message)}\`);`.

> **Checkpoint Fase 1–3:** Jangan lanjut sebelum memastikan seluruh file di atas tersimpan rapi. (Jika `npm run typecheck` dijalankan di sini dan memberi tahu prop komponen di Fase 4, lanjutkan ke Fase 4).

---

## Fase 4 — Perbaikan Halaman & Form Pelatih (`src/app/coach/*`)

### Task 4.1: Perbaiki Halaman Absensi & `AttendanceBoard` (Audit #2, #3, #6)
1. **Edit `src/app/coach/attendance/page.tsx`**:
   - Impor `getCommitmentStatus, getTodayJakarta` dari `@/lib/domain`.
   - Ganti `const today = new Date().toISOString().slice(0, 10);` menjadi `const today = getTodayJakarta();`.
   - **Hapus** query `.from("attendances").select(...).in("session_id", sessionIds)` yang mengambil seluruh absensi satu semester (penyebab terpotong 1.000 baris).
   - Sebagai gantinya, tentukan `selectedSession` lebih dulu dari `sessionList`, lalu jalankan 2 query ringan secara paralel:
     1) Jika `selectedSession` ada, ambil `attendances` **hanya untuk `selectedSession.id`** (`.eq("session_id", selectedSession.id)`).
     2) Panggil RPC `supabase.rpc("get_semester_attendance_summaries", { p_semester_id: activeSemester.id })` untuk menyusun `commitmentRows`.
   - Petakan hasil RPC ke `summaryMap = new Map((summaries ?? []).map((s) => [s.athlete_id, s]))` lalu bentuk `commitmentRows` dari `athleteList` menggunakan nilai dari `summaryMap` (fallback `0` jika belum ada).
   - Teruskan prop baru `sessions={sessionList}` ke `<AttendanceBoard ... sessions={sessionList} />`.

2. **Edit `src/app/coach/attendance/AttendanceBoard.tsx`**:
   - Impor `fetchAttendanceRecordsBySessionAction` dari `@/app/actions/coach`.
   - Tambahkan tipe dan prop `sessions`:
     ```ts
     export interface SessionMetaItem {
       id: string;
       session_date: string;
       session_time: SessionTimeType;
       category: TrainingCategoryType;
       topic_notes: string | null;
     }
     ```
     Tambahkan `sessions: SessionMetaItem[];` pada parameter props `AttendanceBoard`.
   - Tambahkan state `const [isLoadingSession, setIsLoadingSession] = useState(false);`.
   - Ganti `useEffect` pemulihan draf/sesi (sekitar baris 119–154) dengan logika berikut agar saat pelatih berpindah tab `Pagi`/`Sore`/`Air`/`Darat`/Tanggal, sesi yang sudah ada di database dimuat otomatis tanpa menimpa data lama:
     ```tsx
     useEffect(() => {
       let cancelled = false;

       try {
         const raw = localStorage.getItem(currentKey);
         if (raw) {
           const parsed = JSON.parse(raw) as StoredDraft;
           setTopicNotes(parsed.topicNotes ?? "");
           setEntries(parsed.entries ?? {});
           setHasLocalDraft(true);
           setIsLoadingSession(false);
           return;
         }
       } catch {
         // Abaikan jika storage diblokir browser
       }

       setHasLocalDraft(false);

       if (
         sessionDate === initialDate &&
         sessionTime === initialTime &&
         category === initialCategory
       ) {
         setTopicNotes(initialTopicNotes);
         setEntries(initialRecords);
         setIsLoadingSession(false);
         return;
       }

       const existing = sessions.find(
         (s) =>
           s.session_date === sessionDate &&
           s.session_time === sessionTime &&
           s.category === category
       );

       if (!existing) {
         setTopicNotes("");
         setEntries({});
         setIsLoadingSession(false);
         return;
       }

       setTopicNotes(existing.topic_notes ?? "");
       setIsLoadingSession(true);
       fetchAttendanceRecordsBySessionAction(existing.id)
         .then((res) => {
           if (cancelled) return;
           setEntries(res.ok ? res.records : {});
         })
         .catch(() => {
           if (!cancelled) setEntries({});
         })
         .finally(() => {
           if (!cancelled) setIsLoadingSession(false);
         });

       return () => {
         cancelled = true;
       };
     }, [
       currentKey,
       sessionDate,
       sessionTime,
       category,
       sessions,
       initialDate,
       initialTime,
       initialCategory,
       initialTopicNotes,
       initialRecords,
     ]);
     ```
   - Perbarui `disabled` pada tombol Simpan di bagian bawah menjadi:
     `disabled={isPending || isLoadingSession || eligibleAthletes.length === 0}`
     dan tampilkan teks `"Memuat data sesi..."` ketika `isLoadingSession` bernilai `true`.

### Task 4.2: Perbaiki Halaman Target & `TargetForm` (Audit #7, #10, #12)
1. **Edit `src/app/coach/targets/page.tsx`**:
   - Tambahkan prop `searchParams: Promise<{ err?: string }>` dan baca `const { err } = await searchParams;`. Bila `err` ada, tampilkan kotak peringatan merah di bagian atas halaman.
   - Ambil daftar atlet dengan `select("id, full_name, is_active")` **tanpa** `.eq("is_active", true)`:
     - Gunakan seluruh baris untuk `athleteMap` (tambahkan teks ` (Nonaktif)` bila `!a.is_active` agar tabel target tidak pernah menampilkan UUID mentah).
     - Berikan `athletes={(athletes ?? []).filter((a) => a.is_active)}` dan prop baru `existingTargets={targets ?? []}` ke `<TargetForm />`.
2. **Edit `src/app/coach/targets/TargetForm.tsx`**:
   - Tambahkan prop `existingTargets`:
     ```ts
     existingTargets: {
       athlete_id: string;
       swim_event_id: string;
       pool_course: PoolCourseType;
       initial_time_ms: number;
       target_time_ms: number;
       competition_limit_ms: number | null;
     }[];
     ```
   - Di dalam `useEffect([athleteId, swimEventId, poolCourse, existingTargets, semesterId])`:
     1) Cek dulu apakah target sudah ada di semester ini:
        ```ts
        const currentTarget = existingTargets.find(
          (t) =>
            t.athlete_id === athleteId &&
            t.swim_event_id === swimEventId &&
            t.pool_course === poolCourse
        );
        if (currentTarget) {
          setInitialTime(formatMsToSwimTime(currentTarget.initial_time_ms));
          setTargetTime(formatMsToSwimTime(currentTarget.target_time_ms));
          setLimitTime(
            currentTarget.competition_limit_ms
              ? formatMsToSwimTime(currentTarget.competition_limit_ms)
              : ""
          );
          setPbHint("Target sudah terdaftar di semester ini — silakan ubah lalu simpan.");
          return;
        }
        ```
     2) Jika belum ada di semester ini, kosongkan `targetTime` & `limitTime`, lalu panggil `fetchAllTimePbAction(athleteId, swimEventId, poolCourse, semesterId)` (meneruskan `semesterId` sebagai `excludeSemesterId` agar *Time Trial* semester berjalan tidak menimpa *Limit Awal*).

### Task 4.3: Perbaiki Halaman Time Trial & `TimeTrialForm` (Audit #1, #5, #6, #10, #12)
1. **Edit `src/app/coach/time-trials/page.tsx`**:
   - Tambahkan `searchParams: Promise<{ err?: string }>` dan tampilkan pesan merah bila `err` ada.
   - Ambil atlet dengan `select("id, full_name, is_active")` tanpa filter `is_active`: gunakan semua baris untuk `athleteMap` (agar atlet nonaktif tetap tampil namanya, bukan UUID), dan teruskan `(athletes ?? []).filter((a) => a.is_active)` ke `<TimeTrialForm />`.
2. **Edit `src/app/coach/time-trials/TimeTrialForm.tsx`**:
   - Impor `getTodayJakarta` dari `@/lib/domain` dan ganti `const today = new Date().toISOString().slice(0, 10);` menjadi `const today = getTodayJakarta();`.
   - Impor `getSplitCountForDistance` dan `validateTrialSplitsAndFinalTime` dari `@/lib/swim-time`.
   - Inisialisasi `cumulativeSplits` sesuai nomor lomba pertama:
     ```ts
     const [cumulativeSplits, setCumulativeSplits] = useState<string[]>(() =>
       Array.from({ length: getSplitCountForDistance(events[0]?.distance_m) }, () => "")
     );
     ```
   - Gunakan `const splitCount = useMemo(() => getSplitCountForDistance(selectedEvent?.distance_m), [selectedEvent]);`.
   - **HAPUS `useEffect` baris 122–126** (`useEffect(() => { setCumulativeSplits(...) }, [splitCount])`) karena efek itulah yang menghapus draf split saat halaman di-*refresh*.
   - Di dalam `useEffect` pemulihan `localStorage` (`[storageKey]`): ketika draf `d` ditemukan, hitung panjang split dari nomor lomba pada draf:
     ```ts
     const draftEvent = events.find((ev) => ev.id === (d.swimEventId || events[0]?.id));
     const draftSplitLen = getSplitCountForDistance(draftEvent?.distance_m);
     const savedSplits = Array.isArray(d.cumulativeSplits) ? d.cumulativeSplits : [];
     setCumulativeSplits(
       Array.from({ length: draftSplitLen }, (_, i) => savedSplits[i] ?? "")
     );
     ```
   - Pada `<select id="tt_event">`, perbarui handler `onChange` agar menyesuaikan panjang split hanya ketika pelatih benar-benar mengganti nomor lomba:
     ```tsx
     onChange={(e) => {
       const nextId = e.target.value;
       setSwimEventId(nextId);
       const nextEv = events.find((ev) => ev.id === nextId);
       const nextLen = getSplitCountForDistance(nextEv?.distance_m);
       setCumulativeSplits((prev) =>
         Array.from({ length: nextLen }, (_, i) => prev[i] ?? "")
       );
     }}
     ```
   - **Perbaiki `handleSplitChange`** agar menyinkronkan semua digit ketikan split terakhir ke `resultTime` tanpa mengunci di `00:00.01` dan tanpa memanggil state setter lain di dalam updater React:
     ```ts
     function handleSplitChange(idx: number, val: string) {
       const prevLast = cumulativeSplits[splitCount - 1] ?? "";
       const next = [...cumulativeSplits];
       next[idx] = val;
       setCumulativeSplits(next);

       if (idx === splitCount - 1 && (resultTime === "" || resultTime === prevLast)) {
         setResultTime(val);
       }
     }
     ```
   - Di dalam `handleSubmit` (saat `anySplitFilled` bernilai `true`), panggil `validateTrialSplitsAndFinalTime({ distanceM: selectedEvent?.distance_m ?? 50, resultTimeMs, cumulativeSplitMs: cumulativeMs })` agar ketidakcocokan antara split terakhir dan Waktu Akhir langsung tertangkap di sisi klien sebelum dikirim.

### Task 4.4: Validasi Antropometri & Link WA di Halaman Rapor Pelatih (Audit #9, #11)
1. **Edit `src/app/coach/reports/[athleteId]/page.tsx`**:
   - Impor `getPortalUrl` dari `@/lib/domain` dan teruskan `portalUrl: getPortalUrl()` ke dalam `buildReportPublishedWaMessage({...})`.
2. **Edit `src/app/coach/reports/[athleteId]/ReportEditor.tsx`**:
   - Impor `parseAnthropometryInput` dari `@/lib/domain` dan hapus fungsi lokal `parseOptionalPositive`.
   - Di awal fungsi `submit(targetStatus)`, validasi ketiga input sebelum `startTransition`:
     ```ts
     const hRes = parseAnthropometryInput(heightCm, "Tinggi badan (cm)");
     if (!hRes.ok) {
       setMsg({ type: "err", text: hRes.error });
       return;
     }
     const wRes = parseAnthropometryInput(weightKg, "Berat badan (kg)");
     if (!wRes.ok) {
       setMsg({ type: "err", text: wRes.error });
       return;
     }
     const aRes = parseAnthropometryInput(armSpanCm, "Rentang lengan (cm)");
     if (!aRes.ok) {
       setMsg({ type: "err", text: aRes.error });
       return;
     }
     ```
   - Pada input `<input id="r_height">`, `<input id="r_weight">`, dan `<input id="r_arm">`, tambahkan atribut `max="300"`.
   - Kirim `heightCm: hRes.value`, `weightKg: wRes.value`, `armSpanCm: aRes.value` ke `saveSemesterReportAction`.

---

## Fase 5 — Perbaikan Dashboard Owner, Panel Admin & Cetak PDF Rapor

### Task 5.1: Perbaiki `src/app/owner/page.tsx` (Audit #3, #10)
**Aksi:** Edit `src/app/owner/page.tsx`:
1. Ambil seluruh atlet `select("id, full_name, nickname, birth_date, join_date, is_active")` tanpa filter `is_active`, lalu pisahkan:
   - `allAthletes = athletes ?? [];`
   - `athleteMap = new Map(allAthletes.map((a) => [a.id, a]));` (agar *Top Improvers* dan rapor tidak pernah menampilkan UUID mentah).
   - `athleteList = allAthletes.filter((a) => a.is_active);`
   - `activeAthleteIds = new Set(athleteList.map((a) => a.id));`
2. **Hapus** query `.from("attendances").select(...).in("session_id", sessionIds)` dan ganti dengan memanggil RPC `supabase.rpc("get_semester_attendance_summaries", { p_semester_id: activeSemester.id })` di dalam `Promise.all` awal!
3. Hitung `avgPoolPct`, `avgDryPct`, dan `watchlist` langsung dari hasil RPC tersebut:
   ```ts
   let sumPoolPct = 0;
   let countPoolEligible = 0;
   let sumDryPct = 0;
   let countDryEligible = 0;

   const watchlist: {
     athlete: (typeof athleteList)[number];
     poolPresent: number;
     poolTotal: number;
     dryPresent: number;
     dryTotal: number;
     commitmentPct: number;
   }[] = [];

   for (const row of attendanceSummaries ?? []) {
     const athlete = athleteMap.get(row.athlete_id);
     if (!athlete || !athlete.is_active) continue;

     if (row.pool_total_sessions > 0) {
       sumPoolPct += (row.pool_present_count / row.pool_total_sessions) * 100;
       countPoolEligible += 1;
     }
     if (row.dryland_total_sessions > 0) {
       sumDryPct += (row.dryland_present_count / row.dryland_total_sessions) * 100;
       countDryEligible += 1;
     }

     const totalScheduled = row.pool_total_sessions + row.dryland_total_sessions;
     const commitmentPct = Number(row.commitment_percentage);
     if (totalScheduled > 0 && commitmentPct < 80) {
       watchlist.push({
         athlete,
         poolPresent: row.pool_present_count,
         poolTotal: row.pool_total_sessions,
         dryPresent: row.dryland_present_count,
         dryTotal: row.dryland_total_sessions,
         commitmentPct,
       });
     }
   }
   ```
4. Perbaiki hitungan progres rapor agar hanya menghitung atlet aktif secara akurat:
   ```ts
   const activeReports = reportList.filter((r) => activeAthleteIds.has(r.athlete_id));
   const publishedCount = activeReports.filter((r) => r.status === "published").length;
   const draftCount = activeReports.filter((r) => r.status === "draft").length;
   const reportedActiveIds = new Set(activeReports.map((r) => r.athlete_id));
   const notCreatedCount = athleteList.filter((a) => !reportedActiveIds.has(a.id)).length;
   ```
   *(Untuk seksi daftar kartu "E-Rapor Terbit Semester Ini" di bagian bawah halaman, tetap tampilkan `reportList.filter((r) => r.status === "published")` beserta jumlahnya agar arsip rapor yang sudah terbit tetap bisa dibuka).*

### Task 5.2: Tampilkan Banner Error Mutasi di Halaman Admin (`users`, `semesters`, `reports`) (Audit #12)
**Aksi:** Pada keempat halaman berikut:
- `src/app/admin/users/page.tsx`
- `src/app/admin/semesters/page.tsx`
- `src/app/admin/reports/page.tsx`
- `src/app/admin/athletes/page.tsx`

Tambahkan pembacaan `searchParams`:
```tsx
export default async function PageName({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const { err } = await searchParams;
```
Dan bila `err` bernilai truthy, render kotak pesan di paling atas `<div className="space-y-6">`:
```tsx
{err && (
  <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
    {err}
  </div>
)}
```

### Task 5.3: Perbaiki Tanggal WIB Atlet Baru & Nama Nonaktif di Relasi Admin (Audit #6, #10, #12)
1. **Edit `src/app/admin/athletes/CreateAthleteForm.tsx`**:
   - Impor `getTodayJakarta` dari `@/lib/domain` dan ganti `const today = new Date().toISOString().slice(0, 10);` menjadi `const today = getTodayJakarta();`.
2. **Edit `src/app/admin/relations/page.tsx`**:
   - Tambahkan pembacaan `searchParams: Promise<{ err?: string }>` beserta banner error merah seperti Task 5.2.
   - Hapus `.eq("is_active", true)` pada query `profiles` dan `athletes`, tambahkan kolom `is_active` ke `.select("id, full_name, is_active")`:
     - Gunakan seluruh baris untuk `parentMap` dan `athleteMap` (tambahkan sufiks ` (Nonaktif)` jika `!is_active` agar tabel relasi tidak menampilkan UUID mentah).
     - Berikan `(parents ?? []).filter((p) => p.is_active)` dan `(athletes ?? []).filter((a) => a.is_active)` ke `<CreateRelationForm />`.

### Task 5.4: Gunakan Logo Resmi Klub & Info Sesi Belum Tercatat pada PDF Rapor (`src/app/reports/[id]/page.tsx`) (Audit #13, #14)
**Aksi:** Edit `src/app/reports/[id]/page.tsx`:
1. Di bagian `<header>` kop dokumen A4 (sekitar baris 123–156), ganti blok `<svg>...</svg>` placeholder `"SFW"` (34 baris) dengan logo resmi klub:
   ```tsx
   {/* eslint-disable-next-line @next/next/no-img-element */}
   <img
     src="/logo-swim.png"
     alt="Logo SF Winner Swimming Club"
     width={56}
     height={56}
     className="h-14 w-14 shrink-0 object-contain"
   />
   ```
2. Hitung jumlah sesi yang belum memiliki baris absensi (bila atlet didaftarkan mundur setelah sesi berlangsung):
   ```ts
   const totalScheduledSessions =
     report.pool_total_sessions + report.dryland_total_sessions;
   const totalAccountedSessions =
     report.pool_present_count +
     report.dryland_present_count +
     report.sick_count +
     report.permit_count +
     report.absent_count;
   const unrecordedSessions = Math.max(0, totalScheduledSessions - totalAccountedSessions);
   ```
   Di dalam kartu `Sakit / Izin / Alpa` (sekitar baris 237–242), tambahkan keterangan kecil bila `unrecordedSessions > 0`:
   ```tsx
   {unrecordedSessions > 0 && (
     <p className="mt-0.5 text-[10px] text-slate-500">
       Belum tercatat: {unrecordedSessions} sesi
     </p>
   )}
   ```

---

## Fase 6 — Pengujian Otomatis & Verifikasi Akhir

### Task 6.1: Hubungkan `npm test` & Perluas Tes Unit (`package.json`, `scripts/check-domain.mjs`) (Audit #12)
1. **Edit `package.json`**: tambahkan `"test"` pada objek `"scripts"`:
   ```json
   "scripts": {
     "dev": "next dev",
     "build": "next build",
     "start": "next start",
     "lint": "next lint",
     "typecheck": "tsc --noEmit",
     "test": "node --experimental-strip-types scripts/check-domain.mjs",
     "seed:admin": "node --env-file=.env.local scripts/seed-admin.mjs"
   }
   ```
2. **Edit `scripts/check-domain.mjs`**: tambahkan impor dan pengujian untuk fungsi baru di bagian bawah sebelum `console.log`:
   - Impor `buildCredentialWaMessage`, `getTodayJakarta`, `parseAnthropometryInput` dari `../src/lib/domain.ts`.
   - Impor `getSplitCountForDistance`, `validateTrialSplitsAndFinalTime` dari `../src/lib/swim-time.ts`.
   - Tambahkan asersi berikut:
     ```js
     // Tanggal WIB pada sesi latihan pagi (22:30 UTC = 05:30 WIB keesokan harinya)
     assert.equal(getTodayJakarta(new Date("2026-08-09T22:30:00Z")), "2026-08-10");

     // Pesan WA menyertakan portalUrl
     assert.ok(
       buildCredentialWaMessage({
         fullName: "Budi",
         email: "budi@sfwinner.id",
         tempPassword: "Password123!",
         roleLabel: "Pelatih",
         portalUrl: "https://rapor.sfwinner.id",
       }).includes("https://rapor.sfwinner.id")
     );

     // Validasi antropometri (titik, koma, dan batas > 300 ditolak)
     assert.deepEqual(parseAnthropometryInput("158,5", "Tinggi"), { ok: true, value: 158.5 });
     assert.equal(parseAnthropometryInput("1585", "Tinggi").ok, false);
     assert.equal(parseAnthropometryInput("-5", "Berat").ok, false);

     // Konsistensi split kumulatif vs Waktu Akhir (mencegah bug 00:00.01)
     assert.equal(getSplitCountForDistance(50), 0);
     assert.equal(getSplitCountForDistance(200), 4);
     assert.equal(
       validateTrialSplitsAndFinalTime({
         distanceM: 100,
         resultTimeMs: 10,
         cumulativeSplitMs: [34100, 72900],
       }).ok,
       false
     );
     assert.equal(
       validateTrialSplitsAndFinalTime({
         distanceM: 100,
         resultTimeMs: 72900,
         cumulativeSplitMs: [34100, 72900],
       }).ok,
       true
     );
     ```

### Task 6.2: Jalankan Gerbang Verifikasi Wajib
Jalankan ketiga perintah ini dari folder `e-raport` dan pastikan **semuanya keluar dengan kode `0` (tanpa error)**:

```bash
npm run typecheck
npm test
npm run build
```

Pastikan juga:
- File `src/lib/supabase/client.ts` sudah terhapus.
- File `public/logo-swim.png` sudah ada dan `public/logo swim.png` sudah tidak ada.
- File `supabase/migrations/0003_revisi_v1_1.sql` sudah terbentuk utuh.

---

## Catatan Pasca-Eksekusi untuk Pengguna (Deploy ke Supabase)

Setelah model AI selesai mengeksekusi dokumen ini dan `npm run build` lulus:
1. Buka **Supabase Dashboard → SQL Editor**, salin isi `supabase/migrations/0003_revisi_v1_1.sql`, lalu klik **Run** satu kali pada proyek Supabase Anda.
2. Tambahkan `NEXT_PUBLIC_APP_URL=https://domain-portal-anda.id` (atau `http://localhost:3000` saat lokal) ke dalam `.env.local` dan pengaturan *Environment Variables* hosting (Vercel/server).
