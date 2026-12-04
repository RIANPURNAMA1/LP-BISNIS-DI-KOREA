# 02 — Arsitektur Sistem

## 2.1 Gambaran Umum

Aplikasi adalah **monolit Next.js 14 (App Router)**: halaman (React Server/Client Components) dan
API (Route Handlers) berjalan di satu proses Node.js. Tidak ada service terpisah — WhatsApp gateway,
pengingat bayar, dan screening AI berjalan sebagai *background job* di dalam proses yang sama, dimulai
oleh `instrumentation.ts` saat server start.

```mermaid
flowchart LR
    subgraph Client
        B[Browser / PWA]
    end
    subgraph Server["VPS (Nginx → PM2 → Next.js :3002)"]
        MW[middleware.ts<br/>Edge: cek role JWT]
        P[Pages / Layouts<br/>app/**]
        API[Route Handlers<br/>app/api/**]
        LIB[lib/** domain logic]
        JOB[Background jobs<br/>instrumentation.node.ts]
        FS[(storage/<br/>video, bukti, foto, thumbnail)]
        WAS[(.wa-session/)]
    end
    DB[(MySQL)]
    WA[WhatsApp Web<br/>via Baileys]
    SMTP[SMTP Server]
    OAI[OpenAI API]
    WIL[API Wilayah Indonesia]

    B --> MW --> P
    B --> API
    P --> LIB
    API --> LIB
    JOB --> LIB
    LIB --> DB
    LIB --> FS
    LIB --> WA
    WAS --- WA
    LIB --> SMTP
    LIB --> OAI
    API -->|proxy| WIL
```

## 2.2 Struktur Direktori

```
LP-BISNIS-DI-KOREA/
├── app/                      # Next.js App Router
│   ├── page.tsx              # Landing page "/"
│   ├── layout.tsx            # Root layout, metadata, font
│   ├── daftar/               # Formulir pendaftaran
│   ├── login/                # Login tunggal admin & peserta
│   ├── lupa-password/        # Minta tautan reset
│   ├── reset-password/       # Form password baru (token)
│   ├── pembayaran/           # Pembayaran aktivasi (peserta belum aktif)
│   ├── peserta/              # Ruang Member (peserta aktif)
│   ├── admin/                # Dashboard admin (semua menu)
│   ├── seminarcianjur/       # Landing kampanye khusus
│   ├── api/                  # Route Handlers (REST-ish JSON)
│   ├── manifest.ts           # PWA manifest
│   ├── robots.ts, sitemap.ts # SEO
│   └── fonts/, globals.css
├── components/               # Komponen UI bersama (landing, AdminShell, dialog, dsb.)
├── hooks/                    # React hooks (video hero, status join)
├── data/sesi.ts              # Data statis sesi program (landing)
├── lib/                      # Logika domain & integrasi (lihat 2.4)
├── prisma/
│   ├── schema.prisma         # Skema database (sumber kebenaran)
│   ├── migrations/           # Riwayat migrasi SQL
│   └── seed.js / seed.ts     # Seed akun admin
├── public/                   # Aset statis, ikon PWA, service worker sw.js
├── storage/                  # File unggahan (di-.gitignore, hanya .gitkeep)
│   ├── video/   (+ tmp/ untuk upload chunk)
│   ├── bukti-bayar/
│   ├── foto-profil/
│   └── thumbnail/
├── middleware.ts             # Proteksi rute berbasis role (edge)
├── instrumentation.ts        # Hook start server → instrumentation.node.ts
├── next.config.mjs           # Header noindex, external packages Baileys
└── tailwind.config.ts, tsconfig.json, postcss.config.js
```

## 2.3 Lapisan Aplikasi

| Lapisan | Lokasi | Tanggung jawab |
|---|---|---|
| **Routing & proteksi** | `middleware.ts` | Redirect berdasar role di JWT (tanpa DB, jalan di Edge). |
| **Presentasi** | `app/**/page.tsx`, `layout.tsx`, `components/` | Render UI. Layout server `/peserta` mengecek akses dari DB. |
| **API** | `app/api/**/route.ts` | Validasi input (Zod), otorisasi (`lib/guard.ts`), panggil `lib/`. |
| **Domain** | `lib/*.ts` | Aturan bisnis: pembayaran, jadwal, kupon, notifikasi, AI. |
| **Data** | `lib/db.ts` + Prisma | Akses MySQL; singleton PrismaClient. |
| **Penyimpanan file** | `storage/` | File unggahan, disajikan lewat route API (bukan `public/`) agar bisa diproteksi dan tidak perlu rebuild. |

## 2.4 Peta Modul `lib/`

| Modul | Isi |
|---|---|
| `auth.config.ts` | Konfigurasi NextAuth yang aman untuk Edge (callback JWT/session, role). |
| `auth.ts` | NextAuth lengkap: provider `credentials` (admin→peserta) & `peserta` (auto-login setelah daftar), pembatas gagal login. |
| `guard.ts` | `requireAdmin()`, `requirePeserta()`, `requirePesertaAktif()` (cek `aksesAktifAt` ke DB tiap request). |
| `db.ts` | Singleton `PrismaClient`. |
| `validations.ts` | Skema Zod: pendaftaran, login, query list, password, jadwal, slot, posisi konsultasi, waiting list. |
| `pembayaran-konstanta.ts` | Konstanta aman-client: harga default, batas 24 jam, regex kode unik, daftar bank/e-wallet, `nominalBayar()`. |
| `pembayaran.ts` | `generateKodeBayar()`, `pastikanKodeBayar()`, `batasBayarDari()`, `getHarga()`, `getRekening()`. |
| `pembayaran-verifikasi.ts` | `verifikasiPembayaran()` — satu jalur verifikasi (admin & AI) dalam transaksi + notifikasi. |
| `ai-screening.ts` | Antrian screening bukti via OpenAI, penyapu berkala, status antrian untuk admin. |
| `pengingat-bayar.ts` | Job tiap menit: kirim pengingat sekali saat batas bayar lewat. |
| `kupon.ts` | Normalisasi & generate kode kupon, pembatas tebakan kupon. |
| `jadwal.ts` | Konten peserta (video, arahan), validasi URL video, slot & kursi, utilitas tanggal WIB. |
| `jadwal-peserta.ts` | `pesanKursi()`, `pilihJadwalOtomatis()`, `daftarWaitinglist()`, notifikasi jadwal. |
| `jadwal-format.ts` | Format tanggal/jam Indonesia, label status jadwal. |
| `video-materi.ts` | Daftar video materi (JSON di `pengaturan`), deteksi YouTube/Vimeo/upload, thumbnail otomatis. |
| `video-tracking.ts` / `video-tracking-query.ts` | Status tonton (belum/proses/selesai), query laporan tracking. |
| `whatsapp.ts` | Koneksi Baileys singleton, QR, watchdog, kirim teks, normalisasi nomor. |
| `wa-notif.ts` | Notifikasi WA ke admin & peserta, pengaturan notifikasi. |
| `wa-template.ts` | Template pesan WA peserta + variabel `{nama}`, `{nominal}`, dst. |
| `email.ts` | Pengaturan SMTP (password terenkripsi AES-256-GCM), template, semua email notifikasi. |
| `password-reset.ts` | Token reset (hash SHA-256, 60 menit), rate-limit 3/15 menit. |
| `batas-percobaan.ts` | Pembatas percobaan gagal generik in-memory (5 kali / 15 menit). |
| `grup.ts` | Link grup WhatsApp (umum & konsultasi) dari `pengaturan`. |
| `posisi.ts` | Label opsi posisi konsultasi A–D. |
| `event.ts` / `statusJoin.ts` | Opsi "Status Join Program" (bawaan + CRUD tabel `status_join`). |
| `foto-profil.ts` / `avatar.ts` | Validasi & penyimpanan foto profil (deteksi magic bytes, maks. 2 MB). |
| `site.ts` | Konstanta situs: URL, judul, deskripsi, keyword SEO, FAQ. |
| `types.ts` | Tipe lama (`ApiResponse`, dsb.). |
| `schema.sql` | **Legacy** — skema SQL awal sebelum Prisma; tidak dipakai lagi. |

## 2.5 Autentikasi & Otorisasi

```mermaid
sequenceDiagram
    participant U as User
    participant L as /login (client)
    participant NA as NextAuth (lib/auth.ts)
    participant DB as MySQL
    U->>L: email + password
    L->>NA: signIn("credentials")
    NA->>DB: cari admin_users by email
    alt cocok admin (bcrypt)
        NA-->>L: JWT {role: admin}
    else
        NA->>DB: cari pendaftaran by email
        alt cocok peserta
            NA->>DB: update lastLoginAt
            NA-->>L: JWT {role: peserta, aksesAktif}
        else gagal
            NA-->>L: null (catat gagal, 5x → kunci 15 menit)
        end
    end
    L->>U: redirect /admin | /peserta | /pembayaran
```

**Tiga lapis pengamanan:**

1. **Middleware (Edge)** — `middleware.ts` membaca `role` di JWT:
   - Belum login → `/admin/**`, `/peserta/**`, `/pembayaran/**` diarahkan ke `/login?callbackUrl=...`.
   - Sudah login & membuka `/login` atau `/admin/login` → diarahkan ke beranda role (`/admin` / `/peserta`).
   - Role salah area → diarahkan ke beranda role-nya. `/pembayaran` khusus peserta.
   - `/afiliasi/**` (fitur lama yang dihapus) → `/`.
   - Token dengan role yang tidak dikenal dianggap belum login.
2. **Layout server** `/peserta` — mengecek `aksesAktifAt` langsung dari DB (peserta belum aktif tidak
   bisa masuk meski JWT valid).
3. **Guard di API** — setiap route sensitif memanggil `requireAdmin()` / `requirePeserta()` /
   `requirePesertaAktif()`. `requirePesertaAktif()` membaca DB tiap request karena klaim di JWT bisa basi.

**Sesi:** strategi JWT (cookie), secret `NEXTAUTH_SECRET`, `trustHost: true`. Admin bisa memperbarui
nama/email di token lewat `useSession().update()`.

## 2.6 Background Jobs

Didaftarkan sekali di `instrumentation.node.ts` saat proses Node start (runtime `nodejs` saja):

| Job | Interval | Fungsi |
|---|---|---|
| Pemulihan WhatsApp | Saat start | Jika `.wa-session/creds.json` sudah tertaut → `startWhatsApp()`. |
| WA watchdog | 30 detik | Sambung ulang jika koneksi mati / websocket "zombie". |
| Pengingat bayar | 60 detik (pertama 20 dtk) | `jalankanPengingatBayar()` — maks. 200 kandidat per putaran, klaim atomik via `pengingatBayarAt`. |
| Penyapu screening AI | 60 detik (pertama 15 dtk) | Masukkan bukti `menunggu` (≥ 30 dtk) yang belum diperiksa ke antrian AI (maks. 10 per putaran). |
| Handler `unhandledRejection` | — | Mencatat error library WA agar server tidak mati. |

State job disimpan di `globalThis` (`__waState`, `__pengingatBayarTimer`, `__aiAntrian`, dst.) agar
tidak terduplikasi saat hot-reload atau ketika modul dimuat dua kali.

> **Konsekuensi desain:** karena sesi WhatsApp, antrian AI, dan pembatas percobaan disimpan di memori
> proses, aplikasi **harus berjalan sebagai satu instance** (PM2 `fork`, `instances: 1`). Menjalankan
> cluster akan menyebabkan sesi WA bentrok dan rate-limit tidak konsisten.

## 2.7 Penyimpanan & Penyajian File

| Jenis | Folder | Disajikan lewat | Batas |
|---|---|---|---|
| Video pengarahan/materi | `storage/video/` (`tmp/` untuk chunk) | `GET /api/video/[name]` (mendukung streaming) | 200 MB; > 20 MB diunggah per potongan 5 MB |
| Thumbnail video | `storage/thumbnail/` | `GET /api/thumbnail/[name]` | — |
| Bukti transfer | `storage/bukti-bayar/` | `GET /api/bukti-bayar/[name]` (harus login) | 5 MB, JPG/PNG/WebP |
| Foto profil | `storage/foto-profil/` | `GET /api/foto-profil/[name]` | 2 MB, JPG/PNG/WebP (cek magic bytes) |

Nama file divalidasi dengan regex ketat (mis. `BUKTI_NAME_RE`) untuk mencegah *path traversal*.
Folder `storage/*` di-`.gitignore` — **wajib dibackup terpisah** dari repository.

## 2.8 Konfigurasi Dinamis (Tabel `pengaturan`)

Sebagian besar konfigurasi bisnis tidak ada di `.env`, melainkan di tabel key-value `pengaturan` agar
bisa diubah admin tanpa deploy. Daftar lengkap kunci ada di [04-database.md](04-database.md#47-kunci-tabel-pengaturan).

## 2.9 Keputusan Desain Penting

| Keputusan | Alasan |
|---|---|
| Login tunggal admin+peserta | UX sederhana; role ditentukan server. |
| Gerbang akses = `aksesAktifAt` (bukan status pembayaran) | Akses bisa berasal dari pembayaran, kupon, atau manual (`aksesVia`). |
| AI hanya mengekstrak data, keputusan di kode | Mencegah prompt-injection / halusinasi menyetujui pembayaran. |
| Kode unik nominal 2 digit | Mencocokkan transfer tanpa payment gateway. |
| Kursi jadwal dikunci `slotKey` UNIQUE | Mencegah *race condition* dua peserta mengambil kursi yang sama. |
| File di `storage/` + route API | Bisa diproteksi auth, tidak butuh rebuild setelah upload. |
| Fitur afiliasi dihapus, tabel dipertahankan | Data historis tidak hilang (`affiliate`, `referral`, `komisi`, `payout`). |
