import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { ambilSesiPadaTanggal, milikSlot } from "@/lib/absensi";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

/** Satu jadwal BP (slot) beserta daftar pesertanya dan status absensinya. */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const id = parseInt(params.id, 10);
    if (!Number.isInteger(id)) return fail("ID tidak valid.");

    const slot = await prisma.jadwalSlot.findUnique({ where: { id } });
    if (!slot) return fail("Jadwal BP tidak ditemukan.", 404);

    const sesi = (await ambilSesiPadaTanggal([slot.tanggal])).filter((x) => milikSlot(x, slot));

    return NextResponse.json({
      success: true,
      data: {
        slot: {
          id: slot.id,
          kategori: slot.kategori,
          tanggal: slot.tanggal,
          jam: slot.jam,
          kuota: slot.kuota,
          aktif: slot.aktif,
        },
        peserta: sesi.map((x) => ({
          sesiId: x.id,
          status: x.status,
          kehadiran: x.kehadiran,
          alasanTidakHadir: x.alasanTidakHadir,
          absenAt: x.absenAt,
          suhuMinat: x.suhuMinat,
          hasilTags: Array.isArray(x.hasilTags) ? x.hasilTags : [],
          hasilCatatan: x.hasilCatatan,
          pendaftaran: {
            id: x.pendaftaran.id,
            nama: x.pendaftaran.nama,
            whatsapp: x.pendaftaran.whatsapp,
            email: x.pendaftaran.email,
            posisiKonsultasi: x.pendaftaran.posisiKonsultasi,
            aksesAktif: !!x.pendaftaran.aksesAktifAt,
          },
        })),
      },
    });
  } catch (error) {
    console.error("GET /api/admin/absensi/[id] error:", error);
    return fail("Terjadi kesalahan server.", 500);
  }
}
