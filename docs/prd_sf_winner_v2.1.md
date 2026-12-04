# Product Requirements Document (PRD) & Database Schema — v2.1 (Gabungan Revisi Audit v1.1)
**Nama Proyek:** Aplikasi Monitoring & E-Rapor Atlet — SF Winner Swimming Club (Kelompok Prestasi)  
**Tipe Aplikasi:** Private Web Portal / Progressive Web App (PWA)  
**Tech Stack Utama:** Next.js (App Router, TypeScript, Tailwind CSS) + Supabase (PostgreSQL, Auth, Storage, SSR & Admin SDK)  
**Target Pengguna:** Owner, Admin, Pelatih (*Coach*), dan Orang Tua Atlet (*Parent*)  
**Versi Dokumen:** 2.1 — Gabungan PRD v2.0 (Standarisasi Domain Renang Prestasi) dengan hasil Audit Kualitas & Keamanan v1.0 (Revisi Teknis v1.1). Skema SQL pada Bagian 7 adalah gabungan migrasi `0001` + `0002` + `0003`.

---

## 0. Ringkasan Perubahan Pasca-Audit (Revisi v1.1)

Bagian ini merangkum hasil audit v1.0 yang sudah dimasukkan ke spesifikasi di bawah. Detail teknis per file ada di `docs/revisi_v1.1.md`.

| No Audit | Tingkat | Perubahan pada spesifikasi | Bagian |
| :---: | :--- | :--- | :--- |
| #1 | Must Fix | Jumlah split tepat sesuai jarak (100m = 2, 200m = 4, 400m = 8). Split kumulatif terakhir harus sama dengan Waktu Akhir. Input yang tidak cocok ditolak. | FR-10 |
| #2 | Must Fix | Berpindah tab Pagi/Sore/Air/Darat memuat absensi yang sudah tersimpan, tidak mereset ke "Hadir". | FR-06 |
| #3 | Must Fix | Rekap kehadiran dihitung di database (RPC), tidak terpotong batas 1.000 baris. | FR-08, Bagian 7 |
| #4 | Must Fix | Service Worker tidak menyimpan halaman HTML privat lintas akun. | NFR-3 |
| #5 | Must Fix | Draf Cumulative Split bertahan saat halaman di-reload. | NFR-1 |
| #6 | Must Fix | Tanggal sesi memakai zona waktu WIB (`Asia/Jakarta`), bukan UTC. | NFR-1, Bagian 4 |
| #7 | Must Fix | Limit Awal (`t_awal`) hanya ditarik dari riwayat di luar semester berjalan. Edit target tidak menimpa baseline. | FR-09 |
| #8 | Must Fix | Pergantian semester aktif dilakukan atomik dalam satu transaksi (RPC `set_active_semester`). | FR-03 |
| #9 | Should Fix | Antropometri harus angka 0,1–300. Nilai di luar rentang ditolak dengan pesan di form. | FR-12 |
| #10 | Should Fix | Atlet atau akun nonaktif tampil dengan nama dan label "(Nonaktif)", bukan UUID. | FR-16, Bagian 3 |
| #11 | Should Fix | Pesan WhatsApp menyertakan URL portal (`NEXT_PUBLIC_APP_URL`). Nomor HP dinormalisasi ke `628...`. | FR-01, FR-14 |
| #12 | Should Fix | Aksi hapus, ubah status, dan unpublish yang gagal menampilkan pesan error, tidak diam-diam. | Bagian 2 |
| #13 | Should Fix | Kode dan SQL mati dihapus. Logo resmi `logo-swim.png` dipakai di kop PDF. | FR-15 |
| #14 | Nice to Have | Tanggal sesi harus berada dalam rentang semester. Sesi yang belum tercatat ditampilkan di PDF. | FR-06, FR-15 |

---

## 1. Visi, Tujuan Produk & Batasan Proyek

Aplikasi ini dirancang khusus sebagai portal internal tertutup (*private portal*) bagi **SF Winner Swimming Club** untuk mendigitalisasi pencatatan kehadiran latihan (air & darat), pemantauan *Personal Best* (PB) lintas semester berdasarkan ukuran kolam, evaluasi *Time Trial* & kejuaraan resmi terhadap target pelatih serta limit kejuaraan, hingga penerbitan **Rapor Evaluasi Semester** khusus **Kelompok Prestasi**.

### 1.1. Masalah Utama yang Diselesaikan
1. **Pencatatan Tepi Kolam (*Poolside Input*):** Pelatih membutuhkan cara cepat dan tahan gangguan sinyal untuk mencatat absensi serta waktu *time trial* (termasuk *cumulative split time* dan status `DQ`/`DNF`/`DNS`) dari *smartphone* tanpa kertas yang mudah basah atau tercecer.
2. **Transparansi Progres ke Orang Tua:** Orang tua membutuhkan laporan objektif setiap semester dalam satuan milidetik (dipisahkan secara adil antara kolam 50m dan 25m), grafik radar penguasaan teknik balap (*race mechanics*), kesiapan fisik/mental, serta cetakan PDF resmi klub.
3. **Sentralisasi Data Klub bagi Owner & Admin:** Seluruh riwayat waktu terbaik sepanjang masa (*All-Time Personal Best*), disiplin latihan sejak atlet bergabung, dan pemantauan kinerja kepelatihan tersimpan rapi dari semester ke semester.

### 1.2. Batasan Proyek (*Out of Scope* — Fase 1)
> [!NOTE]
> Agar pengembangan fokus dan terhindar dari *scope creep*, fitur berikut **tidak termasuk** dalam Fase 1:
> 1. Manajemen keuangan, tagihan SPP/iuran bulanan, dan *payment gateway*.
> 2. Modul evaluasi untuk kelompok Pemula / *Fun Swim* / Reguler non-prestasi.
> 3. Pendaftaran kejuaraan eksternal dan integrasi perangkat keras *touchpad* kolam otomatis (Omega / Colorado Timing).
> 4. Integrasi API WhatsApp berbayar (digantikan dengan fitur praktis *1-Click Kirim via WhatsApp* `wa.me`).

---

## 2. Spesifikasi Hak Akses (Role-Based Access Control)

Aplikasi **tidak membuka pendaftaran publik (*No Public Sign-Up*)**. Seluruh akun dibuat oleh Admin menggunakan *Email + Password Sementara*, dan pengguna yang dinonaktifkan (`is_active = false`) otomatis kehilangan akses pada level database (RLS).

| Role | Hak Akses & Wewenang Sistem |
| :--- | :--- |
| **Owner** | • Akses *Read-Only* ke seluruh data atlet, absensi, catatan waktu, dan rapor.<br>• Mengakses **Executive Dashboard**: KPI kehadiran air & darat, % pencapaian target/limit klub, progres penyelesaian rapor pelatih, daftar *Top Improvers* (penajaman waktu terbaik), serta *Watchlist* atlet dengan kehadiran < 80%. |
| **Admin** | • Akses penuh (*CRUD*) untuk membuat & mengelola akun pengguna (Pelatih, Orang Tua, Owner) dengan *Email + Password Sementara* serta membagikan kredensial via tombol WhatsApp (`wa.me`).<br>• Mengelola data master: Profil Atlet (termasuk `join_date`), Relasi Orang Tua ↔ Atlet, Periode Semester, dan Nomor Lomba (*Swim Events*).<br>• Mengontrol status semester aktif (maksimal 1 aktif; pergantian dilakukan atomik lewat RPC `set_active_semester`, Audit #8) dan saklar **Buka/Tutup Periode Rapor** (`is_report_open`).<br>• Satu-satunya *role* yang berwenang melakukan **Unpublish** (`published` → `draft`) apabila rapor yang sudah terbit membutuhkan revisi. |
| **Pelatih (*Coach*)** | • Membuka sesi latihan dan menginput absensi harian (*Sesi Air* & *Sesi Darat*, *Pagi* / *Sore*).<br>• Menetapkan *Target Waktu* & *Limit Kompetisi* per ukuran kolam (`50m LCM` / `25m SCM`) dengan bantuan tarik otomatis *All-Time PB* sebelumnya.<br>• Menginput hasil *Time Trial* / Kejuaraan Resmi (waktu akhir, *cumulative splits*, atau status `DQ`/`DNF`/`DNS`).<br>• Saat periode rapor dibuka Admin (`is_report_open = true`), mengisi antropometri, skor teknik/fisik mengacu rubrik 1–5, evaluasi naratif, mempublikasikan Rapor (`draft` → `published`), dan mengirim notifikasi terbit ke Orang Tua via tombol WhatsApp (`wa.me`). |
| **Orang Tua (*Parent*)** | • Hanya dapat mengakses data anak yang terhubung dengan akunnya (mendukung > 1 anak untuk kakak-beradik, serta 2 akun Ayah & Ibu untuk 1 anak).<br>• Melihat rekap absensi anak dan grafik progres waktu (*Time Trial* vs Target per ukuran kolam) secara berkala.<br>• Melihat dan mengunduh **PDF E-Rapor Semester** resmi ber-kop klub yang sudah berstatus `published`. |

---

## 3. Kebutuhan Fungsional (Functional Requirements)

### 3.1. Modul Autentikasi, Manajemen Akun & Master (Admin)
* **FR-01 (Provisioning Akun):** Admin membuat akun baru melalui form internal yang memanggil *Next.js Server Action* (Supabase Admin SDK `auth.admin.createUser`) menggunakan *Email*, *Password Sementara*, dan Nomor WhatsApp. Tersedia tombol **"Kirim Akses via WhatsApp"** (`https://wa.me/62...`) berisi pesan template kredensial login. Pesan menyertakan URL portal, dan nomor WhatsApp dinormalisasi ke format `628...` (Audit #11).
* **FR-02 (First-Login Security & Self-Profile):** Pengguna baru memiliki penanda `must_change_password = true` dan diarahkan mengganti kata sandi saat login pertama. Seluruh pengguna dapat memperbarui nomor telepon, foto profil, dan kata sandi miliknya sendiri tanpa bisa mengubah `role` atau `is_active`.
* **FR-03 (Manajemen Semester & Kontrol Rapor):** Admin dapat membuat periode semester (contoh: *Semester Ganjil Jul–Des 2026*, tahun akademik `2026`), menetapkan tepat **1 semester aktif** (`is_active = true`), mengaktifkan/menonaktifkan periode pengisian rapor (`is_report_open`), serta mengisi nama Kepala Pelatih & Ketua Klub untuk tanda tangan PDF rapor.
* **FR-04 (Profil Atlet & KU Otomatis):** Admin mendaftarkan profil atlet prestasi mencakup tanggal lahir, jenis kelamin, gaya utama, dan tanggal bergabung (`join_date`). Sistem menghitung **Kelompok Umur (KU)** secara otomatis sesuai standar Akuatik Indonesia berdasarkan selisih tahun akademik berjalan dengan tahun lahir.
* **FR-05 (Relasi Keluarga Fleksibel):** Admin dapat menghubungkan 1 akun Orang Tua ke banyak Atlet (kakak-beradik) maupun banyak akun Orang Tua (Ayah, Ibu, Wali) ke 1 Atlet yang sama.

### 3.2. Modul Absensi Latihan Kelompok Prestasi (Pelatih)
* **FR-06 (Sesi Latihan):** Pelatih dapat membuka sesi latihan dengan atribut: Tanggal, Waktu (`pagi` / `sore`), Kategori (`pool` / Latihan Air atau `dryland` / Latihan Fisik Darat), dan Catatan Topik Latihan. Tanggal sesi wajib berada dalam rentang `start_date` s/d `end_date` semester aktif (Audit #14). Saat tab Pagi/Sore/Air/Darat diganti, absensi sesi yang sudah tersimpan di database dimuat ulang dan tidak tertimpa status bawaan (Audit #2).
* **FR-07 (Quick-Tap Attendance):** Sistem menampilkan daftar atlet aktif yang sudah bergabung pada tanggal sesi tersebut (`join_date <= session_date`) dengan status bawaan `present` (Hadir). Pelatih cukup melakukan *tap* pada atlet yang berhalangan untuk mengubah status ke `sick` (Sakit), `permit` (Izin), atau `absent` (Alpa) beserta catatan opsional.
* **FR-08 (Kalkulasi Kehadiran Adil):** Sistem menghitung persentase kehadiran air, kehadiran darat, dan total komitmen berdasarkan total sesi terjadwal **sejak tanggal bergabung (`join_date`) masing-masing atlet** pada semester berjalan, sehingga atlet promosi tengah semester tidak dirugikan. Perhitungan dilakukan di database (RPC `get_semester_attendance_summaries`), sehingga dashboard Owner dan Pelatih tidak terpotong batas 1.000 baris (Audit #3).

### 3.3. Modul Limit, Target & Time Trial (Pelatih)
* **FR-09 (Target per Ukuran Kolam & Auto-Fill PB):** Di awal semester, pelatih memilih nomor lomba fokus beserta **Ukuran Kolam** (`lcm_50m` untuk Kolam 50m atau `scm_25m` untuk Kolam 25m) dan menetapkan:
  1. **Limit Awal / Baseline ($t_{\text{awal}}$):** Sistem otomatis mengisi nilai awal dari **All-Time Personal Best** atlet pada nomor lomba dan ukuran kolam yang sama (tetap dapat diedit manual oleh pelatih bila atlet memiliki catatan resmi sebelum masuk klub). Baseline ditarik dengan mengecualikan semester berjalan, sehingga Time Trial semester ini tidak pernah menimpa Limit Awal saat target diubah di tengah semester (Audit #7).
  2. **Target Pelatih ($t_{\text{target}}$):** Sasaran waktu akhir semester.
  3. **Limit Kompetisi ($t_{\text{limit}}$):** Patokan waktu kelolosan kejuaraan (opsional).
* **FR-10 (Input Time Trial, DQ/DNF/DNS & Cumulative Splits):** Pelatih mencatat hasil pengambilan waktu sepanjang semester dengan atribut: Tanggal, Nomor Lomba, Ukuran Kolam (`lcm_50m` / `scm_25m`), Sumber (`time_trial` atau `official_meet`), Nama Event, dan Status Hasil:
  * **`valid`:** Wajib mengisi Catatan Waktu Akhir. Untuk nomor ≥ 100m, pelatih dapat menginput **Waktu Kumulatif Stopwatch** per 50m (contoh: 50m = `00:34.10`, 100m = `01:12.90`) dan sistem otomatis menghitung serta menyimpan **Lap Split** tiap 50m (`34.10` dan `38.80`). Jumlah split wajib tepat sesuai jarak (100m = 2, 200m = 4, 400m = 8), dan split kumulatif terakhir harus sama dengan Waktu Akhir; jika tidak, data ditolak sebelum disimpan (Audit #1).
  * **`dq` (*Disqualified*), `dnf` (*Did Not Finish*), atau `dns` (*Did Not Start*):** Kolom waktu dikosongkan (`NULL`), pelatih mengisi alasan teknis (contoh: *False start*, *Underwater > 15m*), dan sistem menyimpan riwayat ini untuk bahan evaluasi tanpa memengaruhi atau merusak catatan *Personal Best*.
* **FR-11 (Presisi Milidetik & Input Cepat):** Seluruh waktu disimpan dalam **milidetik (`integer`)** di database dan ditampilkan dalam format `MM:SS.cc`. Pada layar input, pelatih cukup mengetik deret angka di *numpad* tanpa titik/titik dua (ketik `11290` → otomatis terformat `01:12.90`).

### 3.4. Modul E-Rapor Semester & PDF Resmi (Pelatih, Admin & Orang Tua)
* **FR-12 (Antropometri & Rubrik Terstandar):** Saat `is_report_open = true`, pelatih menginput Tinggi Badan (`cm`), Berat Badan (`kg`), dan Rentang Lengan / *Arm Span* (`cm`), serta mengisi penilaian berskala bulat `1–5` yang dilengkapi panduan rubrik langsung di antarmuka untuk:
  * **Evaluasi Teknik Balap (*Race Mechanics*):** 5 indikator inti.
  * **Penguasaan Gaya (*Stroke Mastery*):** 4 gaya utama (Kupu-kupu, Punggung, Dada, Bebas).
  * **Kondisi Fisik & Mental Kompetisi:** 5 indikator fisiologis & karakter tanding.
  * **Validasi Antropometri (Audit #9):** nilai harus angka `0,1` s/d `300` (titik atau koma desimal diterima; kosong diizinkan). Nilai di luar rentang ditolak dengan pesan di form, bukan error database.
* **FR-13 (Evaluasi Naratif & Proyeksi):** Pelatih mengisi evaluasi naratif semester, fokus latihan semester depan, nomor lomba proyeksi, serta status kesiapan kejuaraan.
* **FR-14 (Publikasi, Penguncian & Revisi Rapor):**
  * Saat pelatih mengubah status dari `draft` ke `published`, sistem menyalin *snapshot* kehadiran serta KU atlet, mencatat waktu terbit, dan **mengunci rapor secara permanen bagi Pelatih**.
  * Muncul tombol **"Beritahu Orang Tua via WhatsApp"** (`wa.me`) yang menyiapkan pesan pengumuman bahwa E-Rapor Semester anak telah terbit beserta tautan portal. Tautan diambil dari `NEXT_PUBLIC_APP_URL` sehingga selalu terisi (Audit #11).
  * Jika ditemukan kekeliruan pasca-terbit, **hanya Admin** yang dapat menekan tombol **Unpublish (Buka Kunci Revisi)** untuk mengembalikan status ke `draft`.
* **FR-15 (Unduh PDF A4 Resmi):** Orang tua hanya dapat melihat dan mengunduh rapor berstatus `published` dalam format **PDF ukuran A4 Portrait** yang memuat: Kop & Logo *SF Winner Swimming Club*, profil & antropometri atlet, rekap komitmen kehadiran, tabel capaian waktu per ukuran kolam beserta selisih ($\Delta t$), **Radar Chart** visualisasi nilai 1–5, catatan evaluasi pelatih, serta blok tanda tangan Pelatih & Ketua Klub. Kop memakai logo resmi `logo-swim.png`. Jika ada sesi yang belum memiliki data absensi (misalnya atlet didaftarkan setelah sesi berlangsung), PDF menampilkan jumlah "Belum tercatat" (Audit #13, #14).

### 3.5. Modul Executive Dashboard (Owner)
* **FR-16 (KPI & Analitik Klub):** Halaman utama Owner menyajikan ringkasan semester aktif secara *real-time*:
  1. **Kartu KPI Utama:** Total Atlet Aktif, Rata-rata Kehadiran Latihan Air & Darat, Persentase Nomor Target yang Mencapai Target/Limit, dan Progres Penerbitan Rapor (`Published` vs `Draft` vs Belum Dibuat).
  2. **Daftar Top Improvers:** Peringkat atlet dengan persentase atau selisih penajaman waktu ($\Delta t < 0$) terbaik semester ini.
  3. **Attendance Watchlist:** Daftar peringatan dini atlet yang persentase komitmen kehadirannya berada di bawah `80%`.

---

## 4. Logika Bisnis, Standar Domain & Rumus Kalkulasi

### 4.1. Aturan Klasifikasi Kelompok Umur (KU) Akuatik Indonesia
Usia kalender lomba dihitung dari selisih Tahun Akademik/Kompetisi berjalan dengan Tahun Lahir atlet (tanpa melihat bulan/tanggal ulang tahun):

$$\text{Usia KU} = \text{Tahun Berjalan} - \text{Tahun Lahir}$$

| Rentang Usia Kalender | Kategori Kelompok Umur (KU) |
| :--- | :--- |
| ≤ 9 Tahun | `KU V (<= 9 Tahun)` |
| 10 – 11 Tahun | `KU IV (10-11 Tahun)` |
| 12 – 13 Tahun | `KU III (12-13 Tahun)` |
| 14 – 15 Tahun | `KU II (14-15 Tahun)` |
| 16 – 18 Tahun | `KU I (16-18 Tahun)` |
| ≥ 19 Tahun | `Senior (>= 19 Tahun)` |

### 4.2. Konversi Waktu Renang & Kalkulasi Split Otomatis
Input string `MM:SS.cc` (contoh `01:12.90`) dikonversi menjadi milidetik ($t_{\text{ms}}$):

$$t_{\text{ms}} = (\text{MM} \times 60{,}000) + (\text{SS} \times 1{,}000) + (\text{cc} \times 10)$$

Untuk input **Split Kumulatif** pada tiap jarak ke-$i$ ($C_i$), sistem menghitung **Lap Split** per-50m ($L_i$) secara otomatis:

$$L_1 = C_1, \qquad L_i = C_i - C_{i-1} \quad (\text{untuk } i > 1)$$

### 4.3. Selisih Waktu ($\Delta t$) & Status Evaluasi Otomatis (Per Ukuran Kolam)
Perbandingan hanya dilakukan pada `swim_event_id` dan `pool_course` yang sama, menggunakan waktu terbaik berstatus `valid` sepanjang semester ($t_{\text{akhir}}$) dikurangi *Limit Awal* ($t_{\text{awal}}$):

$$\Delta t = t_{\text{akhir}} - t_{\text{awal}}$$

**Urutan Prioritas Label Evaluasi Otomatis:**
1. Jika $t_{\text{akhir}}$ belum tersedia (`NULL`, misal atlet cedera/hanya memiliki catatan `DQ`/`DNS`) → **`Belum Ada Catatan Waktu Valid`**
2. Jika $t_{\text{akhir}} \le t_{\text{target}}$ **dan** ($t_{\text{limit}}$ tidak kosong serta $t_{\text{akhir}} \le t_{\text{limit}}$) → **`Target & Limit Tercapai`** *(ditambah badge `PB Baru` jika $t_{\text{akhir}} < t_{\text{awal}}$)*
3. Jika $t_{\text{akhir}} \le t_{\text{target}}$ → **`Target Tercapai`** *(ditambah badge `PB Baru` jika $t_{\text{akhir}} < t_{\text{awal}}$)*
4. Jika $t_{\text{limit}}$ tidak kosong **dan** $t_{\text{akhir}} > t_{\text{target}}$ namun $t_{\text{akhir}} \le t_{\text{limit}}$ → **`Lolos Limit (Mendekati Target)`**
5. Jika $t_{\text{akhir}} < t_{\text{awal}}$ namun belum mencapai target/limit → **`Membaik / PB Semester (Perlu Peningkatan)`**
6. Jika $t_{\text{akhir}} \ge t_{\text{awal}}$ → **`Perlu Evaluasi Khusus`**

### 4.4. Rumus Kehadiran Sejak Tanggal Bergabung (`join_date`)
Pembagi sesi hanya menghitung sesi latihan pada semester berjalan yang memiliki `session_date >= athlete.join_date`:

$$\text{Persentase Komitmen (\%)} = \left( \frac{\text{Total Hadir Air} + \text{Total Hadir Darat}}{\text{Total Sesi Air Terjadwal}_{\ge \text{join\_date}} + \text{Total Sesi Darat Terjadwal}_{\ge \text{join\_date}}} \right) \times 100\%$$

* **≥ 90.0%**: `Sangat Komitmen (Optimal)`
* **80.0% – 89.9%**: `Cukup Komitmen`
* **< 80.0%**: `Kurang (Perlu Evaluasi Komitmen)` *(Masuk ke Watchlist Owner)*

### 4.5. Standar Rubrik Penilaian Skala 1–5
Panduan ini wajib ditampilkan sebagai *tooltip* / keterangan pada form pengisian rapor pelatih:

| Skor | Predikat | Deskripsi Standar Kelompok Prestasi |
| :---: | :--- | :--- |
| **1** | **Perlu Pembinaan Dasar** | Gerakan/kondisi masih sering salah secara fundamental atau berpotensi menyebabkan *DQ*. |
| **2** | **Mulai Berkembang** | Memahami teknik dasar namun konsistensi hilang saat kelelahan atau dalam kecepatan lomba. |
| **3** | ** Kompeten (Standar Klub)** | Menguasai teknik dan kapasitas fisik sesuai standar Kelompok Prestasi KU-nya secara stabil. |
| **4** | **Mahir (Siap Kejurda/KRAPSI)** | Eksekusi efisien di bawah tekanan lomba, menjadi kekuatan utama atlet untuk mencetak PB. |
| **5** | **Istimewa (Level Nasional)** | Kualitas eksekusi sangat tajam, konsisten di kecepatan puncak, dan menjadi tolok ukur di KU-nya. |

---

## 5. Kebutuhan Non-Fungsional (NFR) & UX Tepi Kolam

1. **PWA & Local Draft Auto-Save (Tahan Sinyal Buruk):**
   * Aplikasi dapat di-*install* ke layar utama *smartphone* (Web App Manifest + Service Worker).
   * Form Absensi dan Input *Time Trial* wajib menyimpan draf otomatis ke penyimpanan lokal (`IndexedDB` / `localStorage`) setiap kali pelatih mengubah nilai. Jika koneksi internet di area kolam terputus saat menekan *Simpan*, data tertahan aman di antrean lokal dengan indikator status dan dapat dikirim ulang begitu sinyal kembali.
   * Draf *Cumulative Split* pada Time Trial juga bertahan saat halaman di-*reload* (Audit #5).
   * Seluruh tanggal sesi dan tanggal hari ini dihitung dengan zona waktu WIB (`Asia/Jakarta`), bukan UTC, agar latihan pagi sebelum 07:00 tidak tercatat sehari mundur (Audit #6).
2. **Ergonomi Layar Tepi Kolam (*Poolside Ergonomics*):**
   * Menggunakan tema dasar **High-Contrast Light Mode** agar teks dan angka tetap tajam di bawah sinar matahari kolam *outdoor*.
   * Seluruh tombol aksi utama (*Quick-Tap Attendance*, input waktu, simpan *heat*) wajib berukuran minimal **`48x48 px`** agar akurat disentuh dengan jari yang lembap.
   * Input waktu menggunakan *numeric keypad* (`inputMode="numeric"`) dengan pemformatan otomatis kanan-ke-kiri (`50` → `00:00.50`, `3410` → `00:34.10`, `11290` → `01:12.90`).
3. **Keamanan Backend & RLS Berlapis:**
   * `SUPABASE_SERVICE_ROLE_KEY` hanya boleh dieksekusi di sisi server (*Next.js Server Actions / Route Handlers*) khusus untuk manajemen akun oleh Admin dan tidak pernah terekspos ke *client bundle*.
   * Service Worker (`public/sw.js`, versi cache `sf-winner-v2`) hanya menyimpan aset statis publik. Halaman HTML berautentikasi tidak pernah di-cache, sehingga aman dipakai di perangkat bersama (Audit #4).

---

## 6. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    PROFILES ||--o{ PARENT_ATHLETES : "memiliki akses anak"
    ATHLETES ||--o{ PARENT_ATHLETES : "terhubung ke ortu"
    PROFILES ||--o{ TRAINING_SESSIONS : "dibuka oleh pelatih"
    SEMESTERS ||--o{ TRAINING_SESSIONS : "memiliki sesi"
    TRAINING_SESSIONS ||--o{ ATTENDANCES : "mencatat kehadiran"
    ATHLETES ||--o{ ATTENDANCES : "hadir pada sesi"
    SEMESTERS ||--o{ SEMESTER_TARGETS : "periode target"
    ATHLETES ||--o{ SEMESTER_TARGETS : "memiliki target"
    SWIM_EVENTS ||--o{ SEMESTER_TARGETS : "nomor lomba"
    SEMESTER_TARGETS ||--o{ TIME_TRIALS : "acuan target opsional"
    SEMESTERS ||--o{ TIME_TRIALS : "periode catat waktu"
    ATHLETES ||--o{ TIME_TRIALS : "mencatat waktu"
    SWIM_EVENTS ||--o{ TIME_TRIALS : "nomor lomba"
    SEMESTERS ||--o{ SEMESTER_REPORTS : "periode rapor"
    ATHLETES ||--o{ SEMESTER_REPORTS : "memiliki rapor"
    PROFILES ||--o{ SEMESTER_REPORTS : "dievaluasi oleh"

    PROFILES {
        uuid id PK
        text full_name
        user_role role
        text phone
        boolean must_change_password
        boolean is_active
    }
    SEMESTERS {
        uuid id PK
        text name
        int academic_year
        date start_date
        date end_date
        boolean is_active
        boolean is_report_open
    }
    ATHLETES {
        uuid id PK
        text full_name
        date birth_date
        gender_type gender
        date join_date
        boolean is_active
    }
    PARENT_ATHLETES {
        uuid id PK
        uuid parent_id FK
        uuid athlete_id FK
        text relationship
    }
    SWIM_EVENTS {
        uuid id PK
        int distance_m
        stroke_type stroke
        text display_name
    }
    TRAINING_SESSIONS {
        uuid id PK
        uuid semester_id FK
        uuid coach_id FK
        date session_date
        session_time_type session_time
        training_category_type category
    }
    ATTENDANCES {
        uuid id PK
        uuid session_id FK
        uuid athlete_id FK
        attendance_status_type status
    }
    SEMESTER_TARGETS {
        uuid id PK
        uuid semester_id FK
        uuid athlete_id FK
        uuid swim_event_id FK
        pool_course_type pool_course
        int initial_time_ms
        int target_time_ms
        int competition_limit_ms
        int best_time_ms
    }
    TIME_TRIALS {
        uuid id PK
        uuid target_id FK
        uuid semester_id FK
        uuid athlete_id FK
        uuid swim_event_id FK
        pool_course_type pool_course
        trial_result_status_type result_status
        int result_time_ms
        jsonb splits_json
        record_source_type source
    }
    SEMESTER_REPORTS {
        uuid id PK
        uuid semester_id FK
        uuid athlete_id FK
        uuid coach_id FK
        text age_group_ku
        numeric commitment_percentage
        jsonb race_mechanics_scores
        jsonb stroke_mastery_scores
        jsonb physical_mental_scores
        report_status_type status
    }
```

---

## 7. Skema Database Lengkap Supabase (PostgreSQL DDL, Triggers, Indexes & RLS)

> [!IMPORTANT]
> Skrip SQL di bawah ini siap disalin langsung ke **SQL Editor** Supabase. Seluruh fungsi `SECURITY DEFINER` sudah diamankan dengan `SET search_path = public`, dilengkapi validasi skor JSONB 1–5, proteksi *single active semester*, sinkronisasi PB dua arah (`OLD` & `NEW`) yang mengabaikan `DQ`/`DNF`/`DNS`, kalkulasi kehadiran berbasis `join_date`, serta proteksi penguncian rapor `published` di level RLS.

> Blok SQL ini adalah gabungan migrasi `0001_initial_schema.sql`, `0002_storage_buckets.sql`, dan `0003_revisi_v1_1.sql`, sama dengan file `supabase/deploy/fresh_install_full.sql`. Gunakan untuk proyek kosong. Untuk proyek yang sudah berjalan, cukup jalankan `0003` saja.

```sql
-- ============================================================================
-- FRESH INSTALL: SF Winner E-Rapor (GABUNGAN 0001 + 0002 + 0003 / REVISI v1.1)
--
-- Pakai file ini HANYA untuk proyek Supabase yang masih KOSONG.
-- Jika 0001 dan 0002 sudah pernah dijalankan, JANGAN jalankan file ini
-- (akan gagal karena tipe/tabel sudah ada). Cukup jalankan
-- supabase/migrations/0003_revisi_v1_1.sql.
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

COMMIT;
```
