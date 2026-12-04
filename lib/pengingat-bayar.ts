import prisma from "@/lib/db";
import { notifyBatasBayarHabis } from "@/lib/email";
import { notifyPesertaWaBatasHabis } from "@/lib/wa-notif";
import { nominalBayar } from "@/lib/pembayaran-konstanta";
import { getHarga } from "@/lib/pembayaran";

/**
 * Pengingat "waktu bayar habis": dikirim SEKALI ke peserta yang batas bayar 24 jamnya
 * sudah lewat dan belum mengirim bukti (WA + email).
 *
 * - Sekali saja: peserta "diklaim" lewat kolom pengingatBayarAt (update atomik), jadi
 *   aman walau beberapa proses/instance berjalan bersamaan.
 * - Peserta yang sudah mengirim bukti (menunggu/dikonfirmasi) atau sudah aktif dilewati.
 * - Tidak pernah melempar error.
 */
export async function jalankanPengingatBayar() {
  const hasil = { diperiksa: 0, terkirim: 0, dilewati: 0 };
  try {
    const now = new Date();
    const kandidat = await prisma.pendaftaran.findMany({
      where: {
        aksesAktifAt: null,
        batasBayarAt: { lte: now },
        pengingatBayarAt: null,
      },
      select: { id: true, nama: true, whatsapp: true, email: true, kodeBayar: true },
      take: 200,
    });
    hasil.diperiksa = kandidat.length;

    for (const p of kandidat) {
      const sudahBayar = await prisma.pembayaranKonsultasi.findFirst({
        where: { pendaftaranId: p.id, status: { in: ["menunggu", "dikonfirmasi"] } },
        select: { id: true },
      });
      if (sudahBayar) {
        hasil.dilewati++;
        continue;
      }

      // Klaim dulu agar tidak terkirim dua kali bila dijalankan bersamaan.
      const klaim = await prisma.pendaftaran.updateMany({
        where: { id: p.id, pengingatBayarAt: null },
        data: { pengingatBayarAt: now },
      });
      if (klaim.count === 0) continue;

      const nominal = nominalBayar(p.kodeBayar, await getHarga());
      await Promise.all([
        notifyBatasBayarHabis({ nama: p.nama, email: p.email, nominal }),
        notifyPesertaWaBatasHabis({ nama: p.nama, whatsapp: p.whatsapp, nominal }),
      ]);
      hasil.terkirim++;
    }
  } catch (e) {
    console.error("[pengingat-bayar] gagal:", e);
  }
  return hasil;
}

const INTERVAL_MS = 60_000;

/** Jalankan pengingat tiap menit selama server hidup (satu timer per proses). */
export function mulaiPengingatBayar() {
  const g = globalThis as { __pengingatBayarTimer?: NodeJS.Timeout };
  if (g.__pengingatBayarTimer) return;
  g.__pengingatBayarTimer = setInterval(() => void jalankanPengingatBayar(), INTERVAL_MS);
  g.__pengingatBayarTimer.unref?.();
  // Cek pertama sebentar setelah server start (mengejar yang lewat saat server mati).
  setTimeout(() => void jalankanPengingatBayar(), 20_000).unref?.();
}
