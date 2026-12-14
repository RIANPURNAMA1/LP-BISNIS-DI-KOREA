// Status Peserta otomatis, dihitung dari data yang sudah ada (bukan diisi manual).
// Aman dipakai di client maupun server (tanpa Prisma).

export type StatusPesertaKey = "leads" | "join" | "waiting" | "jadwal" | "hadir" | "tidak_hadir";

export const STATUS_PESERTA: Record<StatusPesertaKey, { label: string; tone: string }> = {
  leads: { label: "Leads", tone: "bg-slate-100 text-slate-600" },
  join: { label: "Join Program", tone: "bg-emerald-50 text-emerald-700" },
  waiting: { label: "Waiting List BP", tone: "bg-amber-50 text-amber-700" },
  jadwal: { label: "Jadwal BP", tone: "bg-[#0052A4]/10 text-[#0052A4]" },
  hadir: { label: "Hadir BP", tone: "bg-emerald-600 text-white" },
  tidak_hadir: { label: "Tidak Hadir BP", tone: "bg-rose-50 text-rose-700" },
};

/** Nilai kolom `kehadiran` di jadwal_sesi. */
export const KEHADIRAN = ["", "hadir", "tidak_hadir"] as const;
export type Kehadiran = (typeof KEHADIRAN)[number];

/** Jadwal yang masih berlaku (belum dibatalkan/ditolak). */
const JADWAL_AKTIF = ["menunggu", "dikonfirmasi", "selesai", "tidak_hadir"];
/** Waitinglist yang masih menunggu slot. */
const WAITING_AKTIF = ["menunggu", "diproses"];

/**
 * Urutan prioritas (paling jauh progresnya yang dipakai):
 * 0. Sudah diabsen admin di jadwal BP → Hadir BP / Tidak Hadir BP
 * 1. Sudah pilih jadwal konsultasi → Jadwal BP
 * 2. Jadwal penuh, masuk waitinglist → Waiting List BP
 * 3. Sudah bayar (akses aktif) → Join Program
 * 4. Baru isi form → Leads
 */
export function hitungStatusPeserta(p: {
  aksesAktifAt?: string | Date | null;
  jadwalStatus?: string | null;
  waitingStatus?: string | null;
  kehadiran?: string | null;
}): StatusPesertaKey {
  const jadwalBerlaku = !!p.jadwalStatus && JADWAL_AKTIF.includes(p.jadwalStatus);
  if (jadwalBerlaku && p.kehadiran === "hadir") return "hadir";
  if (jadwalBerlaku && p.kehadiran === "tidak_hadir") return "tidak_hadir";
  if (p.jadwalStatus && JADWAL_AKTIF.includes(p.jadwalStatus)) return "jadwal";
  if (p.waitingStatus && WAITING_AKTIF.includes(p.waitingStatus)) return "waiting";
  if (p.aksesAktifAt) return "join";
  return "leads";
}

export const statusPesertaLabel = (k: StatusPesertaKey | null | undefined) =>
  STATUS_PESERTA[k ?? "leads"]?.label ?? STATUS_PESERTA.leads.label;
