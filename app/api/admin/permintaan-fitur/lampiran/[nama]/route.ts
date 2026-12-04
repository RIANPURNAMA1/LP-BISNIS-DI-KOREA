import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/guard";
import { EKSTENSI_LAMPIRAN } from "@/lib/permintaan-fitur";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const DIR = path.join(process.cwd(), "storage", "permintaan-fitur");

const MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  pdf: "application/pdf",
};
// Hanya gambar/video/PDF yang boleh tampil langsung; sisanya selalu diunduh.
const INLINE = new Set(["jpg", "jpeg", "png", "webp", "gif", "mp4", "webm", "mov", "pdf"]);

/** GET — sajikan lampiran (khusus admin). */
export async function GET(_req: NextRequest, { params }: { params: { nama: string } }) {
  if (!(await requireAdmin()))
    return NextResponse.json({ success: false, error: "Tidak terautentikasi." }, { status: 401 });

  const nama = params.nama;
  const m = /^[A-Za-z0-9-]+\.([a-z0-9]+)$/.exec(nama);
  const ext = m?.[1]?.toLowerCase() ?? "";
  if (!m || !EKSTENSI_LAMPIRAN.includes(ext))
    return NextResponse.json({ success: false, error: "File tidak ditemukan." }, { status: 404 });

  try {
    const data = await readFile(path.join(DIR, nama));
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": MIME[ext] ?? "application/octet-stream",
        "Content-Disposition": INLINE.has(ext) ? "inline" : `attachment; filename="${nama}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ success: false, error: "File tidak ditemukan." }, { status: 404 });
  }
}
