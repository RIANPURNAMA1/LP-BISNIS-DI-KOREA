import { unlink } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import {
  KEY_VIDEO_THUMB,
  KEY_VIDEO_URL,
  THUMB_PREFIX,
  VIDEO_UPLOAD_PREFIX,
  isUploadedVideo,
  validVideoUrl,
} from "@/lib/jadwal";
import {
  KEY_VIDEO_MATERI,
  MAKS_DESKRIPSI,
  MAKS_JUDUL,
  MAKS_MATERI,
  parseMateri,
  validThumbnail,
  type VideoMateri,
} from "@/lib/video-materi";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VIDEO_DIR = path.join(process.cwd(), "storage", "video");
const THUMB_DIR = path.join(process.cwd(), "storage", "thumbnail");
const fail = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

async function hapusFile(url: string) {
  if (isUploadedVideo(url)) {
    const name = url.slice(VIDEO_UPLOAD_PREFIX.length);
    if (/^[A-Za-z0-9._-]+\.(mp4|webm|ogg|mov|m4v)$/i.test(name))
      await unlink(path.join(VIDEO_DIR, name)).catch(() => undefined);
  } else if (url.startsWith(THUMB_PREFIX)) {
    const name = url.slice(THUMB_PREFIX.length);
    if (/^[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(name))
      await unlink(path.join(THUMB_DIR, name)).catch(() => undefined);
  }
}

/**
 * PUT — simpan seluruh daftar video materi (urutan = urutan tampil di ruang member).
 * Body: { materi: { judul, deskripsi, url, thumbnail }[] }. Daftar kosong boleh.
 */
export async function PUT(req: NextRequest) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);

    const body = await req.json().catch(() => null);
    if (!Array.isArray(body?.materi)) return fail("Data video materi tidak valid.");
    const input = body.materi as unknown[];
    if (input.length > MAKS_MATERI) return fail(`Maksimal ${MAKS_MATERI} video materi.`);

    const materi: VideoMateri[] = [];
    for (let i = 0; i < input.length; i++) {
      const x = (input[i] ?? {}) as Partial<VideoMateri>;
      const judul = String(x.judul ?? "").trim();
      const deskripsi = String(x.deskripsi ?? "").trim();
      const url = String(x.url ?? "").trim();
      const thumbnail = String(x.thumbnail ?? "").trim();
      const no = i + 1;
      if (!judul) return fail(`Judul video materi ${no} wajib diisi.`);
      if (judul.length > MAKS_JUDUL) return fail(`Judul video materi ${no} maksimal ${MAKS_JUDUL} karakter.`);
      if (deskripsi.length > MAKS_DESKRIPSI)
        return fail(`Deskripsi video materi ${no} maksimal ${MAKS_DESKRIPSI} karakter.`);
      if (!url || !validVideoUrl(url))
        return fail(`Video materi ${no} harus berupa file upload, link YouTube, atau Vimeo.`);
      if (thumbnail && !validThumbnail(thumbnail)) return fail(`Thumbnail video materi ${no} tidak valid.`);
      materi.push({ judul, deskripsi, url, thumbnail });
    }

    const rows = await prisma.pengaturan.findMany({
      where: { key: { in: [KEY_VIDEO_MATERI, KEY_VIDEO_URL, KEY_VIDEO_THUMB] } },
    });
    const m = new Map(rows.map((r) => [r.key, r.value.trim()]));
    const value = JSON.stringify(materi);
    await prisma.pengaturan.upsert({
      where: { key: KEY_VIDEO_MATERI },
      create: { key: KEY_VIDEO_MATERI, value },
      update: { value },
    });

    // Hapus file lama (video/thumbnail) yang tidak lagi dipakai siapa pun.
    const dipakai = new Set<string>([
      m.get(KEY_VIDEO_URL) ?? "",
      m.get(KEY_VIDEO_THUMB) ?? "",
      ...materi.flatMap((x) => [x.url, x.thumbnail]),
    ]);
    for (const lama of parseMateri(m.get(KEY_VIDEO_MATERI))) {
      for (const url of [lama.url, lama.thumbnail]) {
        if (url && !dipakai.has(url)) await hapusFile(url);
      }
    }

    return NextResponse.json({ success: true, materi });
  } catch (error) {
    console.error("PUT /api/admin/video/materi error:", error);
    return fail("Terjadi kesalahan server.", 500);
  }
}
