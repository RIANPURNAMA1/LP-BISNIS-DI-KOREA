import prisma from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { getWaSnapshot, normalizeNumber, sendWaText } from "@/lib/whatsapp";
import { formatRupiah, getHarga, nominalBayar } from "@/lib/pembayaran";
import {
  MAKS_TEMPLATE_PESERTA,
  isiTemplate,
  templateBawaan,
  templateHabisBawaan,
  templateLunasBawaan,
} from "@/lib/wa-template";

export const KEY_NOTIF_ENABLED = "wa_notif_enabled";
export const KEY_NOTIF_NUMBERS = "wa_notif_numbers";

// Template lengkap pesan WA ke pendaftar baru. Kunci lama menyimpan kalimat pembuka saja,
// dipakai hanya sebagai cadangan agar pengaturan sebelumnya tidak hilang.
export const KEY_PESAN_PESERTA = "wa_pesan_peserta_template";
const KEY_PEMBUKA_LAMA = "wa_pesan_peserta";
export const KEY_PESAN_LUNAS = "wa_pesan_lunas_template";
export const KEY_PESAN_HABIS = "wa_pesan_habis_template";
export const MAKS_PESAN_PESERTA = MAKS_TEMPLATE_PESERTA;

export type NotifSettings = {
  enabled: boolean;
  numbers: string[];
  /** Template WA ke pendaftar baru (lihat lib/wa-template). */
  pesanPeserta: string;
  /** Template WA saat pembayaran dikonfirmasi. */
  pesanLunas: string;
  /** Template WA pengingat waktu bayar habis. */
  pesanHabis: string;
};

/** Pecah teks (satu nomor per baris / dipisah koma) jadi daftar nomor unik & valid. */
export function parseNumbers(input: string | string[]): string[] {
  const list = Array.isArray(input) ? input : String(input).split(/[\n,;]+/);
  const out: string[] = [];
  for (const item of list) {
    const n = normalizeNumber(item);
    if (n.length >= 8 && n.length <= 15 && !out.includes(n)) out.push(n);
  }
  return out;
}

export async function getNotifSettings(): Promise<NotifSettings> {
  const rows = await prisma.pengaturan.findMany({
    where: {
      key: {
        in: [
          KEY_NOTIF_ENABLED,
          KEY_NOTIF_NUMBERS,
          KEY_PESAN_PESERTA,
          KEY_PEMBUKA_LAMA,
          KEY_PESAN_LUNAS,
          KEY_PESAN_HABIS,
        ],
      },
    },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    enabled: map.get(KEY_NOTIF_ENABLED) === "1",
    numbers: parseNumbers(map.get(KEY_NOTIF_NUMBERS) ?? ""),
    pesanPeserta:
      map.get(KEY_PESAN_PESERTA) || templateBawaan(map.get(KEY_PEMBUKA_LAMA) || undefined),
    pesanLunas: map.get(KEY_PESAN_LUNAS) || templateLunasBawaan(),
    pesanHabis: map.get(KEY_PESAN_HABIS) || templateHabisBawaan(),
  };
}

export async function saveNotifSettings(s: NotifSettings) {
  const entries: [string, string][] = [
    [KEY_NOTIF_ENABLED, s.enabled ? "1" : "0"],
    [KEY_NOTIF_NUMBERS, s.numbers.join("\n")],
    [KEY_PESAN_PESERTA, s.pesanPeserta.trim().slice(0, MAKS_PESAN_PESERTA)],
    [KEY_PESAN_LUNAS, s.pesanLunas.trim().slice(0, MAKS_PESAN_PESERTA)],
    [KEY_PESAN_HABIS, s.pesanHabis.trim().slice(0, MAKS_PESAN_PESERTA)],
  ];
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

type PendaftarPesan = {
  id: number;
  nama: string;
  whatsapp: string;
  email: string;
  provinsi: string;
  kabupaten: string;
  desa: string;
  status: string;
  ide: string;
  pendapatan?: string | null;
  tujuan: string[];
  sumber?: string | null;
  createdAt?: Date;
};

function buildMessage(p: PendaftarPesan) {
  const luar = p.provinsi === "Luar Negeri";
  const domisili = luar
    ? [p.desa, p.kabupaten].filter(Boolean).join(", ") + " (Luar Negeri)"
    : [p.kabupaten, p.provinsi].filter(Boolean).join(", ");
  const waNumber = normalizeNumber(p.whatsapp);
  const waktu = (p.createdAt ?? new Date()).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const lines = [
    "*Pendaftar baru*",
    `_${waktu} WIB_`,
    "",
    `Nama: ${p.nama}`,
    `WhatsApp: ${p.whatsapp}${waNumber ? ` (https://wa.me/${waNumber})` : ""}`,
    `Email: ${p.email}`,
    `Domisili: ${domisili}`,
    `Status: ${p.status}`,
    `Ide bisnis: ${p.ide}`,
  ];
  if (p.pendapatan) lines.push(`Personal income: ${p.pendapatan}`);
  if (p.tujuan.length) lines.push(`Tujuan: ${p.tujuan.join(", ")}`);
  if (p.sumber) lines.push(`Sumber info: ${p.sumber}`);
  lines.push("", `Detail: ${SITE_URL}/admin/pendaftaran/${p.id}`);
  return lines.join("\n");
}

/**
 * Kirim notifikasi pendaftar baru ke nomor admin.
 * Tidak pernah melempar error: kegagalan hanya dicatat di log,
 * supaya pendaftaran tidak ikut gagal.
 */
export async function notifyPendaftaranBaru(p: PendaftarPesan) {
  try {
    if (getWaSnapshot().status !== "connected") return;
    const settings = await getNotifSettings();
    if (!settings.enabled || settings.numbers.length === 0) return;

    const results = await sendWaText(settings.numbers, buildMessage(p));
    const gagal = results.filter((r) => !r.ok);
    if (gagal.length) console.error("[wa] notifikasi gagal ke:", gagal);
  } catch (e) {
    console.error("[wa] notifikasi error:", e);
  }
}

/** Notifikasi jadwal sesi baru ke admin. Tidak pernah melempar error. */
export async function notifyJadwalBaru(p: {
  nama: string;
  whatsapp: string;
  tanggal: string;
  jam: string;
  catatan?: string | null;
}) {
  try {
    if (getWaSnapshot().status !== "connected") return;
    const settings = await getNotifSettings();
    if (!settings.enabled || settings.numbers.length === 0) return;

    const lines = [
      "*Jadwal sesi baru*",
      `Nama: ${p.nama}`,
      `WhatsApp: ${p.whatsapp}`,
      `Waktu: ${p.tanggal} pukul ${p.jam} WIB`,
      ...(p.catatan ? [`Catatan: ${p.catatan}`] : []),
      `${SITE_URL}/admin`,
    ];
    await sendWaText(settings.numbers, lines.join("\n"));
  } catch (e) {
    console.error("[wa] notifikasi jadwal error:", e);
  }
}

/** Notifikasi bukti pembayaran baru ke admin. Tidak pernah melempar error. */
export async function notifyPembayaranMasuk(p: {
  nama: string;
  whatsapp: string;
  namaChannel: string;
  namaPengirim: string;
  jumlah: number;
  buktiBayar?: string;
}) {
  try {
    if (getWaSnapshot().status !== "connected") return;
    const settings = await getNotifSettings();
    if (!settings.enabled || settings.numbers.length === 0) return;

    const waNumber = normalizeNumber(p.whatsapp);
    const waktu = new Date().toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    const lines = [
      "*Bukti pembayaran baru*",
      `_${waktu} WIB_`,
      "",
      `Nama: ${p.nama}`,
      `WhatsApp: ${p.whatsapp}${waNumber ? ` (https://wa.me/${waNumber})` : ""}`,
      `Bank: ${p.namaChannel}`,
      `Nama pengirim: ${p.namaPengirim}`,
      `Jumlah: Rp${new Intl.NumberFormat("id-ID").format(p.jumlah)}`,
      ...(p.buktiBayar ? [`Lihat bukti: ${SITE_URL}${p.buktiBayar}`] : []),
      `Verifikasi: ${SITE_URL}/admin/pembayaran`,
    ];
    await sendWaText(settings.numbers, lines.join("\n"));
  } catch (e) {
    console.error("[wa] notifikasi pembayaran error:", e);
  }
}

/** Notifikasi permintaan perbaikan fitur dari admin. Tidak pernah melempar error. */
export async function notifyPermintaanFitur(p: {
  id: number;
  jenis: string;
  prioritas: string;
  judul: string;
  menu?: string;
  pengaju?: string;
}) {
  try {
    if (getWaSnapshot().status !== "connected") return;
    const settings = await getNotifSettings();
    if (!settings.enabled || settings.numbers.length === 0) return;
    const lines = [
      "*Permintaan perbaikan fitur*",
      `${p.judul}`,
      `Jenis: ${p.jenis} | Prioritas: ${p.prioritas}`,
      ...(p.menu ? [`Menu: ${p.menu}`] : []),
      ...(p.pengaju ? [`Diajukan oleh: ${p.pengaju}`] : []),
      `${SITE_URL}/admin/dokumentasi`,
    ];
    await sendWaText(settings.numbers, lines.join("\n"));
  } catch (e) {
    console.error("[wa] notifikasi permintaan fitur error:", e);
  }
}

/** Notifikasi peserta masuk waitinglist ke admin. Tidak pernah melempar error. */
export async function notifyWaitinglistBaru(p: {
  nama: string;
  whatsapp: string;
  posisi?: string | null;
  catatan?: string | null;
}) {
  try {
    if (getWaSnapshot().status !== "connected") return;
    const settings = await getNotifSettings();
    if (!settings.enabled || settings.numbers.length === 0) return;

    const lines = [
      "*Waitinglist konsultasi lanjutan*",
      `Nama: ${p.nama}`,
      `WhatsApp: ${p.whatsapp}${normalizeNumber(p.whatsapp) ? ` (https://wa.me/${normalizeNumber(p.whatsapp)})` : ""}`,
      ...(p.posisi ? [`Posisi: ${p.posisi}`] : []),
      ...(p.catatan ? [`Catatan: ${p.catatan}`] : []),
      `${SITE_URL}/admin/jadwal`,
    ];
    await sendWaText(settings.numbers, lines.join("\n"));
  } catch (e) {
    console.error("[wa] notifikasi waitinglist error:", e);
  }
}

/**
 * WA ke pendaftar baru: isi mengikuti email pendaftaran (teks admin),
 * ditambah link halaman pembayaran untuk upload bukti transfer.
 * Tidak pernah melempar error; pendaftaran tidak ikut gagal.
 */
const waktuJakarta = (d: Date) =>
  d.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }) + " WIB";

/** Kirim ke satu peserta; tidak pernah melempar error. */
async function kirimWaPeserta(whatsapp: string, lines: string[], label: string) {
  try {
    const nomor = normalizeNumber(whatsapp);
    if (nomor.length < 8 || nomor.length > 15) return;
    if (getWaSnapshot().status !== "connected") return;
    const hasil = await sendWaText([nomor], lines.join("\n"));
    const gagal = hasil.filter((r) => !r.ok);
    if (gagal.length) console.error(`[wa] ${label} gagal:`, gagal);
  } catch (e) {
    console.error(`[wa] ${label} error:`, e);
  }
}

/**
 * WA ke pendaftar baru: isi mengikuti email pendaftaran (teks admin),
 * ditambah biaya, kode unik transfer, batas bayar, dan link upload bukti.
 */
export async function notifyPesertaWa(p: {
  nama: string;
  whatsapp: string;
  kodeBayar?: string | null;
  batasBayarAt?: Date | null;
}) {
  const [notif, harga] = await Promise.all([
    getNotifSettings().catch(() => null),
    getHarga(),
  ]);
  const base = SITE_URL.replace(/\/+$/, "");
  const pesan = isiTemplate(notif?.pesanPeserta || templateBawaan(), {
    nama: p.nama,
    harga: formatRupiah(harga),
    nominal: formatRupiah(nominalBayar(p.kodeBayar, harga)),
    kode: p.kodeBayar ?? "",
    batas: p.batasBayarAt ? waktuJakarta(p.batasBayarAt) : undefined,
    link: `${base}/pembayaran`,
  });
  await kirimWaPeserta(p.whatsapp, pesan.split("\n"), "notifikasi peserta");
}

/** Pembayaran aktivasi sudah diverifikasi: peserta boleh masuk ruang member. */
export async function notifyPesertaWaLunas(p: { nama: string; whatsapp: string }) {
  const base = SITE_URL.replace(/\/+$/, "");
  const notif = await getNotifSettings().catch(() => null);
  const pesan = isiTemplate(notif?.pesanLunas || templateLunasBawaan(), {
    nama: p.nama,
    link: `${base}/login`,
  });
  await kirimWaPeserta(p.whatsapp, [pesan], "notifikasi lunas peserta");
}

/** Pengingat: batas 24 jam bayar sudah habis dan belum ada bukti yang diterima. */
export async function notifyPesertaWaBatasHabis(p: {
  nama: string;
  whatsapp: string;
  nominal?: number;
}) {
  const notif = await getNotifSettings().catch(() => null);
  const pesan = isiTemplate(notif?.pesanHabis || templateHabisBawaan(), {
    nama: p.nama,
    nominal: p.nominal ? formatRupiah(p.nominal) : undefined,
  });
  await kirimWaPeserta(p.whatsapp, [pesan], "pengingat batas bayar");
}

export const TEST_MESSAGE =
  "*Tes notifikasi*\nWhatsApp berhasil terhubung. Notifikasi pendaftar baru dan bukti pembayaran akan dikirim ke nomor ini.";

/** Peserta ditandai tidak hadir di absensi BP: ajak memilih jadwal BP lain. */
export async function notifyPesertaWaTidakHadirBp(p: { nama: string; whatsapp: string; tanggal: string; jam: string }) {
  const base = SITE_URL.replace(/\/+$/, "");
  await kirimWaPeserta(p.whatsapp, [
    `*Halo ${p.nama},*`,
    "",
    `Anda tercatat *tidak hadir* di Business Presentation ${p.tanggal} pukul ${p.jam} WIB.`,
    "",
    "Tidak apa-apa — Anda bisa memilih jadwal Business Presentation yang lain di ruang member:",
    `${base}/peserta`,
  ], "notifikasi tidak hadir BP");
}
