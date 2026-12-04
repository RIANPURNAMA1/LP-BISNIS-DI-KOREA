import { NextRequest, NextResponse } from "next/server";
import { jalankanPengingatBayar } from "@/lib/pengingat-bayar";

export const dynamic = "force-dynamic";

/**
 * Pemicu manual pengingat "waktu bayar habis" (opsional).
 * Pengingat sudah berjalan otomatis tiap menit di dalam server (instrumentation.node.ts);
 * endpoint ini hanya untuk memicu dari luar bila diperlukan, dengan header:
 *   Authorization: Bearer <CRON_SECRET>
 * Tiap peserta tetap hanya diingatkan sekali.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { success: false, error: "CRON_SECRET belum diatur." },
      { status: 503 }
    );
  }
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ success: false, error: "Tidak diizinkan." }, { status: 401 });
  }

  const hasil = await jalankanPengingatBayar();
  return NextResponse.json({ success: true, ...hasil });
}
