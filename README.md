# SF Winner E-Rapor

Portal privat untuk memantau latihan dan menerbitkan e-rapor atlet kelompok prestasi **SF Winner Swimming Club**. Pelatih mencatat absensi, target, dan waktu renang. Orang tua membaca progres anaknya dan mengunduh rapor. Pemilik klub melihat ringkasan.

Antarmuka berbahasa Indonesia, nyaman dipakai di HP di tepi kolam, dan bisa dipasang sebagai aplikasi (PWA).

## Daftar Isi

- [Fitur per Peran](#fitur-per-peran)
- [Alur Kerja Satu Semester](#alur-kerja-satu-semester)
- [Aturan Perhitungan](#aturan-perhitungan)
- [Teknologi](#teknologi)
- [Menjalankan di Komputer Lokal](#menjalankan-di-komputer-lokal)
- [Struktur Proyek](#struktur-proyek)
- [Database](#database)
- [Keamanan dan Hak Akses](#keamanan-dan-hak-akses)
- [PWA dan Draf Lokal](#pwa-dan-draf-lokal)
- [Deploy ke Produksi](#deploy-ke-produksi)
- [Pengembangan](#pengembangan)
- [Pemecahan Masalah](#pemecahan-masalah)
- [Dokumen Acuan](#dokumen-acuan)

## Fitur per Peran

Ada empat peran. Setelah login, pengguna diarahkan ke halaman perannya.

| Peran | Nama di aplikasi | Halaman awal |
|---|---|---|
| `admin` | Admin | `/admin` |
| `coach` | Pelatih | `/coach` |
| `parent` | Orang Tua | `/parent` |
| `owner` | Pemilik | `/owner` |

### Admin

| Menu | Alamat | Yang bisa dilakukan |
|---|---|---|
| Ringkasan | `/admin` | Jumlah akun aktif, atlet aktif, relasi orang tua, dan semester aktif |
| Akun | `/admin/users` | Membuat akun, mengaktifkan atau menonaktifkan akun, mengatur ulang password, memindahkan cabang pelatih, mengirim data login lewat WhatsApp |
| Semester | `/admin/semesters` | Membuat semester, memilih semester aktif, membuka atau menutup periode rapor |
| Cabang | `/admin/branches` | Menambah, mengganti nama, dan mengaktifkan atau menonaktifkan cabang |
| Atlet | `/admin/athletes` | Mendaftarkan atlet, menetapkan cabang dan pelatih penanggung jawab, mengubah status aktif |
| Relasi Ortu | `/admin/relations` | Menghubungkan akun orang tua dengan atlet |
| E-Rapor | `/admin/reports` | Memantau status rapor, membuka rapor, membatalkan penerbitan (kembali ke draf) |

### Pelatih

| Menu | Alamat | Yang bisa dilakukan |
|---|---|---|
| Ringkasan | `/coach` | Semester aktif, atlet di cabang, atlet binaan, jumlah sesi |
| Absensi | `/coach/attendance` | Mencatat sesi pagi atau sore, latihan air atau darat, dengan status Hadir, Telat, Sakit, atau Izin |
| Target | `/coach/targets` | Menetapkan waktu awal, target pelatih, dan limit kompetisi per nomor lomba dan ukuran kolam |
| Time Trial | `/coach/time-trials` | Mencatat hasil time trial atau kejuaraan resmi, termasuk DQ, DNF, DNS, dan split 50m |
| E-Rapor | `/coach/reports` | Mengisi antropometri, skor rubrik, catatan, lalu menyimpan draf atau menerbitkan rapor |

### Orang Tua

- Melihat profil anak yang terhubung dengan akunnya, termasuk kelompok umur dan gaya utama.
- Melihat rekap kehadiran dan progres target pada semester aktif.
- Membuka rapor yang **sudah terbit** dan menyimpannya sebagai PDF ukuran A4.

### Pemilik

Hanya melihat, dengan filter per cabang:

- Total atlet aktif, rata-rata kehadiran air dan darat, persentase target atau limit tercapai, dan progres e-rapor.
- Peringkat peningkatan waktu terbaik.
- Daftar pantauan atlet dengan kehadiran di bawah 80%.

### Semua peran

- Login dengan email dan password.
- Wajib mengganti password pada login pertama atau memakai password sementara dari Admin.
- Halaman `/profile` untuk mengubah nama, nomor WhatsApp, foto (JPG, PNG, atau WebP, maksimal 2 MB), dan password.

Tidak ada pendaftaran mandiri. Semua akun dibuat oleh Admin.

## Alur Kerja Satu Semester

1. **Admin** membuat cabang.
2. **Admin** membuat semester, lalu menjadikannya semester aktif.
3. **Admin** membuat akun Pelatih (wajib pilih cabang), Orang Tua, dan Pemilik, lalu mengirim data login.
4. **Admin** mendaftarkan atlet dengan cabang dan pelatih penanggung jawab.
5. **Admin** menghubungkan akun Orang Tua dengan atlet di menu Relasi Ortu.
6. **Pelatih** menetapkan target tiap atlet binaan.
7. **Pelatih** mencatat absensi dan hasil time trial selama semester.
8. **Admin** membuka periode rapor.
9. **Pelatih** mengisi rapor, menerbitkannya, lalu memberi tahu orang tua lewat tombol WhatsApp.
10. **Orang Tua** membaca dan mengunduh rapor.

Rapor yang sudah terbit tidak bisa diubah pelatih. Jika perlu koreksi, Admin membatalkan penerbitannya terlebih dahulu.

## Aturan Perhitungan

### Kelompok Umur (KU)

Dihitung dari selisih tahun kalender (tahun akademik semester dikurangi tahun lahir), tanpa melihat bulan dan tanggal lahir.

| Usia | Kelompok |
|---|---|
| 9 tahun ke bawah | KU V |
| 10–11 | KU IV |
| 12–13 | KU III |
| 14–15 | KU II |
| 16–18 | KU I |
| 19 ke atas | Senior |

### Kehadiran

Persentase komitmen = jumlah hadir (air dan darat) dibagi jumlah sesi di cabang atlet sejak tanggal gabungnya. Telat dihitung sebagai hadir. Sakit dan Izin tidak dihitung sebagai hadir.

| Persentase | Predikat |
|---|---|
| 90% ke atas | Sangat Komitmen (Optimal) |
| 80% sampai di bawah 90% | Cukup Komitmen |
| Di bawah 80% | Kurang (Perlu Evaluasi Komitmen) |

Tanggal sesi harus berada dalam periode semester. Satu cabang hanya punya satu sesi untuk kombinasi semester, tanggal, waktu, dan kategori yang sama, sehingga menyimpan ulang akan memperbarui sesi tersebut.

### Waktu renang

- Format `MM:SS.cc`. Angka diisi dari kanan ke kiri, misalnya `11290` menjadi `01:12.90`.
- Waktu disimpan dalam milidetik.
- Split 50m bersifat opsional untuk nomor 100m sampai 400m. Waktu kumulatif harus selalu naik, dan split terakhir harus sama dengan waktu akhir. Lap split dihitung otomatis.
- Status DQ, DNF, dan DNS wajib disertai alasan dan tidak dihitung sebagai waktu terbaik.
- Ukuran kolam dibedakan: 50m (`lcm_50m`) dan 25m (`scm_25m`).
- Waktu terbaik pada target diperbarui otomatis oleh database setiap kali hasil time trial ditambah atau dihapus.

### Status target

Diperiksa berurutan dari atas:

| Kondisi | Label |
|---|---|
| Belum ada waktu valid | Belum Ada Catatan Waktu Valid |
| Mencapai target dan limit | Target & Limit Tercapai |
| Mencapai target | Target Tercapai |
| Mencapai limit, belum mencapai target | Lolos Limit (Mendekati Target) |
| Lebih cepat dari waktu awal | Membaik / PB Semester (Perlu Peningkatan) |
| Selain itu | Perlu Evaluasi Khusus |

### Rubrik e-rapor

| Skor | Predikat |
|---|---|
| 1 | Perlu Pembinaan Dasar |
| 2 | Mulai Berkembang |
| 3 | Kompeten (Standar Klub) |
| 4 | Mahir (Siap Kejurda/KRAPSI) |
| 5 | Istimewa (Level Nasional) |

| Kelompok | Aspek yang dinilai |
|---|---|
| Teknik Balap | Start & underwater, efisiensi kayuhan (DPS), tempo & stroke rate, pembalikan & tolakan, pacing & finish |
| Penguasaan Gaya | Kupu-kupu, punggung, dada, bebas |
| Fisik & Mental | Daya tahan aerobik, power sprint/anaerobik, kekuatan darat & core, mentalitas lomba, disiplin & coachability |

Rapor juga memuat tinggi, berat, rentang lengan, catatan evaluasi, fokus semester depan, proyeksi nomor lomba, kesiapan kejuaraan, grafik radar, serta tanda tangan Pelatih Evaluasi dan Ketua Klub.

Saat rapor diterbitkan, database menyimpan salinan kelompok umur, rekap kehadiran, cabang, dan nama pelatih evaluasi. Tabel target dan waktu pada rapor dibaca dari data target saat rapor dibuka.

## Teknologi

| Bagian | Teknologi |
|---|---|
| Framework | Next.js 15 (App Router, Server Components, Server Actions) |
| Bahasa | TypeScript |
| Tampilan | React 19, Tailwind CSS v4 |
| Database | Supabase (PostgreSQL dengan Row Level Security) |
| Login | Supabase Auth dengan `@supabase/ssr` |
| Penyimpanan file | Supabase Storage (bucket `avatars`) |
| Aplikasi di HP | PWA (manifest dan service worker) |

## Menjalankan di Komputer Lokal

### Kebutuhan

- Node.js 22.6 atau lebih baru (perintah `npm test` memakai `--experimental-strip-types`).
- Sebuah proyek Supabase untuk pengembangan. Jangan memakai database produksi.

### 1. Ambil kode dan pasang dependensi

```bash
git clone https://github.com/Subaruputra13/e-raport.git
cd e-raport
npm install
```

### 2. Siapkan database

Untuk proyek Supabase yang **masih kosong**, buka SQL Editor, tempel seluruh isi [`supabase/deploy/fresh_install_full.sql`](supabase/deploy/fresh_install_full.sql), lalu jalankan. Lihat bagian [Database](#database) untuk proyek yang sudah berisi.

### 3. Isi variabel lingkungan

Salin `.env.example` menjadi `.env.local`, lalu isi.

| Variabel | Wajib | Keterangan |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | Project URL Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Ya | Anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Ya | Kunci rahasia, hanya dipakai di server |
| `NEXT_PUBLIC_APP_URL` | Disarankan | Alamat portal yang dicantumkan di pesan WhatsApp |
| `SEED_ADMIN_EMAIL` | Untuk seed | Email admin pertama |
| `SEED_ADMIN_PASSWORD` | Untuk seed | Password admin pertama, gunakan yang kuat |
| `SEED_ADMIN_NAME` | Tidak | Nama admin pertama |
| `SEED_ADMIN_PHONE` | Tidak | Nomor WhatsApp, format `628xxx` |

### 4. Buat admin pertama

```bash
npm run seed:admin
```

Akun ini dibuat tanpa kewajiban ganti password, jadi pilih password yang kuat sejak awal.

### 5. Jalankan

```bash
npm run dev
```

Buka `http://localhost:3000`.

### Daftar perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan |
| `npm run build` | Build produksi |
| `npm start` | Menjalankan hasil build |
| `npm run typecheck` | Memeriksa tipe TypeScript |
| `npm test` | Menguji logika domain dan waktu renang |
| `npm run seed:admin` | Membuat admin pertama dari `.env.local` |
| `npm run lint` | Menjalankan `next lint` (ESLint belum dikonfigurasi di repo ini) |

## Struktur Proyek

```text
src/
├── app/
│   ├── actions/            Server actions: auth, admin, coach, reports
│   ├── admin/              Halaman Admin
│   ├── coach/              Halaman Pelatih
│   ├── owner/              Halaman Pemilik
│   ├── parent/             Halaman Orang Tua
│   ├── login/              Halaman masuk
│   ├── change-password/    Ganti password wajib
│   ├── profile/            Profil pengguna
│   ├── reports/[id]/       Rapor resmi untuk cetak PDF
│   └── manifest.ts         Manifest PWA
├── components/             Komponen UI bersama
├── lib/
│   ├── domain.ts           Peran, tanggal WIB, KU, tautan WhatsApp
│   ├── swim-time.ts        Format, validasi, dan evaluasi waktu
│   ├── report-rubric.ts    Skala dan aspek penilaian
│   ├── auth.ts             Pemeriksaan sesi dan peran
│   ├── athlete-access.ts   Pemeriksaan atlet binaan
│   ├── error-message.ts    Pesan error untuk pengguna
│   └── supabase/           Client server dan admin
├── types/database.ts       Tipe tabel database
└── middleware.ts           Pembatasan akses per peran
supabase/
├── migrations/             Skema SQL berurutan
└── deploy/                 SQL gabungan untuk instalasi baru
scripts/                    Seed admin dan pengujian
public/                     Ikon, logo, service worker
docs/                       PRD dan catatan revisi
```

## Database

### Tabel utama

| Tabel | Isi |
|---|---|
| `profiles` | Data akun: nama, peran, nomor WhatsApp, cabang, status |
| `branches` | Cabang klub |
| `semesters` | Semester, status aktif, periode rapor |
| `athletes` | Data atlet, cabang, dan pelatih penanggung jawab |
| `parent_athletes` | Relasi orang tua dengan atlet |
| `swim_events` | Daftar nomor lomba (jarak dan gaya) |
| `training_sessions` | Sesi latihan |
| `attendances` | Kehadiran per atlet per sesi |
| `semester_targets` | Waktu awal, target, limit, dan waktu terbaik |
| `time_trials` | Hasil time trial dan kejuaraan |
| `semester_reports` | E-rapor, skor rubrik, dan status terbit |

### Migrasi

| File | Isi |
|---|---|
| `0001_initial_schema.sql` | Skema awal |
| `0002_storage_buckets.sql` | Bucket foto |
| `0003_revisi_v1_1.sql` | Perbaikan keamanan, transaksi semester aktif, rekap kehadiran |
| `0004_cabang_pelatih.sql` | Cabang dan pelatih penanggung jawab |
| `0005_pb_per_cabang.sql` | Personal best dibatasi per cabang |
| `0006_nomor_lomba_25m.sql` | Nomor lomba 25m untuk empat gaya |

- **Proyek kosong:** jalankan `supabase/deploy/fresh_install_full.sql` saja. File ini gabungan `0001`–`0006`.
- **Proyek yang sudah berjalan:** jalankan hanya migrasi yang belum pernah dijalankan, berurutan.

### Menambah perubahan skema

1. Buat file migrasi baru dengan nomor berikutnya di `supabase/migrations/`. Jangan mengubah `0001` dan `0002`.
2. Perbarui `src/types/database.ts`.
3. Tambahkan perubahan yang sama ke `supabase/deploy/fresh_install_full.sql`.
4. Uji di database pengembangan sebelum diterapkan ke produksi.

## Keamanan dan Hak Akses

Akses dibatasi berlapis:

1. **Middleware** mengarahkan pengguna yang belum login ke `/login`, mengeluarkan akun nonaktif, memaksa ganti password, dan menolak halaman peran lain.
2. **Server actions** memeriksa peran, dan untuk Pelatih juga memeriksa apakah atlet tersebut binaannya.
3. **Row Level Security** di PostgreSQL menjadi pengaman utama pada setiap tabel.

| Data | Admin | Pemilik | Pelatih | Orang Tua |
|---|---|---|---|---|
| Atlet | Kelola semua | Lihat semua | Lihat atlet cabangnya | Lihat anaknya |
| Absensi | Lihat dan kelola (RLS) | Lihat semua | Lihat dan isi untuk cabangnya | Lihat anaknya |
| Target dan time trial | Lihat dan kelola (RLS) | Lihat semua | Lihat se-cabang, ubah atlet binaan | Lihat anaknya |
| E-rapor | Lihat semua, batalkan terbit | Lihat semua | Lihat se-cabang, isi atlet binaan saat periode dibuka | Hanya rapor terbit anaknya |
| Akun, semester, cabang, relasi | Kelola | Tidak bisa mengubah | Tidak bisa mengubah | Tidak bisa mengubah |

Aturan tambahan di database:

- Pelatih penanggung jawab harus berperan Pelatih dan berada di cabang yang sama dengan atlet.
- Jika cabang pelatih dipindah, atlet binaan di cabang lama otomatis dilepas.
- Rapor tidak bisa diterbitkan bila atlet belum punya pelatih penanggung jawab.
- Pengguna selain Admin tidak bisa mengubah peran, status aktif, atau cabang akun.

Hal yang perlu diperhatikan:

- `SUPABASE_SERVICE_ROLE_KEY` melewati semua aturan RLS. Jangan memberi awalan `NEXT_PUBLIC_`, jangan memakainya di komponen client, dan jangan meng-commit-nya.
- Bucket `avatars` bersifat publik: foto bisa dibuka oleh siapa pun yang memegang tautannya.
- Hanya `.env.example` yang boleh masuk ke repo.
- Matikan pendaftaran mandiri di pengaturan Supabase Authentication.

## PWA dan Draf Lokal

- Aplikasi bisa dipasang ke layar utama HP lewat menu browser.
- Service worker hanya menyimpan aset statis (berkas build, ikon, logo). Halaman berisi data atlet tidak di-cache.
- Form absensi dan time trial menyimpan draf di browser agar isian tidak hilang saat halaman dimuat ulang atau sinyal putus. Draf **belum tersimpan ke database** sampai tombol simpan berhasil, dan hanya ada di perangkat tersebut.
- Aplikasi tetap memerlukan koneksi internet untuk memuat dan menyimpan data.

## Deploy ke Produksi

Target deploy: **Vercel** untuk aplikasi dan **Supabase** untuk database. Pisahkan proyek Supabase produksi dari proyek uji coba.

### 1. Database produksi

1. Buat proyek Supabase baru di region Singapore.
2. Jalankan `supabase/deploy/fresh_install_full.sql` di SQL Editor.
3. Matikan pendaftaran mandiri di pengaturan Authentication.
4. Catat Project URL, anon key, dan service role key.

### 2. Admin pertama

Isi sementara `.env.local` dengan nilai proyek produksi dan variabel `SEED_ADMIN_*`, jalankan `npm run seed:admin`, lalu kembalikan `.env.local` ke nilai pengembangan.

### 3. Vercel

1. Impor repo dari GitHub, preset **Next.js**, branch produksi `main`.
2. Isi variabel Production: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, dan `NEXT_PUBLIC_APP_URL`.
3. Isi variabel Preview dengan kunci proyek uji coba.
4. Deploy, lalu atur region Functions ke Singapore (`sin1`).
5. Isi Site URL di Supabase Authentication dengan alamat portal.

Variabel berawalan `NEXT_PUBLIC_` ditanam saat build. Lakukan **redeploy** setiap kali nilainya berubah.

### 4. Uji setelah deploy

- [ ] Admin bisa login dan membuat cabang, semester, akun, atlet, serta relasi orang tua.
- [ ] Pelatih bisa mengisi absensi, target, time trial, dan rapor.
- [ ] Orang tua hanya melihat anaknya dan rapor yang sudah terbit.
- [ ] Rapor bisa disimpan sebagai PDF, foto profil bisa diunggah.
- [ ] Tautan di pesan WhatsApp mengarah ke alamat produksi.

Periksa ketentuan paket Vercel dan Supabase sebelum dipakai untuk data asli, terutama soal pemakaian komersial dan backup.

## Pengembangan

1. Buat branch dari `main`.
2. Setelah mengubah kode, jalankan:

```bash
npm run typecheck
npm test
```

3. Buka pull request. Merge ke `main` setelah diperiksa.

Konvensi kode:

- Logika tulis data diletakkan di `src/app/actions/`.
- Tanggal hari ini memakai `getTodayJakarta()`, bukan `toISOString()`, agar latihan pagi sebelum 07:00 WIB tidak mundur sehari.
- Alamat portal diambil lewat `getPortalUrl()`.
- Konstanta peran memakai `ROLE_HOME` dan `ROLE_LABEL` dari `src/lib/domain.ts`.
- Teks antarmuka dan pesan error dalam Bahasa Indonesia, nama variabel dan fungsi dalam Bahasa Inggris.
- Jangan menambah paket npm tanpa persetujuan.

Panduan lengkap ada di [`CLAUDE.md`](CLAUDE.md).

## Pemecahan Masalah

| Gejala | Kemungkinan penyebab dan solusi |
|---|---|
| Muncul "Env ... wajib diset" | Variabel Supabase belum lengkap. Periksa `.env.local` atau pengaturan Vercel, lalu jalankan ulang atau redeploy. |
| Login berhasil tetapi kembali ke halaman masuk dengan pesan tidak aktif | Akun dinonaktifkan atau baris di `profiles` belum ada. |
| Pelatih tidak bisa menyimpan absensi | Akun pelatih belum terhubung ke cabang, atau tanggal di luar periode semester. |
| Pelatih tidak bisa mengubah target atau rapor | Atlet bukan binaannya. Admin perlu mengubah penugasan. |
| Rapor gagal disimpan | Periode rapor sedang ditutup, atau rapor sudah terbit. |
| Rapor gagal diterbitkan | Atlet belum punya pelatih penanggung jawab. |
| Orang tua tidak melihat anaknya | Relasi belum dibuat di menu Relasi Ortu. |
| Orang tua tidak melihat rapor | Rapor masih berstatus draf. |
| `fresh_install_full.sql` gagal karena objek sudah ada | Database tidak kosong. Jalankan migrasi yang belum diterapkan saja. |

## Dokumen Acuan

| Dokumen | Isi |
|---|---|
| [`docs/prd_sf_winner_v2.md`](docs/prd_sf_winner_v2.md) | PRD dan skema database v2.0 |
| [`docs/prd_sf_winner_v2.1.md`](docs/prd_sf_winner_v2.1.md) | PRD v2.1 |
| [`docs/revisi_v1.1.md`](docs/revisi_v1.1.md) | Perbaikan dari audit |
| [`docs/revisi_v1.2_cabang_pelatih.md`](docs/revisi_v1.2_cabang_pelatih.md) | Cabang dan pelatih penanggung jawab |
