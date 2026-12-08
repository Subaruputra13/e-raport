-- ============================================================================
-- MIGRASI 0012: KOTAK IDENTITAS & ANTROPOMETRI RAPOR BISA DISEMBUNYIKAN PER SEMESTER
-- Jalankan sekali di Supabase SQL Editor setelah 0011.
--
-- - semesters.show_report_identity: jika false, halaman 2 rapor semester itu
--   tidak menampilkan kotak Nama Atlet, KU, Tinggi, Berat, dan Rentang Lengan.
--   Berlaku untuk semua cabang. Nama dan KU tetap ada di Biodata halaman 1.
-- - Bawaan true: semester baru otomatis menampilkan kotak ini lagi.
-- - Data tinggi, berat, dan rentang lengan tetap disimpan dan tetap bisa diisi
--   pelatih; hanya tampilannya di rapor yang disembunyikan.
-- ============================================================================

BEGIN;

ALTER TABLE public.semesters
    ADD COLUMN IF NOT EXISTS show_report_identity BOOLEAN NOT NULL DEFAULT true;

COMMIT;
