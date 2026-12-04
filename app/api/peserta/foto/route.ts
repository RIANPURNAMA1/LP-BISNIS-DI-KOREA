import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requirePeserta } from "@/lib/guard";
import { FOTO_DIR, FOTO_MAKS, FOTO_PREFIX, formatGambar, namaFoto } from "@/lib/foto-profil";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const fail = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

async function hapusFile(url: string | null | undefined) {
  const name = namaFoto(url);
  if (name) await unlink(path.join(FOTO_DIR, name)).catch(() => undefined);
}

/** POST — peserta mengunggah / mengganti foto profil sendiri (JPG, PNG, WebP, maks. 2 MB). */
export async function POST(req: Request) {
  try {
    const peserta = await requirePeserta();
    if (!peserta) return fail("Tidak terautentikasi.", 401);

    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!file || typeof file === "string" || !("arrayBuffer" in file))
      return fail("Pilih foto terlebih dahulu.");
    const blob = file as Blob;
    if (blob.size > FOTO_MAKS) return fail("Ukuran foto maksimal 2 MB.");

    const buf = Buffer.from(await blob.arrayBuffer());
    const ext = formatGambar(buf);
    if (!ext) return fail("Format foto harus JPG, PNG, atau WebP.");

    await mkdir(FOTO_DIR, { recursive: true });
    const fileName = `${randomUUID()}.${ext}`;
    await writeFile(path.join(FOTO_DIR, fileName), buf);
    const url = `${FOTO_PREFIX}${fileName}`;

    const lama = await prisma.pendaftaran.findUnique({
      where: { id: peserta.id },
      select: { fotoProfil: true },
    });
    await prisma.pendaftaran.update({ where: { id: peserta.id }, data: { fotoProfil: url } });
    await hapusFile(lama?.fotoProfil);

    return NextResponse.json({ success: true, fotoUrl: url });
  } catch (error) {
    console.error("POST /api/peserta/foto error:", error);
    return fail("Gagal mengunggah foto. Coba lagi.", 500);
  }
}

/** DELETE — hapus foto profil (kembali ke inisial nama). */
export async function DELETE() {
  try {
    const peserta = await requirePeserta();
    if (!peserta) return fail("Tidak terautentikasi.", 401);
    const lama = await prisma.pendaftaran.findUnique({
      where: { id: peserta.id },
      select: { fotoProfil: true },
    });
    await prisma.pendaftaran.update({ where: { id: peserta.id }, data: { fotoProfil: null } });
    await hapusFile(lama?.fotoProfil);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/peserta/foto error:", error);
    return fail("Terjadi kesalahan server.", 500);
  }
}
