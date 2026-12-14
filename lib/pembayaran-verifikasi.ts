import prisma from "@/lib/db";
import { notifyPembayaranDikonfirmasi, notifyPembayaranDitolak } from "@/lib/email";
import { notifyPesertaWaLunas } from "@/lib/wa-notif";
import { diLatar, kirimPembatalanKeKatsm, kirimPembayaranKeKatsm } from "@/lib/katsm-webhook";

/**
 * Satu jalur verifikasi bukti pembayaran, dipakai admin (manual) dan AI (otomatis).
 * Mengatur status, akses member, dan notifikasi.
 * Mengembalikan null jika data pembayaran tidak ditemukan.
 */
export async function verifikasiPembayaran(p: {
  id: number;
  status: "dikonfirmasi" | "ditolak";
  catatan: string;
  oleh: "admin" | "ai";
}) {
  const { id, status, catatan } = p;

  const pembayaran = await prisma.pembayaranKonsultasi.findUnique({
    where: { id },
    include: { pendaftaran: { select: { nama: true, email: true } } },
  });
  if (!pembayaran) return null;

  const statusSebelumnya = pembayaran.status;
  const verifiedAt = status === "dikonfirmasi" ? new Date() : null;

  // Satu transaksi: status pembayaran dan akses member selalu konsisten.
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.pembayaranKonsultasi.update({
      where: { id },
      data: {
        status,
        verifiedAt,
        catatanAdmin: status === "ditolak" ? catatan : null,
      },
    });

    await tx.pendaftaran.update({
      where: { id: pembayaran.pendaftaranId },
      data:
        status === "dikonfirmasi"
          ? { aksesAktifAt: verifiedAt, konsultasiAt: verifiedAt, aksesVia: "pembayaran", aksesCatatan: null }
          : { aksesAktifAt: null, konsultasiAt: null, aksesVia: null, aksesCatatan: null },
    });

    return row;
  });

  const berubah = statusSebelumnya !== status;
  // Sinkron ke KAT SM: lunas → komisi affiliate masuk saldo iklan; konfirmasi dibatalkan → komisi dibalik.
  if (berubah && status === "dikonfirmasi") diLatar(kirimPembayaranKeKatsm(id));
  if (berubah && statusSebelumnya === "dikonfirmasi" && status === "ditolak")
    diLatar(kirimPembatalanKeKatsm(pembayaran.pendaftaranId, catatan));
  let emailTerkirim: boolean | null = null;
  if (berubah && status === "dikonfirmasi") {
    emailTerkirim = await notifyPembayaranDikonfirmasi({
      nama: pembayaran.nama,
      email: pembayaran.email,
      metode: pembayaran.metode,
      namaChannel: pembayaran.namaChannel,
      namaPengirim: pembayaran.namaPengirim,
      jumlah: pembayaran.jumlah,
    });
    void notifyPesertaWaLunas({ nama: pembayaran.nama, whatsapp: pembayaran.whatsapp });
  }
  if (berubah && status === "ditolak") {
    await notifyPembayaranDitolak({
      nama: pembayaran.nama,
      email: pembayaran.email,
      catatan,
    });
  }

  return { updated, emailTerkirim, oleh: p.oleh };
}
