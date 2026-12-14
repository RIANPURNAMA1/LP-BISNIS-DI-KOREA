import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";

export const dynamic = "force-dynamic";

/** Jumlah peserta sudah bayar yang belum dihubungi (untuk badge sidebar). */
export async function GET() {
  try {
    if (!(await requireAdmin())) {
      return NextResponse.json({ success: false, error: "Tidak terautentikasi." }, { status: 401 });
    }
    const count = await prisma.pendaftaran.count({
      where: { aksesAktifAt: { not: null }, followUpStatus: "" },
    });
    return NextResponse.json({ success: true, count });
  } catch (e) {
    console.error("GET /api/admin/follow-up/count error:", e);
    return NextResponse.json({ success: false, error: "Terjadi kesalahan server." }, { status: 500 });
  }
}
