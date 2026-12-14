# 04 — Database

- **DBMS:** MySQL (atau MariaDB kompatibel), charset disarankan `utf8mb4_unicode_ci`.
- **ORM:** Prisma 6 — sumber kebenaran skema adalah [`prisma/schema.prisma`](../prisma/schema.prisma).
- **Konvensi:** nama model PascalCase di kode, nama tabel/kolom snake_case di DB (`@@map`, `@map`).
- **Zona waktu:** kolom `DateTime` disimpan UTC oleh Prisma; tanggal/jam jadwal disimpan sebagai
  **string WIB** (`"YYYY-MM-DD"`, `"HH:mm"`).
- **Status** disimpan sebagai `VARCHAR` (bukan enum DB) agar mudah berkembang; nilai yang sah
  didokumentasikan di bawah.

## 4.1 Diagram Relasi (ERD)

```mermaid
erDiagram
    pendaftaran ||--o{ jadwal_sesi : "memilih"
    pendaftaran ||--o| waitinglist : "antre"
    pendaftaran ||--o{ pembayaran_konsultasi : "membayar"
    pendaftaran ||--o| pemakaian_kupon : "memakai"
    kupon ||--o{ pemakaian_kupon : "dipakai"
    pendaftaran ||--o| referral : "(legacy)"
    affiliate ||--o{ referral : "(legacy)"
    affiliate ||--o{ komisi : "(legacy)"
    affiliate ||--o{ payout : "(legacy)"
    referral ||--o{ komisi : "(legacy)"
    pembayaran_konsultasi ||--o| referral : "(legacy)"
    pembayaran_konsultasi ||--o| komisi : "(legacy)"
    payout ||--o{ komisi : "(legacy)"

    pendaftaran {
        int id PK
        varchar email
        varchar password "bcrypt, null=belum punya akun"
        varchar kode_bayar "01-99"
        datetime batas_bayar_at
        datetime akses_aktif_at "gerbang akses member"
        varchar akses_via "pembayaran|kupon|manual"
        varchar posisi_konsultasi "A|B|C|D"
    }
    jadwal_slot {
        int id PK
        char kategori "A-D"
        varchar tanggal
        varchar jam
        int kuota
        bool aktif
    }
    jadwal_sesi {
        int id PK
        int pendaftaran_id FK
        varchar slot_key UK
        varchar status
    }
    pembayaran_konsultasi {
        int id PK
        int pendaftaran_id FK
        int jumlah
        varchar status
        varchar bukti_bayar
    }
    kupon {
        int id PK
        varchar kode UK
        int kuota
        int terpakai
    }
```

Tabel tanpa relasi: `admin_users`, `pengaturan`, `password_reset`, `status_join`.

> `jadwal_slot` dan `jadwal_sesi` **tidak memiliki foreign key** satu sama lain; keterkaitannya lewat
> `slot_key` (lihat 4.3).

## 4.2 Tabel `pendaftaran` (model `Pendaftaran`)

Tabel inti: data formulir pendaftaran **sekaligus** akun peserta dan progres alurnya.

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | INT PK AI | |
| `nama` | VARCHAR(255) | |
| `jenis_kelamin` | VARCHAR(20) | `laki_laki` \| `perempuan` \| `""` (data lama) |
| `pendidikan` | VARCHAR(30) | `SD`, `SMP`, `SMA/SMK`, `D3`, `S1`, `S2`, `S3` \| `""` |
| `whatsapp` | VARCHAR(30) | Format bebas; dinormalisasi ke `62…` saat kirim WA |
| `email` | VARCHAR(255) | Dipakai login (lower-case). **Tidak UNIQUE di DB** — dicek di aplikasi. |
| `provinsi`, `kabupaten`, `kecamatan`, `desa` | VARCHAR(100) | Domisili; `kabupaten` wajib (kota/daerah). |
| `alamat` | TEXT? | |
| `status` | VARCHAR(100) | Status pekerjaan/pribadi dari formulir |
| `ide` | VARCHAR(100) | Kesiapan bisnis |
| `cerita` | TEXT? | |
| `pendapatan` | VARCHAR(50)? | |
| `tujuan` | LONGTEXT | **Array JSON dalam teks**, mis. `["A","B"]` (`serializeTujuan`/`parseTujuan`) |
| `sumber` | VARCHAR(100)? | Sumber info |
| `wilayah` | VARCHAR(30) | `jabodetabek` \| `luar_jabodetabek` \| `luar_negeri` \| `""` |
| `event_status` | VARCHAR(30) | Nilai dari tabel `status_join` (`""` = belum ikut, `join` = sudah join) |
| `join_at` | DATETIME? | Waktu status diubah menjadi join |
| `kode_bayar` | VARCHAR(20)? | Kode unik `01`–`99`; unik **di antara peserta belum aktif** (dijaga aplikasi) |
| `batas_bayar_at` | DATETIME? | Daftar + 24 jam; `null` = data lama tanpa batas |
| `pengingat_bayar_at` | DATETIME? | Kapan pengingat "waktu habis" dikirim (sekali) |
| `password` | VARCHAR(255)? | Hash bcrypt; `null` = belum punya akun (data lama) |
| `last_login_at` | DATETIME? | |
| `akses_aktif_at` | DATETIME? | **Gerbang Ruang Member.** `null` = terkunci |
| `akses_via` | VARCHAR(20)? | `pembayaran` \| `kupon` \| `manual` |
| `akses_catatan` | VARCHAR(255)? | Catatan admin saat aktivasi manual |
| `video_mulai_at`, `video_terakhir_at` | DATETIME? | Heartbeat tracking video |
| `video_persen` | INT (0) | Persentase tonton |
| `video_posisi_detik` | INT (0) | Posisi terakhir (untuk melanjutkan) |
| `video_selesai_at` | DATETIME? | Video wajib selesai ditonton |
| `konsultasi_at` | DATETIME? | Diisi saat aktivasi via pembayaran / konfirmasi konsultasi |
| `posisi_konsultasi` | VARCHAR(10)? | `A` \| `B` \| `C` \| `D` |
| `posisi_dijawab_at` | DATETIME? | |
| `ijazah_s1` | BOOLEAN (false) | Wajib `true` bila posisi `D` |
| `foto_profil` | VARCHAR(255)? | `/api/foto-profil/<file>`; `null` = avatar inisial |
| `created_at`, `updated_at` | DATETIME | |

## 4.3 Jadwal Konsultasi

### `jadwal_slot` (model `JadwalSlot`)
Slot yang dibuka admin.

| Kolom | Tipe | Keterangan |
|---|---|---|
| `kategori` | VARCHAR(1), default `A` | Sesuai posisi konsultasi A–D |
| `tanggal` | VARCHAR(10) | `YYYY-MM-DD` (WIB) |
| `jam` | VARCHAR(5) | `HH:mm` (WIB) |
| `kuota` | INT, default 5 | 1–50 (validasi Zod) |
| `aktif` | BOOLEAN | Slot nonaktif tidak ditawarkan |
| UNIQUE | `(kategori, tanggal, jam)` | |

### `jadwal_sesi` (model `JadwalSesi`)
Kursi yang diambil peserta.

| Kolom | Keterangan |
|---|---|
| `pendaftaran_id` | FK → `pendaftaran.id` (CASCADE) |
| `tanggal`, `jam` | Salinan dari slot |
| `catatan` | Maks. 500 karakter |
| `status` | `dikonfirmasi` (default, langsung aktif) \| `selesai` \| `batal` \| `ditolak`. Nilai lama `menunggu` masih dihitung sebagai aktif. |
| `slot_key` | **UNIQUE**, format `"{kategori}_{tanggal}_{jam}_{kursi}"`, mis. `B_2026-12-10_09:00_3` (20 karakter). Data lama tanpa kategori: `"{tanggal}_{jam}_{kursi}"`. Di-set `NULL` saat batal/ditolak agar kursi kembali kosong. |
| `kehadiran` | Absensi BP: `''` (belum diabsen, default) \| `hadir` \| `tidak_hadir`. Diisi admin di `/admin/absensi`. |
| `alasan_tidak_hadir` | Keterangan kenapa tidak hadir (maks. 500), hanya untuk `tidak_hadir` |
| `absen_at` | Waktu terakhir absensi disimpan |

**Mekanisme anti-bentrok:** `pesanKursi()` mencoba nomor kursi kosong satu per satu; bila `INSERT`
gagal karena `P2002` (unique violation) — artinya kursi baru saja diambil orang lain — lanjut ke kursi
berikutnya.

### Follow up peserta (kolom `pendaftaran` + tabel `follow_up_log`)
Peserta yang sudah bayar (`akses_aktif_at` terisi) di-follow up admin di `/admin/follow-up`.

| Kolom | Keterangan |
|---|---|
| `pendaftaran.follow_up_status` | `''` (belum dihubungi, default) \| `fu_1`..`fu_3` \| `tidak_respon_1`..`tidak_respon_3` \| `nomor_tidak_aktif` \| `siap_bp` |
| `pendaftaran.follow_up_catatan`, `follow_up_at` | Catatan & waktu update terakhir |
| `follow_up_log` | Riwayat setiap update: `pendaftaran_id` (FK CASCADE), `status`, `catatan`, `oleh` (nama admin), `created_at` |

### `waitinglist` (model `Waitinglist`)
| Kolom | Keterangan |
|---|---|
| `pendaftaran_id` | UNIQUE — satu peserta satu antrean |
| `posisi` | Salinan posisi konsultasi |
| `catatan` | Maks. 500 |
| `status` | `menunggu` (default) \| `diproses` \| `ditambahkan` \| `batal` |

## 4.4 Pembayaran & Kupon

### `pembayaran_konsultasi` (model `PembayaranKonsultasi`)
Pembayaran **aktivasi akun** (nama tabel historis; layanan "konsultasi Rp29.900" lama sudah dihapus).

| Kolom | Keterangan |
|---|---|
| `pendaftaran_id` | FK (CASCADE) |
| `nama`, `whatsapp`, `email` | *Snapshot* data peserta saat checkout |
| `metode` | `bank` (saat ini satu-satunya; `ewallet` historis) |
| `nama_channel` | Bank/e-wallet pengirim (daftar di `BANK_OPTIONS`) |
| `nama_pengirim` | Nama pemilik rekening pengirim |
| `bukti_bayar` | `/api/bukti-bayar/<uuid>.<ext>` |
| `jumlah` | Nominal = harga saat itu + kode unik |
| `kode_bayar` | Salinan kode unik peserta |
| `status` | `menunggu` \| `dikonfirmasi` \| `ditolak` |
| `catatan_admin` | Alasan tolak, atau catatan `[AI] …` dari screening |
| `verified_at` | Waktu dikonfirmasi |

### `kupon` & `pemakaian_kupon`
| Tabel | Kolom penting |
|---|---|
| `kupon` | `kode` UNIQUE (`^[A-Z0-9-]{3,40}$`), `kuota`, `terpakai`, `aktif`, `berlaku_sampai` (akhir hari WIB), `catatan` |
| `pemakaian_kupon` | `kupon_id` FK, `pendaftaran_id` **UNIQUE** (satu peserta satu kupon) |

## 4.5 Akun & Keamanan

| Tabel | Keterangan |
|---|---|
| `admin_users` | `email` UNIQUE, `password` (bcrypt cost 12 dari seed), `name` |
| `password_reset` | `tipe` (`admin` \| `peserta` \| `afiliasi` legacy), `user_id`, `token_hash` UNIQUE (SHA-256), `expires_at` (+60 menit), `used_at` |

## 4.6 Lain-lain

| Tabel | Keterangan |
|---|---|
| `pengaturan` | Key-value konfigurasi (`key` PK, `value` TEXT). Lihat 4.7. |
| `status_join` | Opsi "Status Join Program": `value` UNIQUE, `label`, `warna` (`slate`, `amber`, `sky`, `emerald`, `blue`, `rose`, `violet`, `orange`), `urutan`, `sistem`. Baris `""` dan `join` bersifat sistem (tidak boleh dihapus). Diisi otomatis dengan data bawaan jika kosong. |
| `affiliate`, `referral`, `komisi`, `payout` | **Legacy** — fitur afiliasi sudah dihapus dari aplikasi; tabel dipertahankan demi data historis. Jangan dihapus tanpa persetujuan pemilik. |

## 4.7 Kunci Tabel `pengaturan`

| Kunci | Diatur di | Arti |
|---|---|---|
| `pembayaran_harga` | Admin › Pengaturan | Harga aktivasi (Rp1.000 – Rp100.000.000; default 99.000) |
| `pembayaran_bank_nama` / `_bank_no` / `_bank_atas_nama` | Admin › Pengaturan | Rekening tujuan transfer (juga dipakai AI untuk mencocokkan) |
| `wa_group_korean_bisnis_klub` | Admin › Pengaturan | Link grup WA umum "Korea Bisnis Klub" |
| `wa_group_konsultasi_online` | Admin › Pengaturan | Link grup WA konsultasi |
| `wa_group_jabodetabek`, `wa_group_luar_jabodetabek`, `wa_group_meeting_lanjutan` | — | **Legacy**, hanya dibaca sebagai cadangan |
| `peserta_video_url` | Admin › Video | Video pengarahan wajib (upload / YouTube / Vimeo) |
| `peserta_video_thumb` | Admin › Video | Thumbnail video utama |
| `peserta_video_materi` | Admin › Video | JSON array materi `{judul, deskripsi, url, thumbnail}` (maks. 50) |
| `peserta_arahan` | Admin | Teks arahan di halaman peserta |
| `jadwal_jam` | Admin | Daftar jam default (legacy pemilihan jadwal bebas) |
| `wa_notif_enabled` | Admin › Notifikasi | `"1"` = kirim notifikasi WA ke admin |
| `wa_notif_numbers` | Admin › Notifikasi | Nomor admin penerima (dipisah baris) |
| `wa_pesan_peserta_template` | Admin › Notifikasi | Template WA pendaftaran baru (maks. 2000) |
| `wa_pesan_lunas_template` | Admin › Notifikasi | Template WA pembayaran dikonfirmasi |
| `wa_pesan_habis_template` | Admin › Notifikasi | Template WA batas bayar habis |
| `wa_pesan_peserta` | — | **Legacy** kalimat pembuka lama |
| `email_enabled` | Admin › Email | Aktifkan email |
| `email_smtp_host` / `_port` / `_secure` / `_user` | Admin › Email | Koneksi SMTP |
| `email_smtp_pass` | Admin › Email | Password SMTP **terenkripsi AES-256-GCM** (kunci = SHA-256 dari `AUTH_SECRET`/`NEXTAUTH_SECRET`) |
| `email_from_name` / `email_from_email` | Admin › Email | Identitas pengirim |
| `email_subject` / `email_message` | Admin › Email | Template email pendaftaran |
| `email_pembayaran_subject` / `email_pembayaran_message` | Admin › Email | Template email pembayaran dikonfirmasi (`{nama}`) |

> ⚠️ Karena password SMTP dienkripsi dengan `AUTH_SECRET`, **mengganti secret membuat password SMTP
> tersimpan tidak bisa didekripsi** — admin harus mengisi ulang password SMTP.

## 4.8 Riwayat Migrasi

| Migrasi | Perubahan |
|---|---|
| `20261110044924_init` | Tabel awal `pendaftaran`, `admin_users` |
| `20261117000000_wilayah_dan_pengaturan` | Kolom `wilayah`, tabel `pengaturan` |
| `20261118000000_status_event` | `event_status` |
| `20261119000000_akun_peserta_jadwal` | `password`, `last_login_at` peserta; tabel `jadwal_sesi` |
| `20261120000000_progres_peserta` | `video_selesai_at`, `konsultasi_at` |
| `20261121000000_pembayaran_konsultasi` | Tabel pembayaran |
| `20261122000000_akses_peserta` | `akses_aktif_at` + backfill dari pembayaran terkonfirmasi |
| `20261122000001_konsultasi_lanjutan` | Posisi A–D, `jadwal_slot`, `waitinglist` |
| `20261122000002_email_redaksi` | Update redaksi template email di `pengaturan` |
| `20261123000000_afiliasi` | Tabel afiliasi (kini legacy) |
| `20261123000001_jadwal_langsung_dikonfirmasi` | Status `menunggu` → `dikonfirmasi`, default kolom diubah |
| `20261123000002_harga_aktivasi_29900` | Default `jumlah` = 29.900 (historis) |
| `20261123000003_jadwal_slot_per_kategori` | Kolom `kategori` di `jadwal_slot`, unique diganti `(kategori, tanggal, jam)` |
| `20261124000001_reset_password` | `password_reset` |
| `20261124000002_affiliate_wilayah` | Wilayah afiliasi (legacy) |
| `20261124000003_join_at` | `join_at` |
| `20261126000000_kupon_aktivasi` | `kupon`, `pemakaian_kupon` |
| `20261126000001_akses_manual` | `akses_via`, `akses_catatan` (backfill `pembayaran` untuk yang sudah aktif) |
| `20261126000002_tracking_video` | `video_mulai_at`, `video_terakhir_at`, `video_persen`, `video_posisi_detik` |
| `20261201000000_status_join` | Tabel `status_join` |
| `20261203000000_bayar_99k_kode_batas` | `kode_bayar`, `batas_bayar_at`, `pengingat_bayar_at` (pendaftaran) dan `kode_bayar` (pembayaran) |
| `20261203010000_kode_unik_nominal` | Hapus UNIQUE `kode_bayar`, reset kode lama |
| `20261203020000_kode_unik_dua_digit` | Reset kode lama ke format 2 digit (dibuat ulang saat dibutuhkan) |
| `20261203030000_jenis_kelamin` | `jenis_kelamin` |
| `20261203040000_foto_profil` | `foto_profil` |
| `20261204000000_pendidikan_terakhir` | `pendidikan` |
| `20261214000000_absensi_bp` | `kehadiran`, `alasan_tidak_hadir`, `absen_at` (jadwal_sesi) |
| `20261214010000_follow_up` | `follow_up_status`, `follow_up_catatan`, `follow_up_at` (pendaftaran); tabel `follow_up_log` |

> Deskripsi di atas diringkas dari nama folder migrasi; detail SQL ada di masing-masing
> `prisma/migrations/*/migration.sql`.

## 4.9 Perintah Prisma

```bash
npx prisma generate            # generate client setelah ubah schema
npx prisma migrate dev --name <nama>   # buat migrasi baru (development)
npx prisma migrate deploy      # terapkan migrasi (production)
npx prisma db seed             # buat/perbarui akun admin (ADMIN_EMAIL/ADMIN_PASSWORD)
npx prisma studio              # GUI database
npx prisma validate && npx prisma format
```

⚠️ `npx prisma migrate reset` **menghapus seluruh data** — jangan pernah dijalankan di production.
