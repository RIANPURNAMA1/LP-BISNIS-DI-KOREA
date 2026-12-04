import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/guard";
import { verifikasiPembayaran } from "@/lib/pembayaran-verifikasi";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

/** Verifikasi / tolak pembayaran. PUT { status: "dikonfirmasi" | "ditolak", catatan?: string } */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())?.user) return fail("Tidak terautentikasi.", 401);

    const id = parseInt(params.id, 10);
    if (!Number.isFinite(id)) return fail("ID pembayaran tidak valid.");

    const body = await req.json().catch(() => null);
    const status = String(body?.status ?? "");
    if (status !== "dikonfirmasi" && status !== "ditolak")
      return fail("Status harus dikonfirmasi atau ditolak.");
    const catatan = String(body?.catatan ?? "").trim().slice(0, 500);
    if (status === "ditolak" && !catatan)
      return fail("Catatan penolakan wajib diisi agar peserta bisa memperbaiki bukti.");

    const hasil = await verifikasiPembayaran({ id, status, catatan, oleh: "admin" });
    if (!hasil) return fail("Data pembayaran tidak ditemukan.", 404);

    return NextResponse.json({
      success: true,
      data: hasil.updated,
      emailTerkirim: hasil.emailTerkirim,
    });
  } catch (e) {
    console.error("PUT /api/admin/pembayaran/[id] error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}
