# CLAUDE.md

Panduan untuk Claude Code di repo ini.

## Proyek

Aplikasi monitoring dan e-rapor atlet untuk **SF Winner Swimming Club** (kelompok prestasi). Portal privat dengan empat peran: `owner`, `admin`, `coach` (Pelatih), dan `parent` (Orang Tua).

Stack: Next.js 15 (App Router), TypeScript, Tailwind CSS v4, Supabase (PostgreSQL, Auth, Storage, SSR).

Sumber acuan:
- `docs/prd_sf_winner_v2.md`: PRD dan skema database v2.0.
- `docs/revisi_v1.1.md`: daftar perbaikan dari audit, dengan 14 temuan dan fase kerjanya.

## Perintah

- Install: `npm install`
- Dev server: `npm run dev`
- Build: `npm run build`
- Typecheck: `npm run typecheck`
- Test: `npm test`
- Lint: `npm run lint`
- Buat admin awal: `npm run seed:admin` (membaca `.env.local`)

Jalankan `npm run typecheck` dan `npm test` setelah mengubah kode.

## Struktur

- `src/app/`: halaman per peran (`owner/`, `admin/`, `coach/`, `parent/`), `login/`, `reports/[id]/` (rapor untuk cetak PDF).
- `src/app/actions/`: server actions (`auth.ts`, `admin.ts`, `coach.ts`, `reports.ts`). Logika tulis data ada di sini.
- `src/components/`: komponen UI bersama.
- `src/lib/`: `domain.ts` (konstanta peran, tanggal WIB, URL portal), `auth.ts`, `swim-time.ts` (parsing dan validasi waktu renang), `report-rubric.ts` (skala penilaian), `supabase/` (client server, browser, dan admin).
- `src/middleware.ts`: membatasi akses per peran berdasarkan prefix URL.
- `src/types/database.ts`: tipe tabel database. Perbarui file ini saat skema berubah.
- `supabase/migrations/`: skema SQL berurutan.
- `public/sw.js`: service worker PWA.

## Aturan

- **Migrasi**: jangan ubah `0001_initial_schema.sql` atau `0002_storage_buckets.sql`. Perubahan skema masuk sebagai file migrasi baru dengan nomor berikutnya. Setelah itu perbarui `src/types/database.ts`.
- **Tanggal**: gunakan `getTodayJakarta()` dari `src/lib/domain.ts` untuk tanggal hari ini. Jangan memakai `toISOString()` untuk tanggal latihan, karena latihan pagi sebelum 07:00 WIB bisa mundur satu hari.
- **URL portal**: ambil dari `getPortalUrl()`, jangan membaca `process.env` langsung.
- **Konstanta peran**: gunakan `ROLE_HOME` dan `ROLE_LABEL` dari `domain.ts`. Jangan menulis ulang di tempat lain.
- **Dependensi**: jangan menambah paket npm baru tanpa persetujuan. Fitur bawaan Next.js dan Supabase sudah cukup untuk kebutuhan saat ini.
- **Rahasia**: jangan commit `.env.local` atau nilai kunci Supabase. Hanya `.env.example` yang boleh di-commit.
- **Akses data**: kunci `SUPABASE_SERVICE_ROLE_KEY` hanya dipakai di server. Jangan mengimpornya ke komponen client.
- **Bahasa**: teks antarmuka dan pesan error untuk pengguna dalam Bahasa Indonesia. Nama variabel dan fungsi dalam Bahasa Inggris.
- **Data sensitif**: data atlet dan rapor bersifat privat. Jangan menampilkan data satu atlet ke akun lain tanpa pemeriksaan peran di middleware atau server action.
- **Service worker**: jangan men-cache halaman yang berisi data privat, karena perangkat bisa dipakai bergantian oleh beberapa akun.
- **Git & PR**: `main` adalah production (di-deploy otomatis oleh Vercel), `development` adalah branch pengembangan. Setiap fitur atau perbaikan dikerjakan di branch baru dari `development`, lalu dibuatkan pull request ke `development`. Pull request dari `development` ke `main` baru dibuat setelah semua fitur di `development` selesai diuji dan pemilik repo menyatakan siap rilis. Jangan commit atau push langsung ke `main` maupun `development`. Claude hanya membuat PR; merge dilakukan oleh pemilik repo.
- **Database**: ada dua project Supabase. `raport_test` (`adwmvzybrevqolkghwlc`) dipakai untuk development dan `.env.local`; `db_raport` (`wlmwcfzxazlzftjoegzw`) dipakai untuk production (`main`). Uji migrasi dan perubahan data di `raport_test` dulu. Jangan mengubah data atau menjalankan migrasi di `db_raport` tanpa persetujuan pemilik repo.

## Yang perlu dihindari

- Mengedit file yang tidak perlu untuk tugas yang diminta.
- Menyimpan state penting hanya di browser (misalnya draf input yang bisa hilang saat reload).
- Menghapus dokumen di `docs/` tanpa diminta.
