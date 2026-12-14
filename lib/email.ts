import crypto from "crypto";
import nodemailer from "nodemailer";
import prisma from "@/lib/db";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { formatRupiah, HARGA_KONSULTASI } from "@/lib/pembayaran";

/**
 * Notifikasi email ke peserta yang baru mendaftar.
 * Akun pengirim (SMTP) diatur lewat halaman admin dan disimpan di tabel `pengaturan`.
 * Password SMTP dienkripsi (AES-256-GCM) dengan kunci turunan AUTH_SECRET.
 */

const K = {
  enabled: "email_enabled",
  host: "email_smtp_host",
  port: "email_smtp_port",
  secure: "email_smtp_secure",
  user: "email_smtp_user",
  pass: "email_smtp_pass",
  fromName: "email_from_name",
  fromEmail: "email_from_email",
  subject: "email_subject",
  message: "email_message",
  paymentSubject: "email_pembayaran_subject",
  paymentMessage: "email_pembayaran_message",
} as const;

export const DEFAULT_SUBJECT = "Selamat anda sudah terdaftar silahkan login disini";
export const DEFAULT_MESSAGE =
  "Selamat anda sudah terdaftar silahkan login disini. Selesaikan pembayaran aktivasi akun terlebih dahulu sebelum masuk ke Ruang Member Bisnis di Korea.";

export const DEFAULT_PAYMENT_SUBJECT = "Pembayaran aktivasi akun Anda dikonfirmasi";
export const DEFAULT_PAYMENT_MESSAGE =
  "Selamat, {nama}! Pembayaran aktivasi akun Anda sudah kami verifikasi dan akun Anda sudah aktif. Silakan login ke Ruang Member Bisnis di Korea dan nikmati seluruh isinya.";

export type EmailSettings = {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  message: string;
  paymentSubject: string;
  paymentMessage: string;
  /** Password sudah tersimpan atau belum (nilainya tidak pernah dikirim ke browser). */
  hasPassword: boolean;
};

/* ---------------- enkripsi password SMTP ---------------- */

function key() {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "";
  if (!secret) throw new Error("AUTH_SECRET belum diatur.");
  return crypto.createHash("sha256").update(secret).digest();
}

function encrypt(plain: string) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}

function decrypt(payload: string) {
  const [iv, tag, enc] = payload.split(".").map((p) => Buffer.from(p, "base64"));
  const d = crypto.createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}

/* ---------------- pengaturan ---------------- */

async function readRaw() {
  const rows = await prisma.pengaturan.findMany({
    where: { key: { in: Object.values(K) } },
  });
  return new Map(rows.map((r) => [r.key, r.value]));
}

export async function getEmailSettings(): Promise<EmailSettings> {
  const m = await readRaw();
  const port = parseInt(m.get(K.port) ?? "", 10);
  return {
    enabled: m.get(K.enabled) === "1",
    host: m.get(K.host) ?? "",
    port: Number.isFinite(port) ? port : 587,
    secure: m.get(K.secure) === "1",
    user: m.get(K.user) ?? "",
    fromName: m.get(K.fromName) ?? SITE_NAME,
    fromEmail: m.get(K.fromEmail) ?? "",
    subject: m.get(K.subject) || DEFAULT_SUBJECT,
    message: m.get(K.message) || DEFAULT_MESSAGE,
    paymentSubject: m.get(K.paymentSubject) || DEFAULT_PAYMENT_SUBJECT,
    paymentMessage: m.get(K.paymentMessage) || DEFAULT_PAYMENT_MESSAGE,
    hasPassword: !!m.get(K.pass),
  };
}

/** Simpan pengaturan. `password` kosong/undefined = pertahankan password lama. */
export async function saveEmailSettings(
  s: Omit<EmailSettings, "hasPassword">,
  password?: string
) {
  const entries: [string, string][] = [
    [K.enabled, s.enabled ? "1" : "0"],
    [K.host, s.host],
    [K.port, String(s.port)],
    [K.secure, s.secure ? "1" : "0"],
    [K.user, s.user],
    [K.fromName, s.fromName],
    [K.fromEmail, s.fromEmail],
    [K.subject, s.subject],
    [K.message, s.message],
    [K.paymentSubject, s.paymentSubject],
    [K.paymentMessage, s.paymentMessage],
  ];
  if (password) entries.push([K.pass, encrypt(password)]);
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.pengaturan.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      })
    )
  );
}

/* ---------------- pengiriman ---------------- */

const esc = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Ganti {nama} pada teks admin. */
const fill = (text: string, nama: string) => text.replace(/\{nama\}/gi, nama);

const loginUrl = () => `${SITE_URL.replace(/\/+$/, "")}/login`;

function buildMail(s: EmailSettings, nama: string) {
  const url = loginUrl();
  const message = fill(s.message, nama);
  const text = `Halo ${nama},\n\n${message}\n\nLogin di sini: ${url}\n\n${SITE_NAME}`;
  const safeUrl = esc(url);
  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(fill(s.subject, nama))}</title></head>
<body style="margin:0;padding:0;background:#EEF1F8;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF1F8"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#0052A4;padding:26px 32px">
<p style="margin:0 0 6px;font-size:11px;font-weight:bold;letter-spacing:1.4px;text-transform:uppercase;color:#bfdbfe">${esc(SITE_NAME.toUpperCase())}</p>
<p style="margin:0;font-size:20px;line-height:1.35;font-weight:bold;color:#ffffff">Selamat datang di Ruang Member Bisnis di Korea</p>
</td></tr>
<tr><td style="height:4px;background:#E3081C;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:30px 32px 8px">
<p style="margin:0 0 16px;font-size:15px;color:#0f172a">Halo <b>${esc(nama)}</b>,</p>
<p style="margin:0 0 26px;font-size:15px;line-height:1.75;color:#334155;white-space:pre-line">${esc(message)}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#0052A4" style="border-radius:999px">
<a href="${safeUrl}" style="display:inline-block;padding:14px 32px;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px">Login di sini &rarr;</a>
</td></tr></table>
<p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#94a3b8">Jika tombol tidak berfungsi, salin tautan ini ke browser:<br><span style="color:#0052A4;word-break:break-all">${safeUrl}</span></p>
</td></tr>
<tr><td style="padding:20px 32px 26px">
<p style="margin:0;font-size:12px;line-height:1.6;color:#94a3b8">Email ini dikirim otomatis oleh ${esc(SITE_NAME)}. Silakan abaikan jika Anda bukan penerima yang dituju.</p>
</td></tr>
</table>
</td></tr></table></body></html>`;
  return { subject: fill(s.subject, nama), text, html };
}

const pesertaUrl = () => `${SITE_URL.replace(/\/+$/, "")}/peserta`;

/** Email kedua: bukti pembayaran konsultasi online sudah diverifikasi admin. */
function buildPaymentMail(
  s: EmailSettings,
  p: { nama: string; metode: string; namaChannel: string; namaPengirim: string; jumlah?: number }
) {
  const url = pesertaUrl();
  const message = fill(s.paymentMessage, p.nama);
  const metodeLabel = "Transfer bank";
  const rincian = [
    ["Layanan", "Konsultasi Online"],
    ["Jumlah", formatRupiah(p.jumlah ?? HARGA_KONSULTASI)],
    ["Metode", `${metodeLabel} — ${p.namaChannel || "-"}`],
    ["Nama pengirim", p.namaPengirim || "-"],
    ["Status", "Lunas / Dikonfirmasi"],
  ];
  const text = `Halo ${p.nama},\n\n${message}\n\nRincian pembayaran:\n${rincian
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n")}\n\nLihat detail: ${url}\n\n${SITE_NAME}`;
  const rows = rincian
    .map(
      ([k, v], i) =>
        `<tr><td style="padding:9px 0;border-bottom:${
          i === rincian.length - 1 ? "0" : "1px solid #e2e8f0"
        };font-size:13px;color:#64748b;vertical-align:top;width:38%">${esc(
          k
        )}</td><td style="padding:9px 0;border-bottom:${
          i === rincian.length - 1 ? "0" : "1px solid #e2e8f0"
        };font-size:13px;font-weight:bold;color:#0f172a;text-align:right">${esc(v)}</td></tr>`
    )
    .join("");
  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(
    fill(s.paymentSubject, p.nama)
  )}</title></head>
<body style="margin:0;padding:0;background:#EEF1F8;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF1F8"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#0052A4;padding:26px 32px">
<p style="margin:0 0 6px;font-size:11px;font-weight:bold;letter-spacing:1.4px;text-transform:uppercase;color:#bfdbfe">${esc(
    SITE_NAME.toUpperCase()
  )}</p>
<p style="margin:0;font-size:20px;line-height:1.35;font-weight:bold;color:#ffffff">Pembayaran Dikonfirmasi</p>
</td></tr>
<tr><td style="height:4px;background:#E3081C;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:30px 32px 8px">
<div style="margin:0 0 18px;display:inline-block;padding:8px 14px;background:#ecfdf5;border-radius:999px;color:#047857;font-size:12px;font-weight:bold">&#10003; LUNAS &middot; DIVERIFIKASI</div>
<p style="margin:0 0 10px;font-size:15px;color:#0f172a">Halo <b>${esc(
    p.nama
  )}</b>,</p>
<p style="margin:0 0 24px;font-size:15px;line-height:1.75;color:#334155;white-space:pre-line">${esc(
    message
  )}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px">
<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr>
</table>
<p style="margin:24px 0 0"><a href="${esc(
    url
  )}" style="display:inline-block;padding:14px 30px;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px;background:#0052A4">Lihat halaman peserta &rarr;</a></p>
<p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#94a3b8">Jika tombol tidak berfungsi, salin tautan ini ke browser:<br><span style="color:#0052A4;word-break:break-all">${esc(
    url
  )}</span></p>
</td></tr>
<tr><td style="padding:20px 32px 26px">
<p style="margin:0;font-size:12px;line-height:1.6;color:#94a3b8">Email ini dikirim otomatis oleh ${esc(
    SITE_NAME
  )} setelah pembayaran Anda diverifikasi.</p>
</td></tr>
</table>
</td></tr></table></body></html>`;
  return {
    subject: fill(s.paymentSubject, p.nama),
    text,
    html,
  };
}

async function transport(s: EmailSettings, pass: string) {
  return nodemailer.createTransport({
    host: s.host,
    port: s.port,
    secure: s.secure,
    auth: { user: s.user, pass },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  });
}

const domainEmail = (alamat: string) => alamat.trim().toLowerCase().split("@")[1] ?? "";

/**
 * Alamat From harus selaras dengan akun SMTP yang dipakai login (SPF/DMARC).
 * Kalau "Email pengirim" diisi domain lain (mis. info@bisnisdikorea.com) sementara
 * login SMTP-nya gmail.com, Gmail tetap mengirim, tetapi server penerima melihat
 * DMARC gagal dan memindahkan email ke Spam.
 * Solusinya: From memakai username SMTP; alamat pilihan admin jadi Reply-To.
 */
function identitasPengirim(s: EmailSettings) {
  const selaras = domainEmail(s.fromEmail) === domainEmail(s.user);
  return {
    from: {
      name: s.fromName || SITE_NAME,
      address: selaras ? s.fromEmail : s.user,
    },
    ...(selaras || !s.fromEmail ? {} : { replyTo: s.fromEmail }),
  };
}

/** Satu jalur pengiriman agar header anti-spam konsisten di semua notifikasi. */
async function kirim(
  s: EmailSettings,
  pass: string,
  mail: { to: string; subject: string; text: string; html: string }
) {
  const identitas = identitasPengirim(s);
  const t = await transport(s, pass);
  const domain = domainEmail(identitas.from.address) || new URL(SITE_URL).hostname;
  await t.sendMail({
    ...identitas,
    ...mail,
    date: new Date(),
    // Message-ID memakai domain From yang sama, bukan hostname mesin/server.
    messageId: `<${crypto.randomUUID()}@${domain}>`,
    headers: {
      // Mencegah auto-reply out-of-office membalas email sistemik.
      "X-Auto-Response-Suppress": "OOF, AutoReply",
    },
  });
}

/** Kirim email ke satu penerima. Melempar error jika SMTP belum lengkap / gagal. */
export async function sendEmail(to: string, nama: string) {
  const [s, m] = await Promise.all([getEmailSettings(), readRaw()]);
  const rawPass = m.get(K.pass);
  if (!s.host || !s.user || !s.fromEmail || !rawPass) {
    throw new Error("Pengaturan email belum lengkap.");
  }
  await kirim(s, decrypt(rawPass), { to, ...buildMail(s, nama) });
}

/** Dipanggil setelah pendaftaran: tidak pernah melempar error (hanya dicatat). */
export async function notifyPesertaTerdaftar(p: { nama: string; email: string }) {
  try {
    const s = await getEmailSettings();
    if (!s.enabled) return;
    await sendEmail(p.email, p.nama);
  } catch (e) {
    console.error("[email] gagal mengirim notifikasi pendaftaran:", e);
  }
}

/** Dipanggil setelah admin menyetujui pembayaran. Tidak pernah melempar error. */
export async function notifyPembayaranDikonfirmasi(p: {
  nama: string;
  email: string;
  metode: string;
  namaChannel: string;
  namaPengirim: string;
  jumlah?: number;
}): Promise<boolean> {
  try {
    // Email pembayaran bersifat transaksional: tetap dikirim walau notifikasi
    // pendaftaran otomatis dimatikan, selama SMTP sudah dikonfigurasi.
    const [s, m] = await Promise.all([getEmailSettings(), readRaw()]);
    const rawPass = m.get(K.pass);
    if (!s.host || !s.user || !s.fromEmail || !rawPass) {
      throw new Error("Pengaturan email belum lengkap.");
    }
    await kirim(s, decrypt(rawPass), { to: p.email, ...buildPaymentMail(s, p) });
    return true;
  } catch (e) {
    console.error("[email] gagal mengirim notifikasi pembayaran:", e);
    return false;
  }
}

/* ---------------- email status pembayaran (gerbang akses) ---------------- */

async function kirimEmailTransaksional(p: {
  nama: string;
  email: string;
  subjek: string;
  judul: string;
  pesan: string;
  ctaLabel: string;
  ctaHref: string;
  label: string;
  /** Kalimat kaki email; default terkait status pembayaran. */
  footer?: string;
}) {
  try {
    const [s, m] = await Promise.all([getEmailSettings(), readRaw()]);
    const rawPass = m.get(K.pass);
    if (!s.host || !s.user || !s.fromEmail || !rawPass) {
      throw new Error("Pengaturan email belum lengkap.");
    }
    const url = /^https?:\/\//.test(p.ctaHref) ? p.ctaHref : `${SITE_URL}${p.ctaHref}`;
    const text = `${p.judul}\n\nHalo ${p.nama},\n\n${p.pesan}\n\n${p.ctaLabel}: ${url}`;
    const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(p.subjek)}</title></head>
<body style="margin:0;padding:0;background:#EEF1F8;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF1F8"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#0052A4;padding:26px 32px">
<p style="margin:0 0 6px;font-size:11px;font-weight:bold;letter-spacing:1.4px;text-transform:uppercase;color:#bfdbfe">${esc(SITE_NAME.toUpperCase())}</p>
<p style="margin:0;font-size:20px;line-height:1.35;font-weight:bold;color:#ffffff">${esc(p.judul)}</p>
</td></tr>
<tr><td style="height:4px;background:#E3081C;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:30px 32px 8px">
<p style="margin:0 0 10px;font-size:15px;color:#0f172a">Halo <b>${esc(p.nama)}</b>,</p>
<p style="margin:0 0 24px;font-size:15px;line-height:1.75;color:#334155;white-space:pre-line">${esc(p.pesan)}</p>
<p style="margin:24px 0 0"><a href="${esc(url)}" style="display:inline-block;padding:14px 30px;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px;background:#0052A4">${esc(p.ctaLabel)} &rarr;</a></p>
<p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#94a3b8">Jika tombol tidak berfungsi, salin tautan ini ke browser:<br><span style="color:#0052A4;word-break:break-all">${esc(url)}</span></p>
</td></tr>
<tr><td style="padding:20px 32px 26px">
<p style="margin:0;font-size:12px;line-height:1.6;color:#94a3b8">Email ini dikirim otomatis oleh ${esc(SITE_NAME)} ${esc(p.footer ?? "terkait status pembayaran Anda.")}</p>
</td></tr>
</table>
</td></tr></table></body></html>`;
    await kirim(s, decrypt(rawPass), {
      to: p.email,
      subject: p.subjek,
      text,
      html,
    });
  } catch (e) {
    console.error(`[email] gagal mengirim notifikasi ${p.label}:`, e);
  }
}

/** Dipanggil saat peserta mengirim bukti transfer. Tidak pernah melempar error. */
export async function notifyBuktiDiterima(p: { nama: string; email: string }) {
  await kirimEmailTransaksional({
    ...p,
    subjek: "Bukti pembayaran diterima — menunggu verifikasi",
    judul: "Bukti Pembayaran Diterima",
    pesan:
      "Terima kasih. Bukti transfer Anda sudah kami terima dan sedang diverifikasi admin. Setelah disetujui, akun Anda aktif dan Anda bisa masuk ke halaman peserta.",
    ctaLabel: "Cek status pembayaran",
    ctaHref: "/pembayaran",
    label: "bukti diterima",
  });
}

/** Dipanggil saat admin mengaktifkan akses peserta secara manual. Tidak pernah melempar error. */
export async function notifyAksesDiaktifkan(p: { nama: string; email: string }) {
  await kirimEmailTransaksional({
    ...p,
    subjek: "Akun Anda sudah aktif",
    judul: "Akun Peserta Aktif",
    pesan:
      "Akses ruang member Anda sudah diaktifkan oleh admin. Silakan login untuk menonton video pengarahan, bergabung ke grup, dan memilih jadwal Business Presentation.",
    ctaLabel: "Masuk ke halaman peserta",
    ctaHref: "/peserta",
    label: "akses diaktifkan",
  });
}

/** Batas 24 jam bayar habis dan belum ada bukti. Tidak pernah melempar error. */
export async function notifyBatasBayarHabis(p: { nama: string; email: string; nominal?: number }) {
  await kirimEmailTransaksional({
    nama: p.nama,
    email: p.email,
    subjek: "Segera selesaikan pembayaran aktivasi akun Anda",
    judul: "Aktivasi Akun Belum Dibayar",
    pesan: `Batas 24 jam untuk membayar aktivasi akun Anda telah berakhir dan bukti transfer belum kami terima.${
      p.nominal ? `\n\nNominal aktivasi Anda: ${formatRupiah(p.nominal)}.` : ""
    }\n\nSegera selesaikan pembayaran agar akun aktif dan Anda bisa menikmati seluruh isi ruang member. Masuk ke halaman peserta lalu klik tombol "Aktivasi Ulang" untuk membuka kembali form pembayaran dengan waktu 24 jam yang baru.`,
    ctaLabel: "Masuk ke halaman peserta",
    ctaHref: "/login",
    label: "batas bayar habis",
  });
}

/** Dipanggil saat admin menolak bukti pembayaran. Tidak pernah melempar error. */
export async function notifyPembayaranDitolak(p: {
  nama: string;
  email: string;
  catatan: string;
}) {
  await kirimEmailTransaksional({
    nama: p.nama,
    email: p.email,
    subjek: "Bukti pembayaran perlu diperbaiki",
    judul: "Pembayaran Belum Diverifikasi",
    pesan: `Mohon maaf, bukti pembayaran Anda belum dapat diverifikasi.\n\nAlasan admin: ${p.catatan}\n\nSilakan unggah ulang bukti transfer yang benar di halaman pembayaran.`,
    ctaLabel: "Unggah ulang bukti",
    ctaHref: "/pembayaran",
    label: "pembayaran ditolak",
  });
}

/* ---------------- konsultasi lanjutan ---------------- */

/** Jadwal konsultasi lanjutan berhasil dipilih peserta. */
export async function notifyJadwalKonsultasi(p: {
  nama: string;
  email: string;
  tanggal: string;
  jam: string;
}) {
  try {
    await kirimEmailTransaksional({
      nama: p.nama,
      email: p.email,
      subjek: "Jadwal Business Presentation Anda dikonfirmasi",
      judul: "Jadwal Business Presentation Dikonfirmasi",
      pesan: `Jadwal Business Presentation Anda pada ${p.tanggal} pukul ${p.jam} WIB sudah dikonfirmasi. Admin akan menghubungi Anda untuk informasi selanjutnya.`,
      ctaLabel: "Lihat halaman peserta",
      ctaHref: "/peserta",
      label: "jadwal Business Presentation",
    });
  } catch (e) {
    console.error("[email] notifikasi jadwal gagal:", e);
  }
}

/** Peserta masuk waitinglist karena slot jadwal sudah penuh. */
export async function notifyWaitinglistDiterima(p: { nama: string; email: string }) {
  try {
    await kirimEmailTransaksional({
      nama: p.nama,
      email: p.email,
      subjek: "Anda masuk waitinglist konsultasi lanjutan",
      judul: "Waitinglist Konsultasi",
      pesan: "Semua jadwal sudah penuh. Data Anda sudah kami simpan di waitinglist dan akan kami prioritaskan. Admin akan menghubungi Anda untuk informasi selanjutnya.",
      ctaLabel: "Lihat halaman peserta",
      ctaHref: "/peserta",
      label: "waitinglist",
    });
  } catch (e) {
    console.error("[email] notifikasi waitinglist gagal:", e);
  }
}

/** Email tautan reset password. Tidak pernah melempar error (hanya dicatat). */
export async function kirimEmailResetPassword(p: {
  nama: string;
  email: string;
  tipe: "admin" | "peserta";
  token: string;
}) {
  const base = SITE_URL.replace(/\/+$/, "");
  await kirimEmailTransaksional({
    nama: p.nama,
    email: p.email,
    subjek: "Atur ulang password Anda",
    judul: "Atur Ulang Password",
    pesan: `Kami menerima permintaan untuk mengatur ulang password akun ${p.tipe} Anda. Klik tombol di bawah untuk membuat password baru. Tautan berlaku 60 menit dan hanya bisa dipakai satu kali.\n\nJika Anda tidak merasa meminta ini, abaikan email ini. Password Anda tidak akan berubah.`,
    ctaLabel: "Atur ulang password",
    ctaHref: `${base}/reset-password?token=${p.token}`,
    label: "reset password",
    footer: "karena ada permintaan atur ulang password untuk akun Anda.",
  });
}

/** Peserta ditandai tidak hadir di absensi BP: ajak memilih jadwal BP lain. Tidak pernah melempar error. */
export async function notifyTidakHadirBp(p: { nama: string; email: string; tanggal: string; jam: string }) {
  await kirimEmailTransaksional({
    nama: p.nama,
    email: p.email,
    subjek: "Pilih jadwal Business Presentation yang baru",
    judul: "Anda Belum Hadir di Business Presentation",
    pesan: `Anda tercatat tidak hadir di Business Presentation ${p.tanggal} pukul ${p.jam} WIB.\n\nTidak apa-apa — silakan pilih jadwal Business Presentation yang lain di ruang member.`,
    ctaLabel: "Pilih jadwal baru",
    ctaHref: "/peserta",
    label: "tidak hadir BP",
    footer: "Email ini dikirim karena absensi Business Presentation Anda.",
  });
}
