# Dokumentasi Teknis — Indonesia-Korea Business Project

Dokumentasi lengkap sistem **Bisnis di Korea** (landing page, pendaftaran, pembayaran aktivasi,
Ruang Member, dan dashboard admin).

| # | Dokumen | Untuk siapa | Isi |
|---|---|---|---|
| 01 | [Ikhtisar Sistem](01-ikhtisar.md) | Semua | Tujuan, aktor, fitur, tech stack, glosarium |
| 02 | [Arsitektur](02-arsitektur.md) | Developer | Struktur folder, lapisan, modul `lib/`, auth, background job, storage |
| 03 | [Instalasi & Konfigurasi](03-instalasi-dan-konfigurasi.md) | Developer | Setup lokal, variabel `.env`, konfigurasi awal |
| 04 | [Database](04-database.md) | Developer | ERD, kamus data, status, kunci `pengaturan`, migrasi |
| 05 | [Alur Bisnis & Halaman](05-alur-bisnis.md) | Developer, PM | Perjalanan peserta, aktivasi, Ruang Member, PWA, landing |
| 06 | [Referensi API](06-api-reference.md) | Developer | Semua endpoint, auth, input/output |
| 07 | [Panduan Admin](07-panduan-admin.md) | Admin/operator | Cara memakai setiap menu dashboard + SOP |
| 08 | [Integrasi & Notifikasi](08-integrasi.md) | Developer | WhatsApp (Baileys), Email SMTP, OpenAI, wilayah.id |
| 09 | [Deployment & Operasional](09-deployment-dan-operasional.md) | DevOps | VPS, PM2, Nginx, backup, monitoring, troubleshooting |
| 10 | [Keamanan & Catatan Teknis](10-keamanan-dan-catatan-teknis.md) | Developer, pemilik | Kontrol keamanan, temuan, utang teknis, roadmap |

## Mulai Cepat

```bash
npm install
cp .env.example .env        # atau buat manual, lihat bab 03
npx prisma generate && npx prisma migrate deploy && npx prisma db seed
npm run dev                 # http://localhost:3000
```

## Konvensi Dokumen
- Bahasa Indonesia, mengikuti istilah yang dipakai di kode (`pendaftaran`, `peserta`, `pengaturan`, …).
- Diagram memakai **Mermaid** (dirender otomatis di GitHub/GitLab/VS Code).
- Waktu & jadwal dalam **WIB** kecuali disebut lain.
- Dokumen ini disusun dari kode pada commit `c86e4ad` (4 Desember 2026). Perbarui bab terkait setiap
  kali ada perubahan skema, endpoint, atau alur.
