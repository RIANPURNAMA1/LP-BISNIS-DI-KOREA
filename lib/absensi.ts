import prisma from "@/lib/db";
import { slotPrefix } from "@/lib/jadwal";

/** Jadwal peserta yang ikut diabsen (yang dibatalkan/ditolak tidak dihitung). */
/** "selesai" = hadir, "tidak_hadir" = tidak hadir (status diubah saat absensi disimpan). */
export const STATUS_DIABSEN = ["menunggu", "dikonfirmasi", "selesai", "tidak_hadir"];

type SlotRef = { tanggal: string; jam: string; kategori: string };
type SesiRef = { tanggal: string; jam: string; slotKey: string | null; pendaftaran: { posisiKonsultasi: string | null } };

/**
 * Apakah jadwal peserta ini milik slot tersebut.
 * Jadwal baru dikenali dari slotKey ("A_2026-12-20_10:00_1"); jadwal lama tanpa kategori
 * di slotKey memakai kategori peserta (default A), sama seperti tampilan Lihat Jadwal.
 */
export function milikSlot(sesi: SesiRef, slot: SlotRef) {
  if (sesi.tanggal !== slot.tanggal || sesi.jam !== slot.jam) return false;
  const prefix = slotPrefix(slot.tanggal, slot.jam, slot.kategori);
  if (sesi.slotKey && /^[A-D]_/.test(sesi.slotKey)) return sesi.slotKey.startsWith(prefix);
  return (sesi.pendaftaran.posisiKonsultasi ?? "A").toUpperCase() === slot.kategori;
}

/** Semua jadwal peserta (aktif/selesai) pada tanggal-tanggal tertentu, untuk dicocokkan ke slot. */
export function ambilSesiPadaTanggal(tanggal: string[]) {
  const unik = Array.from(new Set(tanggal));
  if (unik.length === 0) return Promise.resolve([]);
  return prisma.jadwalSesi.findMany({
    where: { status: { in: STATUS_DIABSEN }, tanggal: { in: unik } },
    orderBy: { createdAt: "asc" },
    include: {
      pendaftaran: {
        select: {
          id: true,
          nama: true,
          whatsapp: true,
          email: true,
          posisiKonsultasi: true,
          aksesAktifAt: true,
        },
      },
    },
  });
}
