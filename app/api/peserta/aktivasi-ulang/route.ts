import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requirePeserta } from "@/lib/guard";
import { KODE_BAYAR_RE, batasBayarDari, generateKodeBayar } from "@/lib/pembayaran";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400, data?: Record<string, unknown>) =>
  NextResponse.json({ success: false, error, ...(data ? { data } : {}) }, { status });

/** Batas bayar yang berlaku di server + jam server, agar tampilan klien bisa menyesuaikan. */
const dataBatas = (batasBayarAt: Date, kodeBayar: string | null) => ({
  batasBayarAt: batasBayarAt.toISOString(),
  kodeBayar,
  serverNow: new Date().toISOString(),
});

/**
 * Aktivasi ulang: peserta yang batas bayar 24 jamnya sudah habis membuka kembali form
 * pembayaran sendiri. Batas bayar dihitung ulang 24 jam dari sekarang dan pengingat
 * "waktu habis" di-reset agar terkirim lagi bila batas baru juga terlewat.
 */
export async function POST() {
  try {
    const peserta = await requirePeserta();
    if (!peserta) return fail("Tidak terautentikasi.", 401);

    const p = await prisma.pendaftaran.findUnique({
      where: { id: peserta.id },
      select: { id: true, aksesAktifAt: true, batasBayarAt: true, kodeBayar: true },
    });
    if (!p) return fail("Data peserta tidak ditemukan.", 404);
    if (p.aksesAktifAt) return fail("Akun Anda sudah aktif.", 409);

    const now = new Date();
    // Batas masih berjalan (mis. jam HP peserta lebih cepat dari server): kirim batas yang berlaku
    // supaya form pembayaran langsung bisa dibuka.
    if (!p.batasBayarAt || p.batasBayarAt > now)
      return fail("Batas waktu pembayaran Anda masih berjalan.", 409, p.batasBayarAt ? dataBatas(p.batasBayarAt, p.kodeBayar) : undefined);

    const menunggu = await prisma.pembayaranKonsultasi.findFirst({
      where: { pendaftaranId: p.id, status: "menunggu" },
      select: { id: true },
    });
    if (menunggu) return fail("Bukti pembayaran Anda sedang diverifikasi admin.", 409);

    // Kode unik lama dipertahankan bila belum dipakai peserta lain (nominal transfer tidak berubah).
    let kodeBayar = p.kodeBayar;
    const kodeValid = !!kodeBayar && KODE_BAYAR_RE.test(kodeBayar);
    const bentrok = kodeValid
      ? await prisma.pendaftaran.findFirst({
          where: {
            id: { not: p.id },
            kodeBayar,
            aksesAktifAt: null,
            OR: [
              { batasBayarAt: null },
              { batasBayarAt: { gt: now } },
              { pembayaran: { some: { status: "menunggu" } } },
            ],
          },
          select: { id: true },
        })
      : null;
    if (!kodeValid || bentrok) kodeBayar = await generateKodeBayar();

    // Update bersyarat: klik ganda / dua tab tidak memperpanjang dua kali.
    const batasBaru = batasBayarDari(now);
    const r = await prisma.pendaftaran.updateMany({
      where: { id: p.id, aksesAktifAt: null, batasBayarAt: { lte: now } },
      data: { batasBayarAt: batasBaru, pengingatBayarAt: null, kodeBayar },
    });
    if (r.count === 0) {
      const kini = await prisma.pendaftaran.findUnique({ where: { id: p.id }, select: { batasBayarAt: true, kodeBayar: true } });
      return fail("Batas waktu pembayaran Anda sudah diperbarui.", 409, kini?.batasBayarAt ? dataBatas(kini.batasBayarAt, kini.kodeBayar) : undefined);
    }

    return NextResponse.json({ success: true, data: dataBatas(batasBaru, kodeBayar) });
  } catch (e) {
    console.error("POST /api/peserta/aktivasi-ulang error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}
