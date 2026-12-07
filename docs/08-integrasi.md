# 08 — Integrasi Eksternal & Notifikasi

## 8.1 WhatsApp Gateway (Baileys)

**Modul:** `lib/whatsapp.ts`, `lib/wa-notif.ts`, `lib/wa-template.ts` · **UI:** `/admin/notifikasi` ·
**API:** `/api/admin/whatsapp`

Menggunakan library tidak resmi `@whiskeysockets/baileys` yang meniru WhatsApp Web — tanpa biaya API,
tetapi memakai nomor WhatsApp biasa yang di-*link* lewat scan QR.

### Siklus Koneksi

```mermaid
stateDiagram-v2
    [*] --> disconnected
    disconnected --> connecting: startWhatsApp()
    connecting --> qr: belum pernah login
    qr --> connected: admin scan QR
    connecting --> connected: sesi tersimpan valid
    connected --> connecting: koneksi putus (auto-retry / watchdog 30 dtk)
    connected --> disconnected: admin klik "Putuskan" (sesi dihapus)
```

- **Singleton** per proses di `globalThis.__waState`.
- **Sesi** di `WA_SESSION_DIR` (default `.wa-session/`), dengan cadangan `creds.bak.json` yang dipakai
  memulihkan `creds.json` bila rusak (mis. server mati saat menulis).
- **Versi protokol** diambil dari WhatsApp Web live (`fetchLatestWaWebVersion`), fallback ke versi Baileys.
- **Keep-alive** 25 detik; watchdog 30 detik mendeteksi websocket "zombie".
- **Pengiriman** berurutan dengan jeda 800 ms antar penerima (mengurangi risiko dianggap spam).
- **Normalisasi nomor:** `0812…` → `62812…`, `00…` → dibuang prefiks; nomor < 8 atau > 15 digit diabaikan.

### Daftar Notifikasi WhatsApp

| Fungsi | Penerima | Pemicu | Syarat |
|---|---|---|---|
| `notifyPendaftaranBaru` | Nomor admin | Pendaftar baru | `wa_notif_enabled = 1` & ada nomor |
| `notifyPembayaranMasuk` | Nomor admin | Peserta upload bukti | idem |
| `notifyJadwalBaru` | Nomor admin | Peserta mendapat jadwal | idem |
| `notifyWaitinglistBaru` | Nomor admin | Peserta masuk waiting list | idem |
| `notifyPesertaWa` | Peserta | Selesai mendaftar (nominal, kode unik, batas bayar, link `/pembayaran`) | WA `connected` |
| `notifyPesertaWaLunas` | Peserta | Pembayaran dikonfirmasi (admin/AI) | WA `connected` |
| `notifyPesertaWaBatasHabis` | Peserta | Batas bayar 24 jam lewat tanpa bukti | WA `connected` |

> Notifikasi ke **peserta** tidak bergantung pada saklar `wa_notif_enabled` — cukup WA terhubung.
> Semua fungsi notifikasi **tidak pernah melempar error** (hanya dicatat di log) agar proses utama
> (daftar, bayar) tidak ikut gagal.

### Template Pesan Peserta

Diedit di `/admin/notifikasi` (maks. 2000 karakter). Variabel:

| Jenis | Variabel |
|---|---|
| Pendaftaran baru | `{nama}` `{harga}` `{nominal}` `{kode}` `{batas}` `{link}` |
| Pembayaran dikonfirmasi | `{nama}` `{link}` |
| Waktu bayar habis | `{nama}` `{nominal}` |

Baris yang berisi variabel tanpa nilai otomatis dibuang (mis. `{batas}` untuk data lama tanpa batas bayar).

### Batasan & Risiko
- Hanya **satu proses** boleh memegang sesi (jalankan PM2 `fork`, 1 instance).
- Nomor bisa diblokir WhatsApp bila mengirim massal — gunakan nomor khusus bisnis.
- Library tidak resmi: pembaruan protokol WhatsApp bisa memerlukan update Baileys.

## 8.2 Email (SMTP via Nodemailer)

**Modul:** `lib/email.ts` · **UI:** `/admin/email` · **API:** `/api/admin/email`

- Konfigurasi SMTP disimpan di tabel `pengaturan`; password dienkripsi **AES-256-GCM**
  (kunci = SHA-256 dari `AUTH_SECRET` atau `NEXTAUTH_SECRET`). Password tidak pernah dikirim ke browser
  (`hasPassword` saja).
- Email dikirim sebagai HTML + teks, dengan `Message-ID` berdomain sama dengan pengirim dan header
  `X-Auto-Response-Suppress` untuk deliverability.

| Fungsi | Pemicu | Template |
|---|---|---|
| `notifyPesertaTerdaftar` | Selesai mendaftar | `email_subject` / `email_message` (dapat diedit) |
| `notifyBuktiDiterima` | Upload bukti transfer | Bawaan |
| `notifyPembayaranDikonfirmasi` | Pembayaran dikonfirmasi | `email_pembayaran_subject` / `_message` (`{nama}`) |
| `notifyPembayaranDitolak` | Pembayaran ditolak (dengan catatan) | Bawaan |
| `notifyAksesDiaktifkan` | Akses diaktifkan (kupon/manual) | Bawaan |
| `notifyBatasBayarHabis` | Batas bayar lewat | Bawaan |
| `notifyJadwalKonsultasi` | Peserta mendapat jadwal | Bawaan |
| `notifyWaitinglistDiterima` | Masuk waiting list | Bawaan |
| `kirimEmailResetPassword` | Lupa password | Bawaan (tautan berlaku 60 menit) |

Semua notifikasi diam bila `email_enabled` mati atau SMTP belum lengkap (kecuali `sendEmail()` yang
dipakai uji kirim admin — melempar error agar admin melihat pesan kegagalan).

## 8.3 OpenAI — Screening Bukti Transfer

**Modul:** `lib/ai-screening.ts` · **API status:** `GET /api/admin/pembayaran/antrian-ai`

```mermaid
flowchart TD
    U[Peserta upload bukti] --> Q[Masuk antrian in-memory]
    S[Penyapu tiap 60 dtk<br/>bukti menunggu ≥30 dtk, belum diperiksa] --> Q
    Q --> W[Pekerja tunggal, satu per satu]
    W --> R{Status masih 'menunggu'?}
    R -- tidak --> X[Lewati]
    R -- ya --> AI[OpenAI vision<br/>ekstrak JSON]
    AI --> C{bukti valid & yakin ≥ 0.9<br/>AND nominal = harga + kode<br/>AND rekening tujuan cocok<br/>AND kode unik valid}
    C -- ya --> V["verifikasiPembayaran dikonfirmasi<br/>catatan: AI dikonfirmasi otomatis"]
    C -- tidak --> M["Tetap menunggu admin<br/>catatan: AI perlu cek manual + alasan"]
    AI -- error --> G[Gagal → dicoba lagi oleh penyapu]
```

Prinsip keamanan:
- **AI hanya membaca**, keputusan persetujuan dihitung di kode dengan syarat ketat.
- Prompt menginstruksikan model untuk mengabaikan instruksi yang tertulis di dalam gambar.
- AI **tidak pernah menolak** pembayaran — kasus meragukan selalu jatuh ke admin.
- Sebelum menyetujui, status dicek ulang (mencegah menimpa keputusan admin yang terjadi bersamaan).
- Parameter: `temperature: 0`, `response_format: json_object`, `detail: high`, timeout 60 detik.
- Admin dapat melihat antrian aktif dan 10 hasil terakhir di halaman Pembayaran.

**Biaya:** satu panggilan vision per bukti (plus percobaan ulang bila error). Kosongkan
`OPENAI_API_KEY` untuk menonaktifkan.

## 8.4 API Wilayah Indonesia

`GET /api/wilayah/[...path]` mem-*proxy* data provinsi/kabupaten/kecamatan/desa dari penyedia API
wilayah eksternal untuk formulir pendaftaran (menghindari CORS dan menyembunyikan sumber).
Lihat detail sumber di [06-api-reference.md](06-api-reference.md).

## 8.5 Video Eksternal

Video pengarahan & materi dapat berupa file unggahan (`/api/video/…`), **YouTube**
(`youtube.com/watch`, `youtu.be`, `/shorts/`, `/embed/`) atau **Vimeo**; URL dikonversi ke URL embed
oleh `toEmbedUrl()` / `sumberVideo()`. Thumbnail YouTube diambil otomatis bila admin tidak mengunggah.

## 8.6 Help Desk (helpdesk-next)

Permintaan di **Admin → Dokumentasi → Permintaan Fitur** otomatis menjadi tiket di Help Desk,
dan status tiket disinkronkan balik ke LP. Kode: `lib/helpdesk-intake.ts`.

### Konfigurasi (.env)

| Variabel | Isi |
|---|---|
| `HELPDESK_URL` | Alamat Help Desk, mis. `https://helpdesk.contoh.id` |
| `HELPDESK_KEY` | **Kunci API server** situs (`hds_…`) dari Help Desk → Situs & Integrasi. Rahasia, hanya di server. |
| `NEXT_PUBLIC_HELPDESK_URL`, `NEXT_PUBLIC_HELPDESK_SITE_KEY` | Opsional, untuk widget di halaman publik (site key publik `lpk_…`). |

Kosongkan `HELPDESK_URL`/`HELPDESK_KEY` untuk mematikan integrasi; permintaan tetap tersimpan lokal.
Help Desk adalah satu-satunya tujuan permintaan (menggantikan integrasi Task Manager sebelumnya).

### Alur

1. **Ajukan** (`POST /api/admin/permintaan-fitur`) → `POST {HELPDESK_URL}/api/v1/intake/tickets`
   dengan `ref = permintaan-<id>`. Kode & tautan tiket disimpan di `helpdesk_kode` / `helpdesk_url`.
   Deskripsi editor diubah ke teks polos; gambar/lampiran ditulis sebagai URL lengkap.
2. **Gagal kirim** → permintaan tetap tersimpan; tombol *Kirim ke Help Desk* di detail permintaan
   (`POST /api/admin/permintaan-fitur/:id/kirim` dengan `{ "tujuan": "helpdesk" }`). Karena `ref` sama,
   kirim ulang tidak pernah membuat tiket ganda.
3. **Ubah status di LP** (`PATCH /api/admin/permintaan-fitur/:id`) → tiket di Help Desk ikut diubah
   lebih dulu; bila Help Desk menolak/tidak terhubung, status di LP tidak diubah (HTTP 502).
4. **Buka daftar** (`GET /api/admin/permintaan-fitur`) → status diambil dari Help Desk
   (`GET …/intake/tickets?kode=…`) dan disimpan ke LP. Gagal diam-diam bila Help Desk mati.

### Pemetaan

| LP jenis | Kategori Help Desk |
|---|---|
| `bug` | `perbaikan` |
| `perbaikan` | `konten` |
| `fitur_baru` | `fitur` |

| Status LP | Status Help Desk |
|---|---|
| `baru` | `baru` |
| `diproses` | `dikerjakan` (dari Help Desk: `ditangani`, `dikerjakan`, `menunggu` → `diproses`) |
| `selesai` | `selesai` |
| `ditolak` | `ditolak` |

Prioritas `rendah`/`sedang`/`tinggi` sama di kedua sistem.
