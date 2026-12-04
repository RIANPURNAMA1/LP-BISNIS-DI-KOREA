# 01 — Ikhtisar Sistem

## 1.1 Latar Belakang

**Indonesia-Korea Business Project** (domain produksi: `bisnisdikorea.com`) adalah sistem web untuk
program inkubasi & pengembangan bisnis di Korea. Sistem ini menggabungkan:

1. **Landing page publik** — memperkenalkan program, membangun minat, dan mengarahkan ke pendaftaran.
2. **Sistem pendaftaran** — formulir calon peserta yang sekaligus membuat akun login.
3. **Pembayaran aktivasi akun** — transfer bank dengan *kode unik nominal*, unggah bukti, verifikasi
   oleh admin atau otomatis oleh AI (OpenAI vision), alternatif aktivasi via kupon.
4. **Ruang Member (area peserta)** — video pengarahan wajib, materi video tambahan, konfirmasi
   posisi konsultasi (A–D), pemilihan jadwal konsultasi lanjutan, *waiting list*, profil, PWA.
5. **Dashboard admin** — kelola pendaftar, verifikasi pembayaran, jadwal & kuota, kupon, video,
   tracking tonton video, notifikasi WhatsApp, email SMTP, dan pengaturan situs.
6. **Notifikasi otomatis** — WhatsApp (gateway Baileys, tanpa API berbayar) dan email (SMTP).

## 1.2 Aktor / Peran Pengguna

| Peran | Cara masuk | Hak akses |
|---|---|---|
| **Pengunjung** | Tanpa login | Landing page `/`, halaman seminar `/seminarcianjur`, formulir `/daftar`, lupa/reset password |
| **Peserta (belum aktif)** | Login di `/login` | Hanya halaman `/pembayaran` (bayar aktivasi / pakai kupon) |
| **Peserta (aktif)** | Login di `/login`, `aksesAktifAt` terisi | Ruang Member `/peserta` |
| **Admin** | Login di `/login` (form yang sama) | Seluruh `/admin/**` dan `/api/admin/**` |
| **Sistem / Cron** | Header `Authorization: Bearer <CRON_SECRET>` | `POST /api/cron/pengingat-bayar` |

> Admin dan peserta memakai **satu form login**. Server mencoba mencocokkan email ke tabel
> `admin_users` lebih dulu, lalu ke `pendaftaran`.

## 1.3 Fitur Utama

### Publik
- Landing page bertema program bisnis Korea (hero video, peluang, 6 layanan, profil mentor, dokumentasi
  kegiatan, bonus & komitmen pendampingan, CTA).
- Halaman kampanye khusus `/seminarcianjur`.
- SEO: `robots.txt`, `sitemap.xml`, metadata, JSON-LD FAQ, verifikasi Google Search Console.

### Pendaftaran & Akun
- Formulir multi-field tervalidasi Zod (nama, jenis kelamin, pendidikan, WhatsApp, email, domisili,
  status, kesiapan bisnis, tujuan, sumber info, wilayah, password).
- Cek email duplikat, data wilayah Indonesia via proxy API.
- Auto-login setelah daftar; kode unik bayar & batas bayar 24 jam dibuat saat itu juga.
- Lupa password / reset password via email (token hash SHA-256, berlaku 60 menit).

### Pembayaran Aktivasi
- Harga dinamis (default Rp99.000, diatur admin) + **kode unik 2 digit** (01–99) → mis. Rp99.007.
- Batas bayar **24 jam** sejak daftar; pengingat otomatis sekali saat batas lewat (WA + email).
- Upload bukti transfer (JPG/PNG/WebP, maks. 5 MB).
- **Screening AI**: bukti disetujui otomatis hanya jika gambar valid (keyakinan ≥ 0.9), nominal persis,
  dan rekening tujuan cocok. Selain itu tetap menunggu admin.
- **Kupon aktivasi**: kode dengan kuota & tanggal kedaluwarsa, membuka akses tanpa transfer.
- Aktivasi manual oleh admin.

### Ruang Member
- Video pengarahan wajib dengan *tracking* (heartbeat posisi & persentase tonton).
- Materi video tambahan (hingga 50 item; upload, YouTube, atau Vimeo).
- Konfirmasi posisi konsultasi A–D (opsi D wajib ijazah S1).
- Jadwal konsultasi lanjutan per kategori, kuota per slot (default 5), pemilihan otomatis/manual.
- Waiting list otomatis saat slot penuh.
- Foto profil, mode gelap/terang, PWA (dapat di-*install*).

### Admin
- Statistik pendaftar, daftar & detail pendaftar, ekspor (CSV/Excel), generate akun massal (PDF), kelola akses & password.
- Verifikasi pembayaran (+ panel antrian AI), hitungan pembayaran menunggu.
- Slot jadwal per kategori & tanggal, kelola peserta per slot, waiting list.
- CRUD kupon, CRUD "Status Join Program".
- Upload video (chunked 5 MB untuk file besar), thumbnail, daftar materi.
- Tracking tonton video + ekspor.
- Koneksi WhatsApp (scan QR), nomor penerima notifikasi admin, template pesan peserta.
- Pengaturan SMTP & template email, rekening tujuan, harga aktivasi, link grup WhatsApp.
- Profil admin (nama, email, password).

## 1.4 Tumpukan Teknologi (Tech Stack)

| Lapisan | Teknologi | Versi (package.json) |
|---|---|---|
| Framework | Next.js (App Router) | 14.2.15 |
| UI | React, Tailwind CSS, Flowbite, lucide-react | 18.3 / 3.4 / 2.5.2 |
| Bahasa | TypeScript | 5 |
| Autentikasi | Auth.js / NextAuth v5 (Credentials, JWT) | 5.0.0-beta.32 |
| ORM | Prisma Client | 6.19 |
| Database | MySQL / MariaDB | — |
| Validasi | Zod | 4.x |
| Hash password | bcryptjs | 3.x |
| WhatsApp | @whiskeysockets/baileys (+ pino, qrcode) | 7.0.0-rc14 |
| Email | Nodemailer (SMTP) | 8.x |
| AI | OpenAI Chat Completions (vision), default `gpt-4o` | via `fetch` |
| Ekspor | ExcelJS, jsPDF + jspdf-autotable | — |
| Runtime produksi | Node.js 20, PM2 (fork, 1 instance), Nginx, Certbot | — |

## 1.5 Glosarium

| Istilah | Arti |
|---|---|
| **Pendaftaran / Peserta** | Satu baris di tabel `pendaftaran`; sekaligus akun login peserta. |
| **Aktivasi / Akses aktif** | Kolom `aksesAktifAt` terisi → peserta boleh masuk `/peserta`. |
| **Kode bayar / kode unik** | Angka 01–99 yang ditambahkan ke harga agar transfer mudah dicocokkan. |
| **Batas bayar** | `batasBayarAt` = waktu daftar + 24 jam. |
| **Posisi konsultasi** | Kategori A–D yang dipilih peserta; menentukan slot jadwal yang tersedia. |
| **Slot** | Kombinasi kategori + tanggal + jam yang dibuka admin (`jadwal_slot`) dengan kuota. |
| **Kursi** | Satu tempat dalam slot; dikunci oleh `slotKey` unik di `jadwal_sesi`. |
| **Waiting list** | Antrean peserta saat semua slot kategorinya penuh. |
| **Status Join** | Label status keikutsertaan program yang dikelola admin (mis. webinar, seminar, join). |
| **Pengaturan** | Tabel key-value untuk konfigurasi yang bisa diubah dari dashboard. |
| **WIB** | Seluruh tanggal/jam jadwal disimpan & dihitung dalam zona Asia/Jakarta (UTC+7). |
