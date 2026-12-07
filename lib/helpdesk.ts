// Integrasi Help Desk (helpdesk-next).
// Cukup isi 2 env di bawah; kosongkan SITE_KEY untuk mematikan widget tanpa mengubah kode.
//   NEXT_PUBLIC_HELPDESK_URL=https://helpdesk.domainanda.id
//   NEXT_PUBLIC_HELPDESK_SITE_KEY=lpk_xxx   (Dashboard Help Desk → Situs & Integrasi)
// Label tombol, kategori, siapa yang melihat tombol, dll diatur dari dashboard Help Desk.

export const HELPDESK_URL = (process.env.NEXT_PUBLIC_HELPDESK_URL || "").replace(/\/+$/, "");
export const HELPDESK_SITE_KEY = process.env.NEXT_PUBLIC_HELPDESK_SITE_KEY || "";
export const HELPDESK_AKTIF = Boolean(HELPDESK_URL && HELPDESK_SITE_KEY);

export type HelpDeskKategori = "bantuan" | "perbaikan" | "fitur" | "konten";
export type HelpDeskPrioritas = "rendah" | "sedang" | "tinggi" | "kritis";

export type HelpDeskOpen = {
  tab?: "baru" | "saya";
  kategori?: HelpDeskKategori;
  bagian?: string;
  judul?: string;
  deskripsi?: string;
  prioritas?: HelpDeskPrioritas;
};

export type HelpDeskUser = { nama?: string; kontak?: string; tim?: boolean };

type Perintah = ["open", HelpDeskOpen?] | ["close"] | ["identify", HelpDeskUser] | ["reset"];

declare global {
  interface Window {
    HelpDesk?: { push: (cmd: Perintah) => unknown } | Perintah[];
  }
}

/** Kirim perintah ke widget. Aman dipanggil sebelum widget selesai dimuat (masuk antrean). */
function kirim(cmd: Perintah) {
  if (typeof window === "undefined" || !HELPDESK_AKTIF) return;
  window.HelpDesk = window.HelpDesk || [];
  window.HelpDesk.push(cmd);
}

export const helpdesk = {
  /** Buka form tiket, mis. helpdesk.open({ kategori: "fitur", bagian: "Dokumentasi kegiatan" }) */
  open: (opts: HelpDeskOpen = {}) => kirim(["open", opts]),
  close: () => kirim(["close"]),
  /** Isi otomatis nama & kontak. tim: true = admin/tim internal (lihat aturan tampil di dashboard). */
  identify: (user: HelpDeskUser) => kirim(["identify", user]),
  reset: () => kirim(["reset"]),
};
