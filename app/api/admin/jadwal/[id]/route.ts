import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { STATUS_JADWAL, cariSlot, slotPrefix, slotSeatKey, type StatusJadwal } from "@/lib/jadwal";

const fail = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

// ─── PATCH — ubah status jadwal ──────────────────────────────────
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);

    const id = parseInt(params.id, 10);
    const body = await req.json().catch(() => null);
    const status = body?.status as StatusJadwal;
    if (!Number.isFinite(id) || !STATUS_JADWAL.includes(status)) return fail("Data tidak valid.");

    const jadwal = await prisma.jadwalSesi.findUnique({
      where: { id },
      include: { pendaftaran: { select: { posisiKonsultasi: true } } },
    });
    if (!jadwal) return fail("Jadwal tidak ditemukan.", 404);
    const kategori = jadwal.pendaftaran.posisiKonsultasi;

    // Slot hanya terkunci selama jadwal tidak batal/ditolak.
    let slotKey: string | null = null;
    if (status !== "batal" && status !== "ditolak") {
      const slot = await cariSlot(jadwal.tanggal, jadwal.jam, kategori);
      const kuota = slot?.kuota ?? 5;
      const dipakai = await prisma.jadwalSesi.findMany({
        where: {
          tanggal: jadwal.tanggal,
          jam: jadwal.jam,
          status: { in: [...STATUS_JADWAL.filter((s) => s !== "batal" && s !== "ditolak")] },
          id: { not: id },
          slotKey: { startsWith: slotPrefix(jadwal.tanggal, jadwal.jam, kategori) },
        },
        select: { slotKey: true },
      });
      const used = new Set(dipakai.map((d) => d.slotKey));
      const kursi = Array.from({ length: kuota }, (_, i) => i + 1).find(
        (n) => !used.has(slotSeatKey(jadwal.tanggal, jadwal.jam, n, kategori)),
      );
      if (!kursi) return fail("Semua kursi pada slot ini sudah terisi.", 409);
      slotKey = slotSeatKey(jadwal.tanggal, jadwal.jam, kursi, kategori);
    }

    await prisma.jadwalSesi.update({ where: { id }, data: { status, slotKey } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("PATCH /api/admin/jadwal/[id] error:", error);
    return fail("Terjadi kesalahan server.", 500);
  }
}

// ─── DELETE — hapus peserta dari slot (mis. salah memasukkan) ────
// Baris jadwal dihapus sehingga kursinya kosong lagi dan peserta bisa dijadwalkan ulang.
// Jadwal yang sudah diabsen tidak boleh dihapus agar riwayat kehadiran BP tidak hilang.
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);

    const id = parseInt(params.id, 10);
    if (!Number.isFinite(id)) return fail("Data tidak valid.");

    const jadwal = await prisma.jadwalSesi.findUnique({ where: { id }, select: { id: true, kehadiran: true } });
    if (!jadwal) return fail("Jadwal tidak ditemukan.", 404);
    if (jadwal.kehadiran) {
      return fail("Peserta ini sudah diabsen, jadwalnya tidak bisa dihapus. Ubah lewat halaman Absensi BP.", 409);
    }

    await prisma.jadwalSesi.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/admin/jadwal/[id] error:", error);
    return fail("Terjadi kesalahan server.", 500);
  }
}
