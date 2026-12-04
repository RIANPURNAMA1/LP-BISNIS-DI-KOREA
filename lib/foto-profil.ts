import path from "node:path";

/** Foto profil peserta disimpan di storage/foto-profil dan dilayani lewat /api/foto-profil/<file>. */
export const FOTO_DIR = path.join(process.cwd(), "storage", "foto-profil");
export const FOTO_PREFIX = "/api/foto-profil/";
export const FOTO_NAME_RE = /^[A-Za-z0-9-]+\.(jpg|png|webp)$/;
export const FOTO_MAKS = 2 * 1024 * 1024; // 2 MB

export const FOTO_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/** Kenali format gambar dari isi file (bukan dari nama/MIME kiriman browser). */
export function formatGambar(buf: Buffer): "jpg" | "png" | "webp" | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (
    buf.length >= 8 &&
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return "png";
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  )
    return "webp";
  return null;
}

/** Nama file dari URL foto tersimpan, atau null bila bukan foto unggahan yang valid. */
export function namaFoto(url: string | null | undefined): string | null {
  if (!url?.startsWith(FOTO_PREFIX)) return null;
  const name = url.slice(FOTO_PREFIX.length);
  return FOTO_NAME_RE.test(name) ? name : null;
}
