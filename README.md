# Indonesia-Korea Business Project — Bisnis di Korea

Sistem web untuk program inkubasi bisnis di Korea: landing page, pendaftaran peserta, pembayaran
aktivasi (kode unik + screening AI + kupon), Ruang Member (video wajib, konsultasi A–D, jadwal &
waiting list, PWA), dan dashboard admin dengan notifikasi WhatsApp & email.

**Stack:** Next.js 14 (App Router) · TypeScript · Tailwind · NextAuth v5 · Prisma + MySQL ·
Baileys (WhatsApp) · Nodemailer · OpenAI vision

## Menjalankan Secara Lokal

```bash
npm install
cp .env.example .env          # isi DATABASE_URL, NEXTAUTH_SECRET, dll.
npx prisma generate
npx prisma migrate deploy
npx prisma db seed            # akun admin dari ADMIN_EMAIL / ADMIN_PASSWORD
npm run dev                   # http://localhost:3000
```

## Dokumentasi

Dokumentasi lengkap ada di folder [`docs/`](docs/README.md):

- [Ikhtisar](docs/01-ikhtisar.md) · [Arsitektur](docs/02-arsitektur.md) ·
  [Instalasi & Konfigurasi](docs/03-instalasi-dan-konfigurasi.md) · [Database](docs/04-database.md)
- [Alur Bisnis](docs/05-alur-bisnis.md) · [Referensi API](docs/06-api-reference.md) ·
  [Panduan Admin](docs/07-panduan-admin.md) · [Integrasi](docs/08-integrasi.md)
- [Deployment & Operasional](docs/09-deployment-dan-operasional.md) ·
  [Keamanan & Catatan Teknis](docs/10-keamanan-dan-catatan-teknis.md)

Panduan server rinci: [DEPLOYMENT.md](DEPLOYMENT.md) · Perintah Prisma: [PRISMA_COMMANDS.md](PRISMA_COMMANDS.md)
