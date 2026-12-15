/**
 * Kode referral member KAT SM (?ref=) & visitor id (?vid=) yang dibawa link affiliate.
 * Link affiliate mengarah ke beranda, jadi keduanya disimpan di cookie (30 hari) oleh middleware
 * supaya tetap terbawa saat calon peserta klik "Daftar" dan mengisi /daftar.
 * Aman dipakai di edge (middleware), server, maupun browser.
 */
// Nama cookie beda dari cookie KAT SM (katsm_vid, katsm_sid): di localhost kedua app berbagi cookie.
export const KATSM_REF_COOKIE = "bdk_katsm_ref";
export const KATSM_VID_COOKIE = "bdk_katsm_vid";
export const KATSM_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;

export const REF_RE = /^[A-Z0-9]{1,20}$/;
export const VID_RE = /^[a-f0-9]{1,64}$/;

export const bersihkanRef = (v: string | null | undefined) => {
  const r = (v ?? "").trim().toUpperCase();
  return REF_RE.test(r) ? r : null;
};
export const bersihkanVid = (v: string | null | undefined) => {
  const r = (v ?? "").trim().toLowerCase();
  return VID_RE.test(r) ? r : null;
};

/** Baca cookie dari document.cookie (browser). */
export function bacaCookie(nama: string): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${nama}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}
