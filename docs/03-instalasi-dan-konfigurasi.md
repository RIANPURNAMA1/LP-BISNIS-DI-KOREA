# 03 — Instalasi & Konfigurasi (Development)

## 3.1 Prasyarat

| Perangkat | Versi |
|---|---|
| Node.js | 20 LTS (minimal 18.17 untuk Next.js 14) |
| npm | bawaan Node |
| MySQL / MariaDB | 8.x / 10.x |
| Git | — |
| (Opsional) Akun WhatsApp | untuk menguji gateway notifikasi |
| (Opsional) Akun SMTP | untuk menguji email |
| (Opsional) OpenAI API key | untuk menguji screening AI |

## 3.2 Langkah Setup Lokal

```bash
# 1. Clone & install dependency
git clone <REPO_URL> LP-BISNIS-DI-KOREA
cd LP-BISNIS-DI-KOREA
npm install

# 2. Buat database
mysql -u root -p -e "CREATE DATABASE bisnis_korea CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

# 3. Buat file .env (lihat 3.3)

# 4. Generate Prisma client & jalankan migrasi
npx prisma generate
npx prisma migrate deploy      # atau: npx prisma migrate dev

# 5. Buat akun admin pertama
npx prisma db seed

# 6. Jalankan server development
npm run dev                    # http://localhost:3000
```

Login admin di `http://localhost:3000/login` memakai `ADMIN_EMAIL` / `ADMIN_PASSWORD` dari `.env`.

> Jika `ADMIN_EMAIL`/`ADMIN_PASSWORD` tidak diisi, seed memakai nilai bawaan
> `admin@bisniskorea.com` / `admin123`. **Wajib diganti** di lingkungan apa pun yang bisa diakses publik.
> Seed bersifat *upsert*: menjalankannya lagi akan **mereset password** admin tersebut.

## 3.3 Variabel Lingkungan (`.env`)

File `.env` dan `.env.*` di-`.gitignore`. Buat `.env.example` (tanpa nilai rahasia) bila ingin
membagikan template ke tim.

| Variabel | Wajib | Dipakai oleh | Keterangan |
|---|---|---|---|
| `DATABASE_URL` | ✅ | Prisma | `mysql://USER:PASS@HOST:3306/bisnis_korea` |
| `NEXTAUTH_SECRET` | ✅ | NextAuth (`lib/auth.config.ts`) | Secret penandatangan JWT. Buat dengan `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `AUTH_SECRET` | ✅ (disarankan sama dengan di atas) | `lib/email.ts` | Kunci enkripsi password SMTP (fallback ke `NEXTAUTH_SECRET`). |
| `AUTH_URL` / `NEXTAUTH_URL` | ✅ di production | NextAuth | URL dasar aplikasi, mis. `https://bisnisdikorea.com` |
| `NEXT_PUBLIC_SITE_URL` | ✅ di production | `lib/site.ts` | Canonical URL, sitemap, tautan di WA/email. Default `https://bisnisdikorea.com` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Saat seed | `prisma/seed.js` | Akun admin awal |
| `OPENAI_API_KEY` | Opsional | `lib/ai-screening.ts` | Kosong = screening AI nonaktif, semua bukti diverifikasi manual |
| `OPENAI_SCREENING_MODEL` | Opsional | `lib/ai-screening.ts` | Default `gpt-4o` (harus model vision) |
| `CRON_SECRET` | Opsional | `/api/cron/pengingat-bayar` | Kosong = endpoint mengembalikan 503 (pengingat tetap jalan otomatis di dalam server) |
| `WA_SESSION_DIR` | Opsional | `lib/whatsapp.ts` | Lokasi sesi WhatsApp, default `./.wa-session` |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | Opsional | `app/layout.tsx` | Token verifikasi Google Search Console |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | ❌ | — | Sisa konfigurasi lama (mysql2); tidak dibaca kode saat ini |
| `NEXT_PUBLIC_WA_GROUP_URL` | ❌ | — | Legacy; link grup kini diatur di Admin › Pengaturan |

Contoh `.env` development:

```dotenv
DATABASE_URL="mysql://root:@localhost:3306/bisnis_korea"

NEXTAUTH_SECRET="ganti-dengan-string-acak-32-byte"
AUTH_SECRET="ganti-dengan-string-acak-32-byte"
AUTH_URL="http://localhost:3000"
NEXTAUTH_URL="http://localhost:3000"
NEXT_PUBLIC_SITE_URL="http://localhost:3000"

ADMIN_EMAIL="admin@contoh.com"
ADMIN_PASSWORD="password-kuat-min-12-karakter"

# Opsional
OPENAI_API_KEY=""
CRON_SECRET=""
```

> Variabel `NEXT_PUBLIC_*` dibakar ke bundle saat `npm run build`. Setelah mengubahnya, **build ulang**.

## 3.4 Konfigurasi Setelah Instalasi (via Dashboard Admin)

Setelah login sebagai admin, lengkapi konfigurasi yang disimpan di database:

1. **Pengaturan** (`/admin/pengaturan`) — harga aktivasi, rekening tujuan transfer, link grup WhatsApp.
2. **Email** (`/admin/email`) — SMTP host/port/secure/user/password, nama & email pengirim, template.
   Gunakan tombol uji kirim untuk memastikan koneksi.
3. **Notifikasi** (`/admin/notifikasi`) — scan QR WhatsApp, isi nomor admin penerima, aktifkan
   notifikasi, sesuaikan template pesan peserta.
4. **Video** (`/admin/video`) — unggah/tautkan video pengarahan wajib & materi.
5. **Jadwal** (`/admin/jadwal`) — buka slot konsultasi per kategori A–D.
6. **Kupon** (`/admin/kupon`) — opsional, buat kode aktivasi.

## 3.5 Skrip npm

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server development dengan hot-reload |
| `npm run build` | Build produksi (`.next/`) |
| `npm run start` | Jalankan hasil build (gunakan `PORT=3002` di VPS) |
| `npm run lint` | ESLint bawaan Next.js |

Proyek ini **belum memiliki test otomatis** (unit/e2e). Lihat rekomendasi di
[10-keamanan-dan-catatan-teknis.md](10-keamanan-dan-catatan-teknis.md).

## 3.6 Tips Development

- **WhatsApp di lokal:** sesi tersimpan di `.wa-session/`. Jangan memakai sesi yang sama di lokal dan
  server bersamaan — WhatsApp akan memutus salah satunya.
- **Hot-reload:** state WA, antrian AI, dan timer disimpan di `globalThis` sehingga tidak terduplikasi.
- **Zona waktu:** logika tanggal jadwal menghitung WIB secara manual (`Date.now() + 7 jam`), jadi aman
  walau zona waktu mesin berbeda.
- **Upload file:** pastikan folder `storage/video`, `storage/bukti-bayar`, `storage/foto-profil`,
  `storage/thumbnail` ada dan bisa ditulis.
- **Path alias:** `@/` → root proyek (lihat `tsconfig.json`).
