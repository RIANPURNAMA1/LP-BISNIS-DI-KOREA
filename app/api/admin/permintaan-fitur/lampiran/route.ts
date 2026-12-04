import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/guard";
import { EKSTENSI_LAMPIRAN, LAMPIRAN_PREFIX, MAKS_LAMPIRAN } from "@/lib/permintaan-fitur";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const DIR = path.join(process.cwd(), "storage", "permintaan-fitur");

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/** POST — unggah lampiran (gambar/dokumen) untuk deskripsi permintaan. */
export async function POST(req: NextRequest) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);

    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!file || typeof file === "string" || !("arrayBuffer" in file))
      return fail("Pilih file terlebih dahulu.", 400);

    const blob = file as Blob & { name?: string };
    const nama = blob.name ?? "";
    const ext = nama.split(".").pop()?.toLowerCase() ?? "";
    if (!EKSTENSI_LAMPIRAN.includes(ext))
      return fail(`Format .${ext || "?"} tidak didukung. Gunakan gambar, PDF, Office, CSV/TXT, ZIP, atau video.`, 400);
    if (blob.size > MAKS_LAMPIRAN) return fail("Ukuran file maksimal 20 MB.", 400);
    if (blob.size === 0) return fail("File kosong.", 400);

    await mkdir(DIR, { recursive: true });
    // Nama asli tidak dipakai di disk; ekstensi sudah divalidasi daftar putih.
    const fileName = `${randomUUID()}.${ext}`;
    await writeFile(path.join(DIR, fileName), Buffer.from(await blob.arrayBuffer()));

    return NextResponse.json({ success: true, url: `${LAMPIRAN_PREFIX}${fileName}`, nama });
  } catch (e) {
    console.error("POST /api/admin/permintaan-fitur/lampiran error:", e);
    return fail("Gagal mengunggah file. Coba lagi.", 500);
  }
}
