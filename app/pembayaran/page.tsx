import type { Metadata } from "next";
import { redirect } from "next/navigation";
import prisma from "@/lib/db";
import { requirePeserta } from "@/lib/guard";
import { getHarga, getRekening, pastikanKodeBayar, ringkasPembayaran } from "@/lib/pembayaran";
import { getGrupUmum } from "@/lib/grup";
import PembayaranPeserta from "./PembayaranPeserta";

export const metadata: Metadata = {
  title: "Aktivasi Akun — Pembayaran",
  robots: { index: false, follow: false, nocache: true },
};

export const dynamic = "force-dynamic";

export default async function PembayaranPage() {
  const peserta = await requirePeserta();
  if (!peserta) redirect("/login");

  const [p, terakhir, rekening, grupUmum, harga] = await Promise.all([
    prisma.pendaftaran.findUnique({
      where: { id: peserta.id },
      select: {
        nama: true,
        whatsapp: true,
        email: true,
        aksesAktifAt: true,
        batasBayarAt: true,
      },
    }),
    prisma.pembayaranKonsultasi.findFirst({
      where: { pendaftaranId: peserta.id },
      orderBy: { id: "desc" },
    }),
    getRekening(),
    getGrupUmum(),
    getHarga(),
  ]);

  if (!p) redirect("/login");
  // Sudah lunas ATAU bukti sedang menunggu verifikasi: halaman pembayaran
  // tidak dipakai lagi. Peserta langsung masuk ke ruang member (yang akan
  // menampilkan card status + video/grup terkunci saat masih menunggu).
  if (p.aksesAktifAt || terakhir?.status === "menunggu") redirect("/peserta");

  // Kode unik transaksi (dibuat saat daftar; data lama dibuatkan di sini).
  const kodeBayar = await pastikanKodeBayar(peserta.id);

  return (
    <PembayaranPeserta
      nama={p.nama}
      whatsapp={p.whatsapp}
      email={p.email}
      rekening={rekening}
      grupUmum={grupUmum}
      pembayaran={ringkasPembayaran(terakhir)}
      kodeBayar={kodeBayar}
      harga={harga}
      batasBayarAt={p.batasBayarAt?.toISOString() ?? null}
    />
  );
}
