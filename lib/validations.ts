import { z } from "zod";

/** Kategori konsultasi lanjutan A–D. Dipakai form peserta, admin, dan slot jadwal. */
export const POSISI_KONSULTASI = ["A", "B", "C", "D"] as const;
export type PosisiKonsultasi = (typeof POSISI_KONSULTASI)[number];

/** Jenis kelamin pendaftar. */
export const JENIS_KELAMIN = ["laki_laki", "perempuan"] as const;
export type JenisKelamin = (typeof JENIS_KELAMIN)[number];
export const LABEL_JENIS_KELAMIN: Record<string, string> = {
  laki_laki: "Laki-laki",
  perempuan: "Perempuan",
};

/** Visa Korea & paspor pendaftar. */
export const VISA_STATUS = ["belum", "multiple", "single"] as const;
export const LABEL_VISA_STATUS: Record<string, string> = {
  belum: "Belum punya visa",
  multiple: "Visa multiple entry",
  single: "Visa single entry",
};
export const PASPOR_STATUS = ["belum", "sudah"] as const;
export const LABEL_PASPOR_STATUS: Record<string, string> = { belum: "Belum punya paspor", sudah: "Sudah punya paspor" };
const tglOpsional = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid.").optional().or(z.literal("")).default("");

/** Pendidikan terakhir pendaftar. */
export const PENDIDIKAN_TERAKHIR = ["SD", "SMP", "SMA/SMK", "D3", "S1", "S2", "S3"] as const;
export type PendidikanTerakhir = (typeof PENDIDIKAN_TERAKHIR)[number];

// ─── Validasi Pendaftaran (dari formulir) ────────────────────────
export const pendaftaranSchema = z.object({
  nama: z
    .string()
    .min(1, "Nama wajib diisi.")
    .max(255, "Nama terlalu panjang."),
  jenisKelamin: z.enum(JENIS_KELAMIN, {
    message: "Jenis kelamin wajib dipilih.",
  }),
  pendidikan: z.enum(PENDIDIKAN_TERAKHIR, {
    message: "Pendidikan terakhir wajib dipilih.",
  }),
  whatsapp: z
    .string()
    .min(1, "Nomor WhatsApp wajib diisi.")
    .regex(
      /^\+?[0-9][0-9\s-]{6,24}$/,
      "Masukkan nomor WhatsApp yang valid, contoh +62 812 3456 7890."
    ),
  email: z
    .string()
    .min(1, "Email wajib diisi.")
    .email("Masukkan alamat email yang valid."),
  // Untuk domisili Indonesia, kota/daerah disimpan di kolom kabupaten.
  // Kolom provinsi/kecamatan/desa boleh kosong (data lama tetap didukung).
  provinsi: z.string().optional().default(""),
  kabupaten: z.string().min(1, "Kota/Daerah domisili wajib diisi."),
  kecamatan: z.string().optional().default(""),
  desa: z.string().optional().default(""),
  alamat: z.string().optional().default(""),
  status: z.string().min(1, "Status wajib dipilih."),
  ide: z.string().min(1, "Kesiapan bisnis wajib dipilih."),
  cerita: z.string().optional().default(""),
  pendapatan: z.string().optional().default(""),
  tujuan: z
    .array(z.string())
    .min(1, "Pilih minimal satu tujuan."),
  sumber: z.string().optional().default(""),
  // Visa & paspor (opsional di API agar klien lama tetap jalan; formulir web mewajibkannya).
  visaStatus: z.enum(VISA_STATUS).optional().or(z.literal("")).default(""),
  visaBerlakuSampai: tglOpsional,
  pasporStatus: z.enum(PASPOR_STATUS).optional().or(z.literal("")).default(""),
  pasporBerlakuSampai: tglOpsional,
  wilayah: z.enum(["jabodetabek", "luar_jabodetabek", "luar_negeri"], {
    message: "Wilayah domisili wajib dipilih.",
  }),
  // Atribusi affiliate KAT SM (opsional, dari query string tautan affiliate).
  katsmRef: z.string().regex(/^[A-Za-z0-9]{1,20}$/).optional(),
  katsmVid: z.string().regex(/^[a-f0-9]{1,64}$/).optional(),
  katsmSource: z.string().max(100).optional(),
  password: z
    .string()
    .min(8, "Password minimal 8 karakter.")
    .max(72, "Password maksimal 72 karakter."),
}).superRefine((v, ctx) => {
  if ((v.visaStatus === "multiple" || v.visaStatus === "single") && !v.visaBerlakuSampai)
    ctx.addIssue({ code: "custom", path: ["visaBerlakuSampai"], message: "Masa berlaku visa wajib diisi." });
  if (v.pasporStatus === "sudah" && !v.pasporBerlakuSampai)
    ctx.addIssue({ code: "custom", path: ["pasporBerlakuSampai"], message: "Masa berlaku paspor wajib diisi." });
});

export type PendaftaranInput = z.infer<typeof pendaftaranSchema>;

// ─── Validasi Login ──────────────────────────────────────────────
export const loginSchema = z.object({
  email: z.string().min(1, "Email wajib diisi.").email("Email tidak valid."),
  password: z.string().min(1, "Password wajib diisi."),
});

export type LoginInput = z.infer<typeof loginSchema>;

// ─── Validasi Query Params ───────────────────────────────────────
export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(10000).default(20),
  search: z.string().optional().default(""),
  event: z.string().optional().default(""),
  // Kategori konsultasi A–D (posisiKonsultasi); kosong = semua kategori.
  kategori: z.string().optional().default(""),
  // "1" = hanya pendaftar yang sudah submit konfirmasi meeting lanjutan.
  meeting: z.string().optional().default(""),
  // "belum" = akses belum aktif dan belum ada bukti bayar yang menunggu verifikasi.
  bayar: z.string().optional().default(""),
  sort: z
    .enum(["id", "nama", "email", "provinsi", "status", "createdAt", "created_at"])
    .transform((val) => (val === "created_at" ? "createdAt" : val))
    .default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export type ListQuery = z.infer<typeof listQuerySchema>;

// ─── Kolom `tujuan` ──────────────────────────────────────────────
// Di database disimpan sebagai teks JSON (contoh: ["A","B"]),
// di aplikasi dipakai sebagai array string.
export function serializeTujuan(tujuan: string[]): string {
  return JSON.stringify(tujuan);
}

export function parseTujuan(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(String);
    return [String(parsed)];
  } catch {
    return [value];
  }
}

// ─── Password peserta ────────────────────────────────────────────
export const passwordSchema = z
  .string()
  .min(8, "Password minimal 8 karakter.")
  .max(72, "Password maksimal 72 karakter.");

// ─── Jadwal sesi ─────────────────────────────────────────────────
export const jadwalSchema = z.object({
  tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid."),
  jam: z.string().regex(/^\d{2}:\d{2}$/, "Jam tidak valid."),
  catatan: z.string().max(500, "Catatan maksimal 500 karakter.").optional().default(""),
});

// ─── Slot jadwal yang ditetapkan admin ───────────────────────────
/** Metode Business Presentation per slot. */
export const METODE_BP = ["online", "offline"] as const;
export type MetodeBP = (typeof METODE_BP)[number];

/** Link https opsional; string kosong → null (menghapus link). */
const linkOpsional = (label: string) =>
  z
    .string()
    .trim()
    .max(500, `${label} maksimal 500 karakter.`)
    .refine((v) => v === "" || /^https:\/\/[^\s]+$/i.test(v), `${label} harus diawali https:// dan tanpa spasi.`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

/** Teks opsional; string kosong → null. */
const teksOpsional = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter.`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

export const jadwalSlotSchema = z.object({
  kategori: z.enum(POSISI_KONSULTASI, { message: "Pilih kategori A–D." }).default("A"),
  tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid."),
  jam: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Jam tidak valid."),
  kuota: z.coerce.number().int().min(1, "Kuota minimal 1.").max(50, "Kuota maksimal 50.").default(5),
  metode: z.enum(METODE_BP, { message: "Pilih metode BP: online atau offline." }).optional(),
  // Link Zoom (slot online) opsional; string kosong = hapus link (null)
  zoomLink: linkOpsional("Link Zoom"),
  // Slot offline: nama tempat & alamat wajib (dicek di route), link Maps opsional
  lokasiNama: teksOpsional(150, "Nama tempat"),
  lokasiAlamat: teksOpsional(500, "Alamat"),
  mapsLink: linkOpsional("Link Google Maps"),
});

/**
 * Rapikan data lokasi sesuai metode slot: online hanya menyimpan link Zoom, offline hanya lokasi.
 * Mengembalikan pesan error bila slot offline belum punya nama tempat / alamat.
 */
export function rapikanMetodeSlot(d: {
  metode: MetodeBP;
  zoomLink: string | null;
  lokasiNama: string | null;
  lokasiAlamat: string | null;
  mapsLink: string | null;
}): { ok: true; data: typeof d } | { ok: false; error: string } {
  if (d.metode === "online") {
    return { ok: true, data: { ...d, lokasiNama: null, lokasiAlamat: null, mapsLink: null } };
  }
  if (!d.lokasiNama) return { ok: false, error: "Slot offline wajib diisi nama tempat." };
  if (!d.lokasiAlamat) return { ok: false, error: "Slot offline wajib diisi alamat lengkap." };
  return { ok: true, data: { ...d, zoomLink: null } };
}

// ─── Konfirmasi konsultasi lanjutan (opsi A–D) ───────────────────
export const konsultasiPosisiSchema = z
  .object({
    posisi: z.enum(POSISI_KONSULTASI, { message: "Pilih salah satu posisi." }),
    ijazahS1: z.boolean().default(false),
  })
  .refine((v) => v.posisi !== "D" || v.ijazahS1, {
    message: "Opsi D wajib memiliki ijazah S1.",
    path: ["ijazahS1"],
  });

// ─── Waitinglist ─────────────────────────────────────────────────
export const waitinglistSchema = z.object({
  catatan: z.string().max(500, "Catatan maksimal 500 karakter.").optional().default(""),
});
