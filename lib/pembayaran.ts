import crypto from "crypto";
import prisma from "@/lib/db";
import {
  BATAS_BAYAR_JAM,
  HARGA_KONSULTASI,
  HARGA_MAKS,
  HARGA_MIN,
  KEY_HARGA,
  KEY_REKENING,
  KODE_BAYAR_RE,
  REKENING_KOSONG,
  type Rekening,
} from "./pembayaran-konstanta";

export * from "./pembayaran-konstanta";

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * Kode unik nominal baru (1–99, disimpan 2 digit, mis. "07" → Rp99.007), dipilih acak dari
 * kode yang tidak sedang dipegang peserta lain yang belum aktif. Bila semua 99 kode terpakai,
 * kode acak tetap dipakai (bukti tetap terikat ke peserta yang mengunggahnya).
 */
export async function generateKodeBayar(): Promise<string> {
  const dipakaiRows = await prisma.pendaftaran.findMany({
    where: {
      kodeBayar: { not: null },
      aksesAktifAt: null,
      OR: [
        { batasBayarAt: null },
        { batasBayarAt: { gt: new Date() } },
        { pembayaran: { some: { status: "menunggu" } } },
      ],
    },
    select: { kodeBayar: true },
  });
  const dipakai = new Set(
    dipakaiRows.filter((r) => KODE_BAYAR_RE.test(r.kodeBayar ?? "")).map((r) => Number(r.kodeBayar))
  );
  const bebas: number[] = [];
  for (let i = 1; i <= 99; i++) if (!dipakai.has(i)) bebas.push(i);
  if (bebas.length) return pad2(bebas[crypto.randomInt(bebas.length)]);
  return pad2(crypto.randomInt(1, 100));
}

/** Batas bayar = waktu daftar + 24 jam. */
export function batasBayarDari(mulai: Date) {
  return new Date(mulai.getTime() + BATAS_BAYAR_JAM * 60 * 60 * 1000);
}

/** Kode unik peserta; dibuat sekarang bila data lama belum punya kode. */
export async function pastikanKodeBayar(pendaftaranId: number): Promise<string> {
  const row = await prisma.pendaftaran.findUnique({
    where: { id: pendaftaranId },
    select: { kodeBayar: true },
  });
  if (row?.kodeBayar && KODE_BAYAR_RE.test(row.kodeBayar)) return row.kodeBayar;
  const kode = await generateKodeBayar();
  await prisma.pendaftaran.update({ where: { id: pendaftaranId }, data: { kodeBayar: kode } });
  return kode;
}

/** Bentuk ringkas pembayaran yang dipakai halaman pembayaran dan popup aktivasi. */
export type PembayaranRingkas = {
  id: number;
  status: string;
  catatanAdmin: string | null;
  namaChannel: string;
  namaPengirim: string;
  buktiBayar: string;
  jumlah: number;
  createdAt: string;
  verifiedAt: string | null;
};

type BarisPembayaran = {
  id: number;
  status: string;
  catatanAdmin: string | null;
  namaChannel: string;
  namaPengirim: string;
  buktiBayar: string;
  jumlah: number;
  createdAt: Date;
  verifiedAt: Date | null;
};

export function ringkasPembayaran(row: BarisPembayaran | null): PembayaranRingkas | null {
  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    catatanAdmin: row.catatanAdmin,
    namaChannel: row.namaChannel,
    namaPengirim: row.namaPengirim,
    buktiBayar: row.buktiBayar,
    jumlah: row.jumlah,
    createdAt: row.createdAt.toISOString(),
    verifiedAt: row.verifiedAt?.toISOString() ?? null,
  };
}

/** Ambil rekening tujuan pembayaran dari tabel pengaturan. */
export async function getRekening(): Promise<Rekening> {
  const rows = await prisma.pengaturan.findMany({
    where: { key: { in: [...Object.values(KEY_REKENING)] } },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    bankNama: map.get(KEY_REKENING.bankNama) ?? REKENING_KOSONG.bankNama,
    bankNo: map.get(KEY_REKENING.bankNo) ?? REKENING_KOSONG.bankNo,
    bankAtasNama: map.get(KEY_REKENING.bankAtasNama) ?? REKENING_KOSONG.bankAtasNama,
  };
}

/** Harga aktivasi yang berlaku (diatur admin); kembali ke harga bawaan bila belum/tidak valid. */
export async function getHarga(): Promise<number> {
  const row = await prisma.pengaturan.findUnique({ where: { key: KEY_HARGA } });
  const n = Number(row?.value);
  return Number.isInteger(n) && n >= HARGA_MIN && n <= HARGA_MAKS ? n : HARGA_KONSULTASI;
}
