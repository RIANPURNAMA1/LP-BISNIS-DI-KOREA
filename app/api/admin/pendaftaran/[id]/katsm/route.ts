import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { bersihkanRef } from "@/lib/katsm-ref";
import { kirimPembayaranKeKatsm, kirimPendaftaranKeKatsm } from "@/lib/katsm-webhook";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });

/**
 * Tautkan pendaftar ke member KAT SM secara manual (mis. pendaftar lama yang kode ref-nya hilang),
 * lalu kirim ulang data pendaftaran (dan pembayaran yang sudah dikonfirmasi) ke KAT SM.
 * Body: { ref?: string }. Tanpa ref = hanya kirim ulang dengan kode yang sudah tersimpan.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const id = parseInt(params.id, 10);
    if (!Number.isFinite(id)) return fail("ID tidak valid.");
    const body = (await req.json().catch(() => ({}))) as { ref?: string };

    const p = await prisma.pendaftaran.findUnique({ where: { id }, select: { id: true, katsmRef: true } });
    if (!p) return fail("Data tidak ditemukan.", 404);

    if (body.ref !== undefined) {
      const ref = bersihkanRef(body.ref);
      if (!ref) return fail("Kode member tidak valid (huruf/angka, maks. 20 karakter).");
      // Kode yang sudah terkirim ke KAT SM tidak diganti: lead/order di KAT SM sudah milik member itu.
      if (p.katsmRef && p.katsmRef !== ref) return fail(`Pendaftar sudah tertaut ke member ${p.katsmRef}.`, 409);
      const base = process.env.KATSM_URL || "http://localhost:3100";
      const cek = await fetch(`${base}/api/v1/affiliates/${ref}`, { cache: "no-store", signal: AbortSignal.timeout(5000) }).catch(() => null);
      if (!cek?.ok) return fail(cek ? `Kode member ${ref} tidak ditemukan / belum disetujui di KAT SM.` : "KAT SM tidak bisa dihubungi. Cek KATSM_URL.", cek ? 404 : 502);
      await prisma.pendaftaran.update({ where: { id }, data: { katsmRef: ref } });
    } else if (!p.katsmRef) {
      return fail("Pendaftar belum tertaut ke member mana pun.");
    }

    const terkirim = await kirimPendaftaranKeKatsm(id);
    if (!terkirim) return fail("Kode tersimpan, tetapi gagal mengirim ke KAT SM. Cek KATSM_URL & KATSM_WEBHOOK_SECRET lalu klik Kirim ulang.", 502);
    const bayar = await prisma.pembayaranKonsultasi.findFirst({ where: { pendaftaranId: id, status: "dikonfirmasi" }, orderBy: { id: "desc" }, select: { id: true } });
    const lunas = bayar ? await kirimPembayaranKeKatsm(bayar.id) : null;
    return NextResponse.json({ success: true, lunas });
  } catch (e) {
    console.error("POST /api/admin/pendaftaran/[id]/katsm error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}
