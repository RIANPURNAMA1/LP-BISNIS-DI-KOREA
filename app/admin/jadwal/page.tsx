"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Pencil,
  Plus,
  Power,
  Trash2,
  Users,
  UserCheck,
  ExternalLink,
  ClipboardCheck,
  Video,
  MapPin,
  Navigation,
  Globe,
  Copy,
  Check,
} from "lucide-react";
import { formatTanggal, STATUS_LABEL } from "@/lib/jadwal-format";
import { POSISI_OPSI, formatPosisi } from "@/lib/posisi";
import TambahPeserta from "./TambahPeserta";

type Slot = {
  id: number;
  kategori: string;
  tanggal: string;
  jam: string;
  kuota: number;
  aktif: boolean;
  terisi: number;
  sisa: number;
  /** Jam BP sudah dimulai: otomatis tertutup, tidak bisa dipilih peserta. */
  selesai?: boolean;
  /** online (Zoom) | offline (tatap muka). */
  metode?: string;
  /** Link Zoom meeting BP untuk slot online (opsional). */
  zoomLink?: string | null;
  lokasiNama?: string | null;
  lokasiAlamat?: string | null;
  mapsLink?: string | null;
};
type Metode = "online" | "offline";
type MetodeForm = { metode: Metode; zoomLink: string; lokasiNama: string; lokasiAlamat: string; mapsLink: string };
const METODE_KOSONG: MetodeForm = { metode: "online", zoomLink: "", lokasiNama: "", lokasiAlamat: "", mapsLink: "" };
const metodeDariSlot = (s: Slot): MetodeForm => ({
  metode: s.metode === "offline" ? "offline" : "online",
  zoomLink: s.zoomLink ?? "",
  lokasiNama: s.lokasiNama ?? "",
  lokasiAlamat: s.lokasiAlamat ?? "",
  mapsLink: s.mapsLink ?? "",
});
const metodePayload = (m: MetodeForm) => ({
  metode: m.metode,
  zoomLink: m.zoomLink.trim(),
  lokasiNama: m.lokasiNama.trim(),
  lokasiAlamat: m.lokasiAlamat.trim(),
  mapsLink: m.mapsLink.trim(),
});
type Peserta = {
  id: number;
  tanggal: string;
  jam: string;
  status: string;
  catatan: string | null;
  pendaftaran: {
    id: number;
    nama: string;
    whatsapp: string;
    email: string;
    posisiKonsultasi: string | null;
  };
};
type Waiting = {
  id: number;
  posisi: string | null;
  catatan: string | null;
  status: string;
  createdAt: string;
  pendaftaran: { id: number; nama: string; whatsapp: string; email: string };
};
type Msg = { ok: boolean; text: string } | null;

const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0052A4] focus:outline-none focus:ring-2 focus:ring-[#0052A4]/20";
const primary =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#0052A4] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#00438a] disabled:cursor-not-allowed disabled:opacity-60";
const secondary =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60";

export default function AdminJadwal() {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [peserta, setPeserta] = useState<Peserta[]>([]);
  const [waitinglist, setWaitinglist] = useState<Waiting[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const [kategori, setKategori] = useState("A");
  const [tanggal, setTanggal] = useState("");
  const [jam, setJam] = useState("09:00");
  const [kuota, setKuota] = useState(5);
  const [metodeBaru, setMetodeBaru] = useState<MetodeForm>(METODE_KOSONG);
  const [editId, setEditId] = useState<number | null>(null);
  const [editKategori, setEditKategori] = useState("A");
  const [editTanggal, setEditTanggal] = useState("");
  const [editJam, setEditJam] = useState("");
  const [editKuota, setEditKuota] = useState(5);
  const [editMetode, setEditMetode] = useState<MetodeForm>(METODE_KOSONG);
  const [disalin, setDisalin] = useState<number | null>(null);
  const [lihat, setLihat] = useState<number | null>(null);
  const [tab, setTab] = useState<"slot" | "waiting">("slot");
  const [filterKat, setFilterKat] = useState("semua");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, b, c] = await Promise.all([
        fetch("/api/admin/jadwal/slot", { cache: "no-store" }),
        fetch("/api/admin/jadwal", { cache: "no-store" }),
        fetch("/api/admin/waitinglist", { cache: "no-store" }),
      ]);
      const ja = await a.json();
      const jb = await b.json();
      const jc = await c.json();
      if (!a.ok || !b.ok || !c.ok) throw new Error(ja.error || jb.error || jc.error);
      setSlots(ja.data);
      setPeserta(jb.data);
      setWaitinglist(jc.data);
    } catch {
      setMsg({ ok: false, text: "Gagal memuat data jadwal." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function tambah(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/jadwal/slot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kategori, tanggal, jam, kuota, ...metodePayload(metodeBaru) }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Slot belum tersimpan.");
      setTanggal("");
      // Metode & lokasi dipertahankan agar mudah menambah beberapa slot di tempat yang sama; link Zoom dikosongkan.
      setMetodeBaru((m) => ({ ...m, zoomLink: "" }));
      setMsg({ ok: true, text: "Slot berhasil ditambahkan. Peserta bisa memilih jadwal ini." });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Slot belum tersimpan." });
    } finally {
      setSaving(false);
    }
  }

  function mulaiEdit(s: Slot) {
    setEditId(s.id);
    setEditKategori(s.kategori);
    setEditTanggal(s.tanggal);
    setEditJam(s.jam);
    setEditKuota(s.kuota);
    setEditMetode(metodeDariSlot(s));
    setMsg(null);
  }

  async function simpanEdit(e: React.FormEvent) {
    e.preventDefault();
    if (editId === null) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/jadwal/slot/${editId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kategori: editKategori,
          tanggal: editTanggal,
          jam: editJam,
          kuota: editKuota,
          ...metodePayload(editMetode),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Perubahan belum tersimpan.");
      setEditId(null);
      setMsg({ ok: true, text: "Slot berhasil diperbarui." });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Perubahan belum tersimpan." });
    } finally {
      setSaving(false);
    }
  }

  async function toggleAktif(s: Slot) {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/jadwal/slot/${s.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aktif: !s.aktif }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Status belum berubah.");
      setMsg({
        ok: true,
        text: s.aktif ? "Slot dinonaktifkan." : "Slot diaktifkan kembali.",
      });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Status belum berubah." });
    } finally {
      setSaving(false);
    }
  }

  async function hapus(s: Slot) {
    if (!confirm(`Hapus slot ${formatTanggal(s.tanggal, false)} pukul ${s.jam}?`)) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/jadwal/slot/${s.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Slot belum dihapus.");
      setMsg({ ok: true, text: "Slot dihapus." });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Slot belum dihapus." });
    } finally {
      setSaving(false);
    }
  }

  async function salinZoom(s: Slot) {
    if (!s.zoomLink) return;
    try {
      await navigator.clipboard.writeText(s.zoomLink);
      setDisalin(s.id);
      setTimeout(() => setDisalin((x) => (x === s.id ? null : x)), 1800);
    } catch {
      setMsg({ ok: false, text: "Gagal menyalin link. Salin manual lewat tombol ubah." });
    }
  }

  const slotTampil = slots.filter((s) => filterKat === "semua" || s.kategori === filterKat);
  const tabs: { key: "slot" | "waiting"; label: string; icon: typeof CalendarDays; jumlah: number }[] = [
    { key: "slot", label: "Slot jadwal", icon: CalendarDays, jumlah: slots.length },
    { key: "waiting", label: "Waitinglist", icon: Users, jumlah: waitinglist.length },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-base font-bold text-slate-900">Jadwal Business Presentation</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Atur slot jadwal tiap kategori A–D. Jadwal yang dipilih peserta langsung dikonfirmasi, dan
            bila semua slot penuh peserta masuk waitinglist.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {/* Shortcut ke Data Pendaftar → Business Presentation → Lihat jadwal (slot yang sudah lewat). */}
          <Link
            href="/admin/pendaftaran?tab=jadwal&waktu=lewat"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#0052A4] px-4 text-sm font-semibold text-white hover:bg-[#004080]"
          >
            <UserCheck className="h-4 w-4" /> Peserta yang sudah ikut BP
          </Link>
          {/* Shortcut ke halaman Absensi BP (tandai hadir / tidak hadir per slot). */}
          <Link
            href="/admin/absensi"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[#0052A4]/30 bg-white px-4 text-sm font-semibold text-[#0052A4] hover:bg-[#0052A4]/5"
          >
            <ClipboardCheck className="h-4 w-4" /> Absensi BP
          </Link>
        </div>
      </header>

      {msg && (
        <div
          role={msg.ok ? "status" : "alert"}
          className={`sticky top-2 z-30 flex items-start gap-2 rounded-lg px-3.5 py-2.5 text-sm font-medium shadow-sm ring-1 ${
            msg.ok
              ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
              : "bg-red-50 text-red-700 ring-red-200"
          }`}
        >
          {msg.ok ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span className="flex-1">{msg.text}</span>
          <button
            type="button"
            onClick={() => setMsg(null)}
            aria-label="Tutup pesan"
            className="shrink-0 text-xs font-semibold opacity-60 hover:opacity-100"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Tab */}
      <div role="tablist" aria-label="Bagian jadwal" className="flex gap-1 rounded-xl bg-slate-100 p-1">
        {tabs.map((t) => {
          const aktif = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={aktif}
              onClick={() => setTab(t.key)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                aktif ? "bg-white text-[#0052A4] shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  aktif ? "bg-[#0052A4]/10 text-[#0052A4]" : "bg-slate-200 text-slate-600"
                }`}
              >
                {t.jumlah}
              </span>
            </button>
          );
        })}
      </div>

      {tab === "slot" && (
        <div className="space-y-4">
          {/* Tambah slot */}
          <form onSubmit={tambah} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Plus className="h-4 w-4 text-[#0052A4]" /> Tambah slot baru
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-[1.4fr_1fr_0.8fr_0.6fr_auto]">
              <label className="col-span-2 block md:col-span-1">
                <span className="mb-1 block text-xs font-semibold text-slate-600">Kategori</span>
                <select required value={kategori} onChange={(e) => setKategori(e.target.value)} className={input}>
                  {POSISI_OPSI.map((o) => (
                    <option key={o.kode} value={o.kode}>
                      {formatPosisi(o.kode)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-600">Tanggal</span>
                <input type="date" required value={tanggal} onChange={(e) => setTanggal(e.target.value)} className={input} />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-600">Jam (WIB)</span>
                <input type="time" required value={jam} onChange={(e) => setJam(e.target.value)} className={input} />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-600">Kuota</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={kuota}
                  onChange={(e) => setKuota(Number(e.target.value))}
                  className={input}
                />
              </label>
              <div className="col-span-2 flex items-end md:col-span-1">
                <button type="submit" disabled={saving} className={`${primary} w-full`}>
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Tambah
                </button>
              </div>
            </div>
            <MetodeFields value={metodeBaru} onChange={setMetodeBaru} className="mt-4" />
            <p className="mt-2 text-[11px] text-slate-500">
              Kuota bawaan 5 peserta per slot. Link Zoom bisa diisi sekarang atau nanti lewat tombol ubah.
            </p>
          </form>

          {/* Daftar slot */}
          <section className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200/70">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
              <h2 className="text-sm font-bold text-slate-900">
                Slot tersedia <span className="font-medium text-slate-500">({slotTampil.length})</span>
              </h2>
              <div className="flex flex-wrap gap-1">
                {["semua", ...POSISI_OPSI.map((o) => o.kode)].map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFilterKat(k)}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                      filterKat === k
                        ? "bg-[#0052A4] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {k === "semua" ? "Semua" : k}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="grid h-28 place-items-center">
                <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
              </div>
            ) : slotTampil.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-slate-500">
                {slots.length === 0 ? "Belum ada slot. Tambahkan jadwal pertama di atas." : "Tidak ada slot di kategori ini."}
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {slotTampil.map((s) => {
                  const daftar = peserta.filter(
                    (p) =>
                      p.tanggal === s.tanggal &&
                      p.jam === s.jam &&
                      (p.pendaftaran.posisiKonsultasi ?? "A") === s.kategori,
                  );
                  const edit = editId === s.id;
                  const persen = s.kuota > 0 ? Math.min(100, Math.round((s.terisi / s.kuota) * 100)) : 0;
                  const penuh = s.sisa <= 0;
                  return (
                    <div key={s.id} className={`p-4 ${s.aktif ? "" : "bg-slate-50/60"}`}>
                      {edit ? (
                        <form onSubmit={simpanEdit} className="grid grid-cols-2 gap-3 md:grid-cols-[1.4fr_1fr_0.8fr_0.6fr_auto]">
                          <select
                            required
                            value={editKategori}
                            onChange={(e) => setEditKategori(e.target.value)}
                            className={`${input} col-span-2 md:col-span-1`}
                          >
                            {POSISI_OPSI.map((o) => (
                              <option key={o.kode} value={o.kode}>
                                {formatPosisi(o.kode)}
                              </option>
                            ))}
                          </select>
                          <input type="date" required value={editTanggal} onChange={(e) => setEditTanggal(e.target.value)} className={input} />
                          <input type="time" required value={editJam} onChange={(e) => setEditJam(e.target.value)} className={input} />
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={editKuota}
                            onChange={(e) => setEditKuota(Number(e.target.value))}
                            className={input}
                          />
                          <MetodeFields
                            value={editMetode}
                            onChange={setEditMetode}
                            className="col-span-2 md:order-last md:col-span-5"
                          />
                          <div className="col-span-2 flex gap-2 md:col-span-1">
                            <button type="submit" disabled={saving} className={primary}>
                              Simpan
                            </button>
                            <button type="button" onClick={() => setEditId(null)} className={secondary}>
                              Batal
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                            <span
                              title={formatPosisi(s.kategori)}
                              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#0052A4]/10 text-sm font-bold text-[#0052A4]"
                            >
                              {s.kategori}
                            </span>

                            <div className="min-w-[10rem] flex-1">
                              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-slate-900">
                                {formatTanggal(s.tanggal)} · {s.jam} WIB
                                {s.metode === "offline" ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-orange-700 ring-1 ring-orange-200">
                                    <MapPin className="h-3 w-3" /> Offline
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[#2D8CFF]/10 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-[#1a6fd6] ring-1 ring-[#2D8CFF]/20">
                                    <Video className="h-3 w-3" /> Online
                                  </span>
                                )}
                              </p>
                              <div className="mt-1.5 flex items-center gap-2">
                                <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-200">
                                  <div
                                    className={`h-full rounded-full ${penuh ? "bg-amber-500" : "bg-emerald-500"}`}
                                    style={{ width: `${persen}%` }}
                                  />
                                </div>
                                <span className="text-xs text-slate-500">
                                  <b className="text-slate-700">{s.terisi}</b>/{s.kuota} terisi
                                  {penuh && <span className="ml-1 font-semibold text-amber-700">· Penuh</span>}
                                </span>
                              </div>
                            </div>

                            <span
                              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                s.selesai ? "bg-slate-100 text-slate-500" : s.aktif ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-slate-600"
                              }`}
                              title={s.selesai ? "Jam BP sudah dimulai — otomatis tertutup untuk peserta" : undefined}
                            >
                              {s.selesai ? "Selesai" : s.aktif ? "Aktif" : "Nonaktif"}
                            </span>

                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => setLihat(lihat === s.id ? null : s.id)}
                                className={secondary}
                                aria-expanded={lihat === s.id}
                              >
                                <Users className="h-3.5 w-3.5" /> Peserta
                                <ChevronDown
                                  className={`h-3.5 w-3.5 transition-transform ${lihat === s.id ? "rotate-180" : ""}`}
                                />
                              </button>
                              <Link
                                href={`/admin/pendaftaran?tab=jadwal&slot=${s.id}`}
                                aria-label="Buka peserta slot ini di Data Pendaftar"
                                title="Buka di Data Pendaftar"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                              >
                                <ExternalLink className="h-4 w-4" />
                              </Link>
                              <button
                                onClick={() => mulaiEdit(s)}
                                aria-label="Ubah slot"
                                title="Ubah"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => toggleAktif(s)}
                                disabled={saving}
                                aria-label={s.aktif ? "Nonaktifkan slot" : "Aktifkan slot"}
                                title={s.aktif ? "Nonaktifkan" : "Aktifkan"}
                                className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors disabled:opacity-50 ${
                                  s.aktif
                                    ? "text-emerald-600 hover:bg-emerald-50"
                                    : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                }`}
                              >
                                <Power className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => hapus(s)}
                                disabled={saving}
                                aria-label="Hapus slot"
                                title="Hapus"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-red-500 transition-colors hover:bg-red-50 disabled:opacity-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center gap-2 sm:pl-14">
                            {s.metode === "offline" ? (
                              <div className="flex w-full min-w-0 items-start gap-2.5 rounded-xl bg-orange-50/60 px-3 py-2 ring-1 ring-orange-100 sm:w-auto sm:max-w-xl">
                                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-semibold text-slate-900">{s.lokasiNama || "Lokasi belum diisi"}</p>
                                  {s.lokasiAlamat && <p className="mt-0.5 break-words text-[11.5px] leading-snug text-slate-600">{s.lokasiAlamat}</p>}
                                </div>
                                {s.mapsLink && (
                                  <a
                                    href={s.mapsLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-orange-700 ring-1 ring-orange-200 transition-colors hover:bg-orange-50"
                                  >
                                    <Navigation className="h-3 w-3" /> Maps
                                  </a>
                                )}
                              </div>
                            ) : s.zoomLink ? (
                              <>
                                <a
                                  href={s.zoomLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={s.zoomLink}
                                  className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-[#2D8CFF]/10 px-3 py-1.5 text-xs font-semibold text-[#1a6fd6] ring-1 ring-[#2D8CFF]/20 transition-colors hover:bg-[#2D8CFF]/15"
                                >
                                  <Video className="h-3.5 w-3.5 shrink-0" />
                                  <span className="truncate sm:max-w-[22rem]">{s.zoomLink.replace(/^https:\/\//, "")}</span>
                                  <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => salinZoom(s)}
                                  className="inline-flex h-7 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50"
                                >
                                  {disalin === s.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                                  {disalin === s.id ? "Tersalin" : "Salin"}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => mulaiEdit(s)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-100"
                              >
                                <Video className="h-3.5 w-3.5" /> Belum ada link Zoom — tambahkan
                              </button>
                            )}
                          </div>

                          {lihat === s.id && (
                            <div className="mt-3 rounded-lg bg-slate-50 p-3">
                              {daftar.length === 0 ? (
                                <p className="text-sm text-slate-500">Belum ada peserta di slot ini.</p>
                              ) : (
                                <ul className="divide-y divide-slate-200">
                                  {daftar.map((p) => (
                                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                                      <div className="min-w-0">
                                        <p className="text-sm font-medium text-slate-900">{p.pendaftaran.nama}</p>
                                        <p className="text-xs text-slate-500">
                                          {p.pendaftaran.whatsapp} · {p.pendaftaran.email}
                                        </p>
                                        {p.catatan && <p className="mt-0.5 text-xs text-slate-600">Catatan: {p.catatan}</p>}
                                      </div>
                                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                                        {STATUS_LABEL[p.status]?.label ?? p.status}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {s.aktif && (
                                <TambahPeserta
                                  slotId={s.id}
                                  sisa={s.sisa}
                                  onSelesai={async (m) => {
                                    setMsg(m);
                                    if (m.ok) await load();
                                  }}
                                />
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <p className="px-1 text-xs leading-5 text-slate-500">
            Slot yang sudah dipakai peserta tidak bisa dihapus atau dipindah kategorinya, nonaktifkan
            saja agar tidak bisa dipilih. Kuota tidak boleh lebih kecil dari jumlah peserta yang sudah
            terdaftar.
          </p>
        </div>
      )}

      {tab === "waiting" && (
        <section className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200/70">
          <div className="border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-bold text-slate-900">Waitinglist</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Peserta yang masuk di sini karena semua slot kategorinya penuh.
            </p>
          </div>
          {waitinglist.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-slate-500">Belum ada peserta di waitinglist.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {waitinglist.map((w) => (
                <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">{w.pendaftaran.nama}</p>
                    <p className="text-xs text-slate-500">
                      {w.pendaftaran.whatsapp} · {w.pendaftaran.email}
                    </p>
                    {w.catatan && <p className="mt-0.5 text-xs text-slate-600">Catatan: {w.catatan}</p>}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {w.posisi && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                        Kategori {w.posisi}
                      </span>
                    )}
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
                      {w.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

/** Pilihan metode BP (Online / Offline) beserta isian yang menyesuaikan: link Zoom atau lokasi tatap muka. */
function MetodeFields({
  value,
  onChange,
  className = "",
}: {
  value: MetodeForm;
  onChange: (v: MetodeForm) => void;
  className?: string;
}) {
  const set = (patch: Partial<MetodeForm>) => onChange({ ...value, ...patch });
  const opsi: { key: Metode; label: string; ket: string; icon: typeof Video; aktif: string }[] = [
    { key: "online", label: "Online", ket: "Via Zoom meeting", icon: Globe, aktif: "border-[#2D8CFF] bg-[#2D8CFF]/5 text-[#1a6fd6] ring-2 ring-[#2D8CFF]/15" },
    { key: "offline", label: "Offline", ket: "Tatap muka di lokasi", icon: MapPin, aktif: "border-orange-400 bg-orange-50 text-orange-700 ring-2 ring-orange-400/15" },
  ];
  return (
    <div className={className}>
      <span className="mb-1.5 block text-xs font-semibold text-slate-600">Metode BP</span>
      <div role="radiogroup" aria-label="Metode BP" className="grid grid-cols-2 gap-2 sm:max-w-md">
        {opsi.map((o) => {
          const on = value.metode === o.key;
          return (
            <button
              key={o.key}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => set({ metode: o.key })}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all ${
                on ? o.aktif : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${on ? "bg-white shadow-sm" : "bg-slate-100"}`}>
                <o.icon className="h-4 w-4" />
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block text-sm font-bold">{o.label}</span>
                <span className={`block truncate text-[11px] ${on ? "opacity-80" : "text-slate-400"}`}>{o.ket}</span>
              </span>
            </button>
          );
        })}
      </div>

      {value.metode === "online" ? (
        <label className="mt-3 block">
          <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Video className="h-3.5 w-3.5 text-[#2D8CFF]" /> Link Zoom <span className="font-normal text-slate-400">(opsional)</span>
          </span>
          <input
            type="url"
            inputMode="url"
            value={value.zoomLink}
            onChange={(e) => set({ zoomLink: e.target.value })}
            placeholder="https://us06web.zoom.us/j/1234567890?pwd=..."
            className={input}
          />
        </label>
      ) : (
        <div className="mt-3 grid gap-3 rounded-xl border border-orange-100 bg-orange-50/40 p-3 md:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">
              Nama tempat <span className="text-red-500">*</span>
            </span>
            <input
              required
              maxLength={150}
              value={value.lokasiNama}
              onChange={(e) => set({ lokasiNama: e.target.value })}
              placeholder="Mis. Kantor Mendunia Bekasi, Ruang Meeting Lt. 2"
              className={input}
            />
          </label>
          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <Navigation className="h-3.5 w-3.5 text-orange-600" /> Link Google Maps <span className="font-normal text-slate-400">(opsional)</span>
            </span>
            <input
              type="url"
              inputMode="url"
              value={value.mapsLink}
              onChange={(e) => set({ mapsLink: e.target.value })}
              placeholder="https://maps.app.goo.gl/..."
              className={input}
            />
          </label>
          <label className="block md:col-span-2">
            <span className="mb-1 block text-xs font-semibold text-slate-600">
              Alamat lengkap <span className="text-red-500">*</span>
            </span>
            <textarea
              required
              rows={2}
              maxLength={500}
              value={value.lokasiAlamat}
              onChange={(e) => set({ lokasiAlamat: e.target.value })}
              placeholder="Jl. ..., Kel. ..., Kec. ..., Kota/Kabupaten, Provinsi"
              className={`${input} resize-y`}
            />
          </label>
        </div>
      )}
    </div>
  );
}