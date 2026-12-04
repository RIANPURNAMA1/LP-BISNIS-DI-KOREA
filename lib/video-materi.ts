/**
 * Video materi tambahan (jumlah bebas, maks. MAKS_MATERI) di bawah video pengarahan utama.
 * Aman dipakai di komponen client: tidak mengakses database.
 * Disimpan di tabel `pengaturan` sebagai JSON pada kunci KEY_VIDEO_MATERI.
 */

export const KEY_VIDEO_MATERI = "peserta_video_materi";
export const MAKS_MATERI = 50;
export const MAKS_JUDUL = 120;
export const MAKS_DESKRIPSI = 300;

export type VideoMateri = {
  judul: string;
  deskripsi: string;
  url: string;
  /** Gambar sampul unggahan admin (/api/thumbnail/...). Kosong = otomatis. */
  thumbnail: string;
};

export const MATERI_KOSONG: VideoMateri = { judul: "", deskripsi: "", url: "", thumbnail: "" };

/** Thumbnail hasil unggahan admin yang valid. */
export function validThumbnail(raw: string): boolean {
  return /^\/api\/thumbnail\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(raw.trim());
}

/** Daftar materi tersimpan, urut sesuai admin. Item tanpa video diabaikan. */
export function parseMateri(raw: string | null | undefined): VideoMateri[] {
  let list: unknown = [];
  try {
    list = JSON.parse(raw || "[]");
  } catch {
    list = [];
  }
  const arr = Array.isArray(list) ? list : [];
  return arr
    .map((item) => {
      const x = (item ?? {}) as Partial<VideoMateri>;
      const thumbnail = String(x.thumbnail ?? "").trim();
      return {
        judul: String(x.judul ?? "").trim().slice(0, MAKS_JUDUL),
        deskripsi: String(x.deskripsi ?? "").trim().slice(0, MAKS_DESKRIPSI),
        url: String(x.url ?? "").trim(),
        thumbnail: validThumbnail(thumbnail) ? thumbnail : "",
      };
    })
    .filter((m) => m.url)
    .slice(0, MAKS_MATERI);
}

export type SumberVideo =
  | { kind: "youtube"; id: string }
  | { kind: "vimeo"; id: string }
  | { kind: "file"; src: string };

/** Kenali jenis video dari URL (file upload, YouTube, atau Vimeo). */
export function sumberVideo(raw: string): SumberVideo | null {
  const value = raw.trim();
  if (!value) return null;
  if (/^\/api\/video\/[A-Za-z0-9._-]+\.(mp4|webm|ogg|mov|m4v)$/i.test(value))
    return { kind: "file", src: value };
  try {
    const u = new URL(value);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtu.be" && /^\/[\w-]+$/.test(u.pathname))
      return { kind: "youtube", id: u.pathname.slice(1) };
    if (host === "youtube.com" || host === "m.youtube.com") {
      const v = u.pathname === "/watch" ? u.searchParams.get("v") : null;
      if (v && /^[\w-]+$/.test(v)) return { kind: "youtube", id: v };
      const m = u.pathname.match(/^\/(?:embed|shorts)\/([\w-]+)/);
      if (m) return { kind: "youtube", id: m[1] };
    }
    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const m = u.pathname.match(/(\d+)\/?$/);
      if (m) return { kind: "vimeo", id: m[1] };
    }
  } catch {
    /* URL tidak valid */
  }
  return null;
}

/** URL embed untuk pemutar biasa (boleh di-skip). Default autoplay; false untuk pratinjau admin. */
export function embedUrl(s: SumberVideo, autoplay = true): string {
  const ap = autoplay ? 1 : 0;
  if (s.kind === "youtube")
    return `https://www.youtube-nocookie.com/embed/${s.id}?autoplay=${ap}&rel=0&modestbranding=1&playsinline=1`;
  if (s.kind === "vimeo") return `https://player.vimeo.com/video/${s.id}?autoplay=${ap}&playsinline=1`;
  return s.src;
}

/** Thumbnail otomatis (hanya YouTube). Selain itu "" dan UI memakai pratinjau lain. */
export function thumbnailOtomatis(s: SumberVideo | null): string {
  return s?.kind === "youtube" ? `https://i.ytimg.com/vi/${s.id}/hqdefault.jpg` : "";
}

/** Gambar sampul materi: thumbnail admin, lalu thumbnail otomatis YouTube. "" = pakai pratinjau lain. */
export function sampulMateri(m: Pick<VideoMateri, "url" | "thumbnail">): string {
  return m.thumbnail || thumbnailOtomatis(sumberVideo(m.url));
}
