"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  History,
  ListFilter,
  Loader2,
  MessageSquarePlus,
  Search,
  Send,
  Trash2,
  Wrench,
  ExternalLink,
  X,
  type LucideIcon,
} from "lucide-react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { FITUR_DOKUMENTASI, MENU_DOKUMENTASI, fiturBaru, type FiturDoc } from "@/lib/dokumentasi-fitur";
import {
  JENIS_PERMINTAAN,
  LABEL_JENIS,
  LABEL_PRIORITAS,
  LABEL_STATUS,
  MAKS_CATATAN,
  MAKS_JUDUL,
  PRIORITAS_PERMINTAAN,
  STATUS_PERMINTAAN,
  ringkasDeskripsi,
  type JenisPermintaan,
  type PrioritasPermintaan,
  type StatusPermintaan,
} from "@/lib/permintaan-fitur";

// Editor memuat library besar & hanya jalan di browser, jadi dimuat saat dibutuhkan.
const EditorDeskripsi = dynamic(() => import("@/components/editor/EditorDeskripsi"), {
  ssr: false,
  loading: () => (
    <div className="flex h-32 items-center justify-center text-xs text-slate-400">
      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Memuat editor…
    </div>
  ),
});

type Permintaan = {
  id: number;
  jenis: JenisPermintaan;
  menu: string;
  fitur: string;
  judul: string;
  deskripsi: string;
  prioritas: PrioritasPermintaan;
  status: StatusPermintaan;
  catatanDeveloper: string;
  pengaju: string;
  cardId: string | null;
  cardUrl: string;
  selesaiAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type RiwayatItem = {
  kunci: string;
  tanggal: string;
  judul: string;
  jenis?: JenisPermintaan;
  status?: StatusPermintaan;
  catatan?: string;
};

type Tab = "dokumentasi" | "permintaan";
type Msg = { ok: boolean; text: string } | null;

const PER_HALAMAN = 10;
const DUA_MINGGU = 14 * 86400000;

const field =
  "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0052A4] focus:outline-none focus:ring-2 focus:ring-[#0052A4]/20";
const lbl = "mb-1 block text-xs font-semibold text-slate-600";
const pillPrimary =
  "inline-flex h-10 items-center gap-2 rounded-full bg-[#0052A4] px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#004080] disabled:cursor-not-allowed disabled:opacity-60";
const pillSelect =
  "h-11 w-full cursor-pointer appearance-none truncate rounded-full border bg-white py-0 pl-4 pr-9 text-sm font-medium shadow-none outline-none transition-colors focus:ring-0";

// Gaya tabel mengikuti halaman Data Pendaftar.
const thBase =
  "sticky top-0 z-10 whitespace-nowrap border-y border-r border-slate-200 bg-slate-100 px-3 py-3 font-medium";
const thFirst =
  "sticky top-0 z-10 w-14 rounded-l-lg border-y border-l border-r border-slate-200 bg-slate-100 px-4 py-3 font-medium";
const thLast =
  "sticky right-0 top-0 z-20 whitespace-nowrap border-y border-l border-slate-200 bg-slate-100 px-3 py-3 text-right font-medium";
const tdBase = "border-b border-r border-slate-200 bg-white px-3 py-3.5 group-hover:bg-slate-50";
const tdFirst = "border-b border-l border-r border-slate-200 bg-white px-4 py-3.5 text-slate-400";
const tdLast =
  "sticky right-0 z-10 whitespace-nowrap border-b border-l border-slate-200 bg-white px-3 py-3.5 text-right group-hover:bg-slate-50";

const WARNA_STATUS: Record<StatusPermintaan, string> = {
  baru: "bg-sky-50 text-sky-700",
  diproses: "bg-amber-50 text-amber-700",
  selesai: "bg-emerald-50 text-emerald-700",
  ditolak: "bg-slate-100 text-slate-600",
};
const WARNA_PRIORITAS: Record<PrioritasPermintaan, string> = {
  rendah: "bg-slate-100 text-slate-600",
  sedang: "bg-amber-50 text-amber-700",
  tinggi: "bg-rose-50 text-rose-600",
};

const tgl = (v: string) =>
  new Date(v).toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" });
const waktu = (v: string) =>
  new Date(v).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });

function Badge({ cls, children }: { cls: string; children: React.ReactNode }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}>
      {children}
    </span>
  );
}

function AksiIkon({
  icon: Icon,
  label,
  onClick,
  aktif,
  bahaya,
  disabled,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  aktif?: boolean;
  bahaya?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={aktif}
      disabled={disabled}
      onClick={onClick}
      className={`inline-grid h-8 w-8 place-items-center rounded-full transition-colors disabled:opacity-40 ${
        aktif
          ? "bg-[#0052A4]/10 text-[#0052A4]"
          : bahaya
            ? "text-slate-500 hover:bg-red-50 hover:text-red-600"
            : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
      }`}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

function PilihPill({
  value,
  onChange,
  label,
  children,
  aktif,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  children: React.ReactNode;
  aktif: boolean;
}) {
  return (
    <div className="relative w-full sm:w-56">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className={`${pillSelect} ${aktif ? "border-[#0052A4]/40 text-[#0052A4]" : "border-slate-200 text-slate-600"}`}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
    </div>
  );
}

function KotakCari({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="flex h-11 w-full items-center gap-2 rounded-full border border-slate-200 bg-white pl-4 pr-1.5 transition-colors focus-within:border-[#0052A4]/50 sm:max-w-sm">
      <ListFilter className="h-4 w-4 shrink-0 text-slate-400" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-slate-900 placeholder:text-slate-400 shadow-none outline-none focus:border-0 focus:shadow-none focus:outline-none focus:ring-0"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Hapus pencarian"
          className="grid h-7 w-7 place-items-center rounded-full text-slate-400 hover:bg-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      ) : (
        <span className="grid h-8 w-8 place-items-center rounded-full bg-[#0052A4]/10 text-[#0052A4]">
          <Search className="h-4 w-4" />
        </span>
      )}
    </div>
  );
}

function DaftarRiwayat({ items }: { items: RiwayatItem[] }) {
  if (items.length === 0)
    return <p className="text-xs text-slate-500">Belum ada riwayat perbaikan untuk fitur ini.</p>;
  return (
    <ol className="space-y-2.5 border-l-2 border-slate-200 pl-3.5">
      {items.map((r) => (
        <li key={r.kunci} className="relative">
          <span className="absolute -left-[1.15rem] top-1.5 h-2 w-2 rounded-full bg-[#0052A4]" />
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500">{tgl(r.tanggal)}</span>
            {r.status && <Badge cls={WARNA_STATUS[r.status]}>{LABEL_STATUS[r.status]}</Badge>}
            {r.jenis && <Badge cls="bg-slate-100 text-slate-600">{LABEL_JENIS[r.jenis]}</Badge>}
          </div>
          <p className="text-[13px] font-medium text-slate-800">{r.judul}</p>
          {r.catatan && <p className="text-xs text-slate-500">Catatan developer: {r.catatan}</p>}
        </li>
      ))}
    </ol>
  );
}

function StatusFitur({ f, s }: { f: FiturDoc; s?: "diproses" | "selesai" }) {
  return (
    <div className="flex flex-wrap gap-1">
      <Badge cls="bg-emerald-50 text-emerald-700">Aktif</Badge>
      {fiturBaru(f) && <Badge cls="bg-sky-50 text-sky-700">Baru</Badge>}
      {s === "diproses" && <Badge cls="bg-amber-50 text-amber-700">Dalam perbaikan</Badge>}
      {s === "selesai" && <Badge cls="bg-violet-50 text-violet-700">Diperbarui</Badge>}
    </div>
  );
}

export default function DokumentasiPage() {
  const [tab, setTab] = useState<Tab>("dokumentasi");
  const [msg, setMsg] = useState<Msg>(null);
  const [list, setList] = useState<Permintaan[]>([]);
  const [loading, setLoading] = useState(true);

  const [cari, setCari] = useState("");
  const [menuFilter, setMenuFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [halaman, setHalaman] = useState(1);
  const [buka, setBuka] = useState<string | null>(null);

  // formulir (modal)
  const [form, setForm] = useState(false);
  const [jenis, setJenis] = useState<JenisPermintaan>("perbaikan");
  const [prioritas, setPrioritas] = useState<PrioritasPermintaan>("sedang");
  const [fiturId, setFiturId] = useState("");
  const [judul, setJudul] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [catatan, setCatatan] = useState<Record<number, string>>({});
  const [bekerja, setBekerja] = useState<number | null>(null);
  const [hapusTarget, setHapusTarget] = useState<Permintaan | null>(null);

  const muat = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/permintaan-fitur", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error();
      setList(json.data);
    } catch {
      setMsg({ ok: false, text: "Gagal memuat permintaan perbaikan." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  // Status mengikuti Task Manager: segarkan tiap 30 detik saat tab terlihat & saat kembali ke tab.
  useEffect(() => {
    const segarkan = () => {
      if (document.visibilityState === "visible") muat();
    };
    const t = setInterval(segarkan, 30000);
    document.addEventListener("visibilitychange", segarkan);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", segarkan);
    };
  }, [muat]);

  useEffect(() => {
    if (!msg?.ok) return;
    const t = setTimeout(() => setMsg(null), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  useEffect(() => {
    if (!form) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setForm(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [form]);

  const statusFitur = useMemo(() => {
    const m = new Map<string, "diproses" | "selesai">();
    const sekarang = Date.now();
    for (const p of list) {
      if (!p.fitur) continue;
      if (p.status === "diproses") m.set(p.fitur, "diproses");
      else if (p.status === "selesai" && !m.has(p.fitur) && sekarang - Date.parse(p.selesaiAt ?? p.updatedAt) <= DUA_MINGGU)
        m.set(p.fitur, "selesai");
    }
    return m;
  }, [list]);

  const riwayatFitur = useMemo(() => {
    const m = new Map<string, RiwayatItem[]>();
    for (const f of FITUR_DOKUMENTASI) {
      const bawaan: RiwayatItem[] = (f.riwayat ?? []).map((r) => ({
        kunci: `b-${r.tanggal}-${r.catatan}`,
        tanggal: `${r.tanggal}T00:00:00+07:00`,
        judul: r.catatan,
      }));
      const minta: RiwayatItem[] = list
        .filter((p) => p.fitur === f.id)
        .map((p) => ({
          kunci: `p-${p.id}`,
          tanggal: p.status === "selesai" ? (p.selesaiAt ?? p.updatedAt) : p.createdAt,
          judul: p.judul,
          jenis: p.jenis,
          status: p.status,
          catatan: p.catatanDeveloper,
        }));
      m.set(f.id, [...bawaan, ...minta].sort((a, b) => Date.parse(b.tanggal) - Date.parse(a.tanggal)));
    }
    return m;
  }, [list]);

  const fiturTampil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return FITUR_DOKUMENTASI.filter(
      (f) =>
        (!menuFilter || f.menu === menuFilter) &&
        (!q || `${f.fitur} ${f.penjelasan} ${f.menu}`.toLowerCase().includes(q)),
    );
  }, [cari, menuFilter]);

  const permintaanTampil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return list.filter(
      (p) =>
        (!statusFilter || p.status === statusFilter) &&
        (!q || `${p.judul} ${ringkasDeskripsi(p.deskripsi).teks} ${p.menu} ${p.pengaju}`.toLowerCase().includes(q)),
    );
  }, [list, cari, statusFilter]);

  const terbuka = list.filter((p) => p.status === "baru" || p.status === "diproses").length;
  const hrefMenu = (nama: string) => MENU_DOKUMENTASI.find((m) => m.nama === nama)?.href;

  const total = tab === "dokumentasi" ? fiturTampil.length : permintaanTampil.length;
  const totalHalaman = Math.max(1, Math.ceil(total / PER_HALAMAN));
  const hal = Math.min(halaman, totalHalaman);
  const awal = (hal - 1) * PER_HALAMAN;
  const fiturHalaman = fiturTampil.slice(awal, awal + PER_HALAMAN);
  const permintaanHalaman = permintaanTampil.slice(awal, awal + PER_HALAMAN);

  function ganti<T>(set: (v: T) => void) {
    return (v: T) => {
      set(v);
      setHalaman(1);
      setBuka(null);
    };
  }

  function pindahTab(t: Tab) {
    setTab(t);
    setCari("");
    setHalaman(1);
    setBuka(null);
  }

  function mintaPerbaikan(f?: FiturDoc) {
    setFiturId(f?.id ?? "");
    setJenis(f ? "perbaikan" : "fitur_baru");
    setFormError("");
    setForm(true);
  }

  async function kirim(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    const f = FITUR_DOKUMENTASI.find((x) => x.id === fiturId);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/permintaan-fitur", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jenis, prioritas, judul, deskripsi, menu: f?.menu ?? "", fitur: f?.id ?? "" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFormError(json.error ?? "Gagal mengirim permintaan.");
        return;
      }
      setJudul("");
      setDeskripsi("");
      setFiturId("");
      setPrioritas("sedang");
      setForm(false);
      setMsg({
        ok: true,
        text: json.taskManager?.ok
          ? "Permintaan terkirim dan sudah masuk ke Task Manager."
          : "Permintaan tersimpan, tetapi belum masuk ke Task Manager. Kirim ulang dari detail permintaan.",
      });
      await muat();
    } catch {
      setFormError("Tidak dapat terhubung ke server.");
    } finally {
      setSaving(false);
    }
  }

  async function ubah(id: number, data: { status?: StatusPermintaan; catatanDeveloper?: string }, ok: string) {
    setBekerja(id);
    try {
      const res = await fetch(`/api/admin/permintaan-fitur/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMsg({ ok: false, text: json.error ?? "Gagal menyimpan." });
        return;
      }
      setList((prev) => prev.map((p) => (p.id === id ? json.data : p)));
      setMsg({ ok: true, text: ok });
    } catch {
      setMsg({ ok: false, text: "Tidak dapat terhubung ke server." });
    } finally {
      setBekerja(null);
    }
  }

  async function kirimUlang(id: number, ulang = false) {
    setBekerja(id);
    try {
      const res = await fetch(`/api/admin/permintaan-fitur/${id}/kirim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ulang }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMsg({ ok: false, text: json.error ?? "Gagal mengirim ke Task Manager." });
        return;
      }
      setList((prev) => prev.map((p) => (p.id === id ? json.data : p)));
      setMsg({ ok: true, text: "Terkirim ke Task Manager." });
    } catch {
      setMsg({ ok: false, text: "Tidak dapat terhubung ke server." });
    } finally {
      setBekerja(null);
    }
  }

  async function hapus() {
    const p = hapusTarget;
    if (!p) return;
    setBekerja(p.id);
    try {
      const res = await fetch(`/api/admin/permintaan-fitur/${p.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMsg({ ok: false, text: json.error ?? "Gagal menghapus." });
        return;
      }
      setList((prev) => prev.filter((x) => x.id !== p.id));
      setMsg({ ok: true, text: "Permintaan dihapus." });
    } finally {
      setBekerja(null);
      setHapusTarget(null);
    }
  }

  const tabCls = (aktif: boolean) =>
    `flex shrink-0 items-center gap-2 rounded-t-xl px-3.5 py-2 text-sm transition-colors ${
      aktif ? "bg-white font-semibold text-[#0052A4] shadow-sm" : "bg-white/60 font-medium text-slate-500 hover:bg-white"
    }`;

  return (
    <div className="flex h-[calc(100vh-6.5rem)] min-h-[520px] flex-col gap-4">
      {msg && (
        <div
          role={msg.ok ? "status" : "alert"}
          className={`flex shrink-0 items-start gap-2 rounded-lg px-3.5 py-2.5 text-sm font-medium shadow-sm ring-1 ${
            msg.ok ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-red-50 text-red-700 ring-red-200"
          }`}
        >
          {msg.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <span className="flex-1">{msg.text}</span>
          <button type="button" onClick={() => setMsg(null)} className="shrink-0 text-xs font-semibold opacity-60 hover:opacity-100">
            Tutup
          </button>
        </div>
      )}

      {/* Tab */}
      <div className="flex shrink-0 items-center gap-2 overflow-x-auto px-1 pb-1">
        <button type="button" onClick={() => pindahTab("dokumentasi")} className={tabCls(tab === "dokumentasi")}>
          <BookOpen className="h-4 w-4" />
          Dokumentasi fitur
          <span className="rounded-full bg-[#0052A4] px-2 py-0.5 text-[11px] font-semibold text-white">
            {FITUR_DOKUMENTASI.length}
          </span>
        </button>
        <button type="button" onClick={() => pindahTab("permintaan")} className={tabCls(tab === "permintaan")}>
          <Wrench className="h-4 w-4" />
          Permintaan perbaikan
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold text-white ${
              terbuka > 0 ? "bg-amber-500" : "bg-slate-400"
            }`}
          >
            {list.length}
          </span>
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/60">
        {/* Toolbar */}
        <div className="flex shrink-0 flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <KotakCari
            value={cari}
            onChange={ganti(setCari)}
            placeholder={tab === "dokumentasi" ? "Cari fitur atau penjelasan…" : "Cari judul, deskripsi, pengaju…"}
          />
          {tab === "dokumentasi" ? (
            <PilihPill value={menuFilter} onChange={ganti(setMenuFilter)} label="Filter menu" aktif={!!menuFilter}>
              <option value="">Semua menu</option>
              {MENU_DOKUMENTASI.map((m) => (
                <option key={m.nama} value={m.nama}>
                  {m.nama}
                </option>
              ))}
            </PilihPill>
          ) : (
            <PilihPill value={statusFilter} onChange={ganti(setStatusFilter)} label="Filter status" aktif={!!statusFilter}>
              <option value="">Semua status</option>
              {STATUS_PERMINTAAN.map((s) => (
                <option key={s} value={s}>
                  {LABEL_STATUS[s]}
                </option>
              ))}
            </PilihPill>
          )}
          <button type="button" onClick={() => mintaPerbaikan()} className={`${pillPrimary} sm:ml-auto`}>
            <MessageSquarePlus className="h-4 w-4" />
            Ajukan permintaan
          </button>
        </div>

        {/* Isi */}
        {tab === "permintaan" && loading ? (
          <div className="flex flex-1 items-center justify-center">
            <div className="h-7 w-7 animate-spin rounded-full border-4 border-slate-200 border-t-[#0052A4]" />
          </div>
        ) : total === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-5 py-16 text-center">
            {tab === "dokumentasi" ? <BookOpen className="h-8 w-8 text-slate-300" /> : <Wrench className="h-8 w-8 text-slate-300" />}
            <p className="mt-3 text-sm text-slate-500">
              {cari || menuFilter || statusFilter
                ? "Tidak ada data yang cocok dengan pencarian."
                : tab === "dokumentasi"
                  ? "Belum ada dokumentasi."
                  : "Belum ada permintaan perbaikan."}
            </p>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto pl-3">
            {tab === "dokumentasi" ? (
              <table className="w-full border-separate border-spacing-0 text-left text-[13px]">
                <thead>
                  <tr className="text-xs font-medium text-slate-500">
                    <th className={thFirst}>No</th>
                    <th className={thBase}>Menu</th>
                    <th className={thBase}>Fitur</th>
                    <th className={thBase}>Penjelasan</th>
                    <th className={thBase}>Status</th>
                    <th className={thBase}>Diperbarui</th>
                    <th className={thLast}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {fiturHalaman.map((f, i) => {
                    const jml = riwayatFitur.get(f.id)?.length ?? 0;
                    const terbukaRiwayat = buka === f.id;
                    return (
                      <Fragment key={f.id}>
                        <tr className="group align-top">
                          <td className={tdFirst}>{awal + i + 1}</td>
                          <td className={`${tdBase} whitespace-nowrap`}>
                            {hrefMenu(f.menu) ? (
                              <Link href={hrefMenu(f.menu)!} className="font-medium text-[#0052A4] hover:underline">
                                {f.menu}
                              </Link>
                            ) : (
                              f.menu
                            )}
                          </td>
                          <td className={`${tdBase} min-w-[10rem] font-medium text-slate-900`}>{f.fitur}</td>
                          <td className={`${tdBase} min-w-[18rem] max-w-[26rem] text-slate-600`}>{f.penjelasan}</td>
                          <td className={tdBase}>
                            <StatusFitur f={f} s={statusFitur.get(f.id)} />
                          </td>
                          <td className={`${tdBase} whitespace-nowrap text-slate-500`}>{tgl(`${f.diperbarui}T00:00:00+07:00`)}</td>
                          <td className={tdLast}>
                            <div className="inline-flex items-center gap-0.5">
                              <AksiIkon
                                icon={History}
                                label={`Riwayat perbaikan${jml ? ` (${jml})` : ""}`}
                                aktif={terbukaRiwayat}
                                onClick={() => setBuka(terbukaRiwayat ? null : f.id)}
                              />
                              {jml > 0 && <span className="mr-1 text-[11px] font-semibold text-slate-500">{jml}</span>}
                              <AksiIkon icon={MessageSquarePlus} label="Minta perbaikan" onClick={() => mintaPerbaikan(f)} />
                            </div>
                          </td>
                        </tr>
                        {terbukaRiwayat && (
                          <tr>
                            <td colSpan={7} className="border-b border-l border-r border-slate-200 bg-slate-50/70 px-6 py-3.5">
                              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                Riwayat perbaikan · {f.fitur}
                              </p>
                              <DaftarRiwayat items={riwayatFitur.get(f.id) ?? []} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className="w-full border-separate border-spacing-0 text-left text-[13px]">
                <thead>
                  <tr className="text-xs font-medium text-slate-500">
                    <th className={thFirst}>No</th>
                    <th className={thBase}>Judul</th>
                    <th className={thBase}>Jenis</th>
                    <th className={thBase}>Prioritas</th>
                    <th className={thBase}>Status</th>
                    <th className={thBase}>Menu</th>
                    <th className={thBase}>Diajukan</th>
                    <th className={thLast}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {permintaanHalaman.map((p, i) => {
                    const kunci = `p${p.id}`;
                    const terbukaDetail = buka === kunci;
                    const draf = catatan[p.id] ?? p.catatanDeveloper;
                    return (
                      <Fragment key={p.id}>
                        <tr className="group align-top">
                          <td className={tdFirst}>{awal + i + 1}</td>
                          <td className={`${tdBase} min-w-[14rem] max-w-[22rem]`}>
                            <button
                              type="button"
                              onClick={() => setBuka(terbukaDetail ? null : kunci)}
                              className="text-left font-medium text-slate-900 hover:text-[#0052A4]"
                            >
                              {p.judul}
                            </button>
                          </td>
                          <td className={`${tdBase} whitespace-nowrap text-slate-600`}>{LABEL_JENIS[p.jenis]}</td>
                          <td className={tdBase}>
                            <Badge cls={WARNA_PRIORITAS[p.prioritas]}>{LABEL_PRIORITAS[p.prioritas]}</Badge>
                          </td>
                          <td className={tdBase}>
                            <Badge cls={WARNA_STATUS[p.status]}>{LABEL_STATUS[p.status]}</Badge>
                            {p.status === "selesai" && p.selesaiAt && (
                              <span className="mt-1 block whitespace-nowrap text-[11px] text-slate-400">
                                {tgl(p.selesaiAt)}
                              </span>
                            )}
                          </td>
                          <td className={`${tdBase} whitespace-nowrap text-slate-600`}>{p.menu || "-"}</td>
                          <td className={`${tdBase} whitespace-nowrap text-slate-500`}>
                            {waktu(p.createdAt)}
                            {p.pengaju && <span className="block text-[11px] text-slate-400">{p.pengaju}</span>}
                          </td>
                          <td className={tdLast}>
                            <div className="inline-flex items-center gap-0.5">
                              <AksiIkon
                                icon={ChevronDown}
                                label="Detail & tanggapan"
                                aktif={terbukaDetail}
                                onClick={() => setBuka(terbukaDetail ? null : kunci)}
                              />
                              <AksiIkon icon={Trash2} label="Hapus" bahaya disabled={bekerja === p.id} onClick={() => setHapusTarget(p)} />
                            </div>
                          </td>
                        </tr>
                        {terbukaDetail && (
                          <tr>
                            <td colSpan={8} className="border-b border-l border-r border-slate-200 bg-slate-50/70 px-6 py-4">
                              <div className="rounded-lg bg-white py-1 ring-1 ring-slate-200/70">
                                <EditorDeskripsi key={`v${p.id}`} readOnly value={p.deskripsi} />
                              </div>
                              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-semibold text-slate-500">Task Manager:</span>
                                {p.cardId ? (
                                  <>
                                    <Badge cls="bg-emerald-50 text-emerald-700">Terkirim</Badge>
                                    {p.cardUrl && (
                                      <a
                                        href={p.cardUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 font-medium text-[#0052A4] hover:underline"
                                      >
                                        Buka board <ExternalLink className="h-3 w-3" />
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      disabled={bekerja === p.id}
                                      onClick={() => {
                                        if (window.confirm("Buat kartu baru di tujuan saat ini? Kartu lama tetap ada di Task Manager.")) kirimUlang(p.id, true);
                                      }}
                                      className="font-medium text-slate-500 hover:text-[#0052A4] hover:underline disabled:opacity-50"
                                    >
                                      Kirim ulang ke tujuan saat ini
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <Badge cls="bg-slate-100 text-slate-600">Belum terkirim</Badge>
                                    <button
                                      type="button"
                                      disabled={bekerja === p.id}
                                      onClick={() => kirimUlang(p.id)}
                                      className="font-medium text-[#0052A4] hover:underline disabled:opacity-50"
                                    >
                                      Kirim ke Task Manager
                                    </button>
                                  </>
                                )}
                              </div>
                              <div className="mt-3 grid gap-2 sm:grid-cols-[10rem_1fr_auto] sm:items-center">
                                <select
                                  aria-label="Status permintaan"
                                  value={p.status}
                                  disabled={bekerja === p.id}
                                  onChange={(e) => ubah(p.id, { status: e.target.value as StatusPermintaan }, "Status diperbarui.")}
                                  className={field}
                                >
                                  {STATUS_PERMINTAAN.map((s) => (
                                    <option key={s} value={s}>
                                      {LABEL_STATUS[s]}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  aria-label="Catatan developer"
                                  value={draf}
                                  maxLength={MAKS_CATATAN}
                                  onChange={(e) => setCatatan((prev) => ({ ...prev, [p.id]: e.target.value }))}
                                  placeholder="Catatan / balasan developer"
                                  className={field}
                                />
                                <button
                                  type="button"
                                  disabled={bekerja === p.id || draf === p.catatanDeveloper}
                                  onClick={() => ubah(p.id, { catatanDeveloper: draf }, "Catatan disimpan.")}
                                  className="inline-flex h-10 items-center justify-center rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                >
                                  Simpan catatan
                                </button>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Footer / paginasi */}
        {!(tab === "permintaan" && loading) && (
          <div className="flex h-[57px] shrink-0 flex-col items-center justify-between gap-2 border-t border-slate-100 px-4 text-xs text-slate-500 sm:flex-row">
            <span>
              {total === 0
                ? `0 ${tab === "dokumentasi" ? "fitur" : "permintaan"}`
                : `${awal + 1}–${awal + (tab === "dokumentasi" ? fiturHalaman.length : permintaanHalaman.length)} dari ${total} ${
                    tab === "dokumentasi" ? "fitur" : "permintaan"
                  }`}
            </span>
            {totalHalaman > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHalaman(Math.max(1, hal - 1))}
                  disabled={hal === 1}
                  className="grid h-8 w-8 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  aria-label="Sebelumnya"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span>
                  Halaman <b className="text-slate-700">{hal}</b> dari <b className="text-slate-700">{totalHalaman}</b>
                </span>
                <button
                  type="button"
                  onClick={() => setHalaman(Math.min(totalHalaman, hal + 1))}
                  disabled={hal === totalHalaman}
                  className="grid h-8 w-8 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  aria-label="Berikutnya"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal formulir */}
      {form && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4"
          onMouseDown={(e) => e.target === e.currentTarget && setForm(false)}
        >
          <form
            onSubmit={kirim}
            role="dialog"
            aria-modal="true"
            aria-label="Permintaan baru"
            className="max-h-[92vh] w-full max-w-3xl space-y-3 overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Ajukan permintaan</h2>
              <button type="button" onClick={() => setForm(false)} aria-label="Tutup" className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="pf-jenis" className={lbl}>Jenis</label>
                <select id="pf-jenis" value={jenis} onChange={(e) => setJenis(e.target.value as JenisPermintaan)} className={field}>
                  {JENIS_PERMINTAAN.map((j) => (
                    <option key={j} value={j}>{LABEL_JENIS[j]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pf-prioritas" className={lbl}>Prioritas</label>
                <select id="pf-prioritas" value={prioritas} onChange={(e) => setPrioritas(e.target.value as PrioritasPermintaan)} className={field}>
                  {PRIORITAS_PERMINTAAN.map((p) => (
                    <option key={p} value={p}>{LABEL_PRIORITAS[p]}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="pf-fitur" className={lbl}>Fitur terkait</label>
              <select id="pf-fitur" value={fiturId} onChange={(e) => setFiturId(e.target.value)} className={field}>
                <option value="">Tidak ada / fitur baru</option>
                {FITUR_DOKUMENTASI.map((f) => (
                  <option key={f.id} value={f.id}>{f.menu} — {f.fitur}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pf-judul" className={lbl}>Judul</label>
              <input id="pf-judul" value={judul} maxLength={MAKS_JUDUL} onChange={(e) => setJudul(e.target.value)} placeholder="Ringkasan singkat permintaan" className={field} required />
            </div>
            <div>
              <span className={lbl}>Deskripsi</span>
              <EditorDeskripsi onChange={setDeskripsi} onError={setFormError} />
              <p className="mt-1 text-[11px] text-slate-500">
                Ketik <b>/</b> untuk menyisipkan judul, daftar, kode, gambar, atau file (maks. 20 MB per file). Tanpa batas
                panjang tulisan.
              </p>
            </div>
            {formError && <p role="alert" className="text-xs font-medium text-red-600">{formError}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setForm(false)} className="inline-flex h-10 items-center rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
                Batal
              </button>
              <button type="submit" disabled={saving} className={pillPrimary}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Kirim
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={hapusTarget !== null}
        title="Hapus permintaan?"
        description="Permintaan ini akan dihapus permanen."
        detail={hapusTarget?.judul}
        loading={bekerja !== null && bekerja === hapusTarget?.id}
        onConfirm={hapus}
        onCancel={() => setHapusTarget(null)}
      />
    </div>
  );
}
