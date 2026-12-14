import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { ambilSesiPadaTanggal, milikSlot } from "@/lib/absensi";

export const dynamic = "force-dynamic";

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/** Daftar jadwal BP (slot) beserta rekap absensinya: jumlah peserta, hadir, tidak hadir, belum diabsen. */
export async function GET() {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const slots = await prisma.jadwalSlot.findMany({
      orderBy: [{ tanggal: "desc" }, { jam: "asc" }, { kategori: "asc" }],
    });
    const sesi = await ambilSesiPadaTanggal(slots.map((s) => s.tanggal));

    return NextResponse.json({
      success: true,
      data: slots.map((s) => {
        const milik = sesi.filter((x) => milikSlot(x, s));
        const hadir = milik.filter((x) => x.kehadiran === "hadir").length;
        const tidakHadir = milik.filter((x) => x.kehadiran === "tidak_hadir").length;
        return {
          id: s.id,
          kategori: s.kategori,
          tanggal: s.tanggal,
          jam: s.jam,
          kuota: s.kuota,
          aktif: s.aktif,
          peserta: milik.length,
          hadir,
          tidakHadir,
          belum: milik.length - hadir - tidakHadir,
        };
      }),
    });
  } catch (error) {
    console.error("GET /api/admin/absensi error:", error);
    return fail("Terjadi kesalahan server.", 500);
  }
}
