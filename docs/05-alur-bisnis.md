# 05 — Alur Bisnis & Halaman

Bab ini menjelaskan alur end-to-end dari sisi pengguna beserta aturan yang menguncinya di kode.

## 5.1 Peta Halaman

| URL | Akses | Fungsi |
|---|---|---|
| `/` | Publik | Landing page |
| `/seminarcianjur` | Publik | Landing kampanye Seminar Bisnis Cianjur |
| `/daftar` | Publik | Formulir pendaftaran 3 langkah |
| `/login` | Publik (yang sudah login dialihkan) | Login tunggal admin & peserta |
| `/admin/login` | — | Redirect ke `/login` (kompatibilitas) |
| `/lupa-password` | Publik | Minta tautan reset |
| `/reset-password?token=` | Publik | Atur password baru |
| `/pembayaran` | Peserta | Halaman aktivasi mandiri (transfer / kupon) |
| `/peserta` | Peserta | Ruang Member (konten terkunci sampai aktif) |
| `/peserta/konsultasi` | — | Redirect ke `/peserta` (checkout lama dihapus) |
| `/admin/**` | Admin | Dashboard (lihat [07-panduan-admin.md](07-panduan-admin.md)) |
| `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest` | Publik | SEO & PWA |

## 5.2 Perjalanan Peserta (Ringkas)

```mermaid
flowchart TD
    A[Landing /] -->|DAFTAR SEKARANG| B[/daftar 3 langkah/]
    B -->|POST /api/pendaftaran| C[Akun dibuat<br/>kode unik + batas 24 jam<br/>WA + email terkirim]
    C -->|auto-login| D[/peserta<br/>terkunci/]
    D --> E{Aktivasi}
    E -->|Transfer + upload bukti| F[Menunggu verifikasi]
    F -->|AI cocok / admin konfirmasi| G[Akses aktif]
    F -->|Admin tolak + alasan| E
    E -->|Kupon valid| G
    E -->|Admin aktifkan manual| G
    E -->|24 jam lewat| H[Form bayar terkunci<br/>pengingat WA+email sekali<br/>hubungi admin]
    G --> I[Gabung grup WA]
    G --> J[Tonton video pengarahan wajib]
    J --> K[Video lanjutan terbuka]
    J --> L[Konfirmasi posisi A–D]
    L --> M{Slot kategori tersedia?}
    M -->|ya| N[Jadwal dikonfirmasi]
    M -->|penuh / belum ada| O[Waiting list]
```

## 5.3 Pendaftaran (`/daftar`)

Komponen `components/DaftarPage.tsx`, formulir **3 langkah**:

**Langkah 1 — Data Diri:** nama, jenis kelamin, pendidikan terakhir, domisili (Indonesia: provinsi &
kabupaten/kota dari wilayah.id; luar negeri: negara, provinsi/state, kota + kode negara WhatsApp),
WhatsApp, email (cek duplikat *live*, debounce 400 ms), password + ulangi password (8–72).

**Langkah 2 — Profil Bisnis:** status (Karyawan / Pelajar atau mahasiswa / Pengusaha / tulis sendiri),
kesiapan bisnis (sudah punya ide / sudah menjalankan / belum punya), pendapatan (opsional), cerita (opsional).

**Langkah 3 — Tujuan:** tujuan (minimal satu, bisa tulis sendiri), sumber info (opsional), persetujuan
penggunaan data.

**Pemetaan data:**
- Luar negeri → `provinsi = "Luar Negeri"`, `kabupaten = negara`, `kecamatan = state`, `desa = kota`,
  `whatsapp = "+{kode} {nomor}"`.
- `wilayah` = `luar_negeri`, atau `jabodetabek` bila kode kabupaten termasuk wilayah Jabodetabek
  (31.01, 31.71–31.75, 32.01, 32.16, 32.71, 32.75, 32.76, 36.03, 36.71, 36.74), selain itu `luar_jabodetabek`.

**Setelah sukses:** `signIn("peserta")` otomatis → layar "Pendaftaran berhasil!" → 2,5 detik kemudian ke `/peserta`.

**Di server** (`POST /api/pendaftaran`): password di-hash bcrypt, `kodeBayar` dipilih acak dari kode
01–99 yang tidak sedang dipakai peserta lain yang belum aktif, `batasBayarAt = now + 24 jam`, lalu
notifikasi WA admin, email pendaftaran, dan WA peserta berisi nominal & link pembayaran.

## 5.4 Login & Pemulihan Akun

- **`/login`**: `signIn("credentials")` → cek sesi → admin ke `/admin`, peserta ke `/peserta`.
  `callbackUrl` hanya dihormati bila diawali beranda role tersebut dan (admin atau peserta aktif).
- **Lupa password**: `/lupa-password` → email tautan (60 menit) → `/reset-password?token=` → password baru.
  Respons selalu sama walau email tidak terdaftar.
- **Admin** juga dapat mereset password peserta (password acak 10 karakter, ditampilkan sekali).

## 5.5 Aktivasi Akun (Pembayaran)

UI inti: `app/pembayaran/FormAktivasi.tsx`, tampil di `/pembayaran` dan sebagai popup dari kartu
aktivasi di `/peserta`.

### Nominal & Batas Waktu
```
nominal = harga (pengaturan, default 99.000) + Number(kodeBayar)
contoh  = 99.000 + 07 = Rp99.007
batas   = waktu daftar + 24 jam (hitung mundur HH:MM:SS)
```
Data lama tanpa `batasBayarAt` tidak memiliki batas waktu. Lewat batas → bagian transfer & upload
disembunyikan dengan pesan *"Batas 24 jam untuk aktivasi akun sudah habis. Silakan hubungi admin"*.

### Status Pembayaran

```mermaid
stateDiagram-v2
    [*] --> BelumBayar
    BelumBayar --> Menunggu: upload bukti
    Menunggu --> Dikonfirmasi: AI cocok / admin konfirmasi
    Menunggu --> Ditolak: admin tolak (alasan wajib)
    Menunggu --> Ditolak: kupon dipakai / aktivasi manual (otomatis)
    Ditolak --> Menunggu: upload ulang bukti
    Dikonfirmasi --> [*]: akses aktif
```

| Status terakhir | Tampilan |
|---|---|
| Tidak ada / `ditolak` | Kupon + (bila belum lewat batas) Langkah 1 rekening tujuan & nominal (tombol salin) dan Langkah 2 form upload. Jika ditolak, tampil catatan admin dan tombol "Unggah Ulang Bukti". |
| `menunggu` | Kartu "Menunggu verifikasi admin", tombol cek status, form kupon. Halaman `/peserta` me-*refresh* tiap 30 detik. |
| `dikonfirmasi` | "Pembayaran dikonfirmasi" → ke `/peserta`. |

### Jalur Aktivasi

| Jalur | Siapa | `aksesVia` | Efek samping |
|---|---|---|---|
| Transfer + verifikasi | Admin atau AI | `pembayaran` | Email + WA "lunas" |
| Kupon | Peserta | `kupon` (`aksesCatatan` = kode) | Pembayaran `menunggu` ditolak otomatis |
| Manual | Admin | `manual` | Email "akses diaktifkan", pembayaran `menunggu` ditolak otomatis |

Semua jalur menyetel `aksesAktifAt` dan `konsultasiAt`. Admin dapat **mencabut** akses (progres peserta tetap tersimpan).

### Pengingat Batas Bayar
Job tiap menit mencari peserta belum aktif, `batasBayarAt ≤ now`, belum pernah diingatkan, dan tidak
punya pembayaran `menunggu`/`dikonfirmasi` → klaim atomik `pengingatBayarAt` → kirim email & WA
(template "habis"). Setiap peserta hanya diingatkan **sekali**.

## 5.6 Ruang Member (`/peserta`)

Layout server memastikan role peserta; halaman menghitung status dari DB:

| Variabel | Definisi |
|---|---|
| `aksesAktif` | `aksesAktifAt != null` |
| `menungguVerifikasi` | belum aktif & pembayaran terakhir `menunggu` → kartu `StatusVerifikasi` |
| `perluBayar` | belum aktif & bukan menunggu → `KartuAktivasi` (tombol buka form aktivasi) |
| `videoSelesai` | `videoSelesaiAt != null` |
| `konsultasiSelesai` | `konsultasiAt != null` **dan** `posisiKonsultasi != null` |
| `jadwalSelesai` | ada jadwal aktif **atau** ada baris waiting list |

Tampilan **mobile** bergaya aplikasi (tab Beranda, Video, Konsultasi, Grup, Profil + kartu "Langkah
berikutnya"); **desktop** berupa *stepper* vertikal + sidebar. Progres ditampilkan "x/3 selesai".

### Langkah 1 — Gabung Grup Korea Bisnis Klub
Terkunci bila belum aktif; selain itu tombol "Gabung grup" (link dari Pengaturan) atau
"Link akan dibagikan admin".

### Langkah 2 — Video Pengarahan Wajib (`VideoWajib.tsx`)
- Sumber: YouTube, Vimeo, atau file unggahan.
- **Anti-lompat:** maju > 2 detik melewati titik terjauh yang ditonton dikembalikan.
- **Anti-percepat:** kecepatan selain 1× direset.
- Kontrol kustom, mode layar penuh (coba kunci landscape).
- **Heartbeat** tiap 20 detik saat diputar, saat jeda, dan `sendBeacon` saat halaman ditutup.
- Selesai → `POST /api/peserta/progres {aksi:"video"}` → membuka langkah konsultasi & video lanjutan.

**Video lanjutan** (`VideoMateri.tsx`) terbuka setelah video wajib selesai; bebas maju/percepat,
navigasi Prev/Next, penanda "dibuka" disimpan di `localStorage` (`materi-dibuka`).

### Langkah 3 — Konsultasi Lanjutan
1. **Konfirmasi posisi** (popup): tinjau data diri, pilih salah satu:
   - **A** — Modal di atas 2M & punya ide bisnis di Korea
   - **B** — Modal 100jt–1M & minat Indonesia-Korea Business Project
   - **C** — Modal 50–100jt, minat I-K Business Project *fulltime*
   - **D** — Modal 50–100jt, I-K Business Project + kerja *part-time* di Korea (**wajib ijazah S1**)
2. **Pilih jadwal** (`JadwalSesi.tsx`): slot dikelompokkan per tanggal sesuai kategori peserta,
   menampilkan sisa kuota. Slot penuh → tombol masuk waiting list. Tanpa slot → "Admin belum menetapkan
   jadwal" + tombol waiting list.
3. Jadwal langsung **dikonfirmasi** (tanpa verifikasi admin); peserta dapat "Batalkan & pilih ulang".
4. Popup "Selamat!" (jadwal) atau "Jadwal sudah penuh" (waiting list). Admin menerima WA, peserta email.

### Profil & Lainnya
- Foto profil (≤ 2 MB) atau avatar bawaan sesuai jenis kelamin / inisial.
- Ubah nama, WhatsApp, password (email tidak bisa diubah peserta).
- Mode gelap/terang (cookie `peserta-tema`, dibaca server agar tidak berkedip).
- Banner **Install aplikasi** (PWA): Chrome/Android memakai `beforeinstallprompt`; iOS menampilkan
  petunjuk "Bagikan → Tambah ke Layar Utama". Bisa ditutup (`localStorage peserta-install-ditutup`).

## 5.7 PWA

- `app/manifest.ts`: `start_url` & `id` = `/peserta`, `display: standalone`, warna tema `#0c2342`,
  ikon 192/512/maskable.
- `public/sw.js`: service worker minimal (`skipWaiting`, `clients.claim`, handler `fetch` kosong) —
  **tanpa cache/offline**, hanya agar aplikasi bisa di-*install*. Didaftarkan dari halaman `/peserta`.

## 5.8 Landing Page

Urutan seksi di `app/page.tsx`:

1. `Navbar` — tetap di atas, berubah navy setelah scroll, tombol "Login Member".
2. `Hero` — "Ingin Punya Bisnis di Korea?", video latar dengan parallax (menghormati *reduced motion*), CTA ke `/daftar`.
3. `bangunkeinginan` — "Masih Sedikit Orang Indonesia Berbisnis di Korea!".
4. `why` — 6 layanan: Business Opportunity, Mentoring, Startup Development, Incubation, Establishment, Visa Guidance.
5. `Kg` — profil mentor + `DokumentasiKegiatan` (galeri 8 foto, filter Startup/Seminar, lightbox).
6. `BonusGaransi` — bonus peserta & komitmen pendampingan (disclaimer: visa & keberhasilan bisnis tidak dijamin).
7. `Cta` — "JOIN SEKARANG" ke `/daftar`.
8. `Footer`.

`Testimoni` dan `Faq` saat ini dikomentari (tidak tampil), tetapi JSON-LD FAQPage tetap dipancarkan.
Komponen `Jumbotron`, `Schedule`, `WebsiteIntro` dan `data/sesi.ts` tidak dipakai halaman mana pun.

**`/seminarcianjur`**: halaman kampanye seminar gratis (Rabu, 11 November 2026, Bumi Marhamah Cianjur)
dengan profil dua mentor dan CTA *sticky* ke `/daftar` (sumber Cianjur tidak ditandai khusus).
