"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ImageIcon,
  Layers,
  Link2,
  Loader2,
  Pencil,
  PlayCircle,
  Plus,
  Trash2,
  UploadCloud,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  MAKS_DESKRIPSI,
  MAKS_JUDUL,
  MAKS_MATERI,
  MATERI_KOSONG,
  sampulMateri,
  sumberVideo,
  type VideoMateri,
} from "@/lib/video-materi";

type Msg = { ok: boolean; text: string } | null;
type Mode = "link" | "file";

const card = "rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70";
const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0052A4] focus:outline-none focus:ring-2 focus:ring-[#0052A4]/20";
const primary =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#0052A4] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#00438a] disabled:cursor-not-allowed disabled:opacity-60";
const ghost =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60";
const ikon =
  "inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40";

const UKURAN_POTONGAN = 5 * 1024 * 1024;
const BATAS_POTONGAN = 20 * 1024 * 1024;
const MAKS_UKURAN = 200 * 1024 * 1024;
const MAKS_GAMBAR = 5 * 1024 * 1024;
const FORMAT_VIDEO = "video/mp4,video/webm,video/ogg,video/quicktime,.mp4,.webm,.ogg,.mov,.m4v";
const FORMAT_GAMBAR = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";

const idUnggah = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;

function kirim(url: string, body: FormData, onProgres: (n: number) => void) {
  return new Promise<{ status: number; json: { success?: boolean; videoUrl?: string; error?: string } | null }>(
    (resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgres(e.loaded);
      xhr.onload = () => {
        let json = null;
        try {
          json = JSON.parse(xhr.responseText);
        } catch {
          /* bukan JSON */
        }
        resolve({ status: xhr.status, json });
      };
      xhr.onerror = () => reject(new Error("Koneksi terputus saat mengunggah."));
      xhr.send(body);
    },
  );
}

/** Unggah file video sebagai materi (tidak mengganti video utama). Mengembalikan URL file. */
async function unggahMateri(file: File, onPersen: (p: number) => void): Promise<string> {
  const persen = (n: number) => onPersen(Math.min(100, Math.round((n / file.size) * 100)));
  if (file.size <= BATAS_POTONGAN) {
    const body = new FormData();
    body.append("file", file);
    body.append("tujuan", "materi");
    const res = await kirim("/api/admin/video", body, persen);
    if (res.status < 200 || res.status >= 300 || !res.json?.videoUrl)
      throw new Error(res.json?.error || "Gagal mengunggah video.");
    return res.json.videoUrl;
  }
  const uploadId = idUnggah();
  const jumlah = Math.ceil(file.size / UKURAN_POTONGAN);
  try {
    for (let i = 0; i < jumlah; i++) {
      const awal = i * UKURAN_POTONGAN;
      const body = new FormData();
      body.append("uploadId", uploadId);
      body.append("index", String(i));
      body.append("total", String(jumlah));
      body.append("nama", file.name);
      body.append("chunk", file.slice(awal, Math.min(awal + UKURAN_POTONGAN, file.size)), `bagian-${i}`);
      const res = await kirim("/api/admin/video/chunk", body, (n) => persen(awal + n));
      if (res.status < 200 || res.status >= 300 || !res.json?.success)
        throw new Error(res.json?.error || `Gagal mengunggah bagian ${i + 1}.`);
    }
    const res = await fetch("/api/admin/video/finalize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uploadId, nama: file.name, total: jumlah, tujuan: "materi" }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.videoUrl) throw new Error(json?.error || "Gagal menyimpan video.");
    return json.videoUrl;
  } catch (e) {
    await fetch(`/api/admin/video/chunk?uploadId=${encodeURIComponent(uploadId)}`, {
      method: "DELETE",
    }).catch(() => undefined);
    throw e;
  }
}

/** Unggah gambar thumbnail khusus materi. Mengembalikan URL gambar. */
async function unggahThumbnail(file: File): Promise<string> {
  const body = new FormData();
  body.append("file", file);
  body.append("tujuan", "materi");
  const res = await fetch("/api/admin/video/thumbnail", { method: "POST", body });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.thumbnailUrl) throw new Error(json?.error || "Gagal mengunggah thumbnail.");
  return json.thumbnailUrl as string;
}

function cekGambar(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!["jpg", "jpeg", "png", "webp"].includes(ext) || !file.type.startsWith("image/"))
    return "Thumbnail harus gambar JPG, PNG, atau WebP.";
  if (file.size > MAKS_GAMBAR) return "Ukuran thumbnail maksimal 5 MB.";
  return null;
}

/** Sampul kartu: thumbnail admin → thumbnail YouTube → frame video → gradasi. */
function Sampul({ url, thumbnail, no }: { url: string; thumbnail: string; no: number }) {
  const gambar = sampulMateri({ url, thumbnail });
  if (gambar) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={gambar} alt="" className="absolute inset-0 h-full w-full object-cover" />;
  }
  const s = sumberVideo(url);
  if (s?.kind === "file") {
    return (
      <video
        src={`${s.src}#t=1`}
        preload="metadata"
        muted
        playsInline
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
    );
  }
  return (
    <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-[#0C2242] via-[#0A3D7A] to-[#0052A4]">
      {url ? (
        <PlayCircle className="h-9 w-9 text-white/60" />
      ) : (
        <span className="text-3xl font-bold text-white/20">{String(no).padStart(2, "0")}</span>
      )}
    </div>
  );
}

/* ---------------- Editor satu materi (popup) ---------------- */

function EditorMateri({
  no,
  awal,
  baru,
  onTutup,
  onSimpan,
}: {
  no: number;
  awal: VideoMateri;
  baru: boolean;
  onTutup: () => void;
  /** Simpan materi ini; mengembalikan pesan error atau null bila berhasil. */
  onSimpan: (m: VideoMateri) => Promise<string | null>;
}) {
  const terupload = awal.url.startsWith("/api/video/");
  const [judul, setJudul] = useState(awal.judul);
  const [deskripsi, setDeskripsi] = useState(awal.deskripsi);
  const [mode, setMode] = useState<Mode>(terupload ? "file" : "link");
  const [link, setLink] = useState(terupload ? "" : awal.url);
  const [file, setFile] = useState<File | null>(null);
  const [thumb, setThumb] = useState(awal.thumbnail);
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [persen, setPersen] = useState<number | null>(null);
  const [tahap, setTahap] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [seret, setSeret] = useState(false);

  const thumbLokal = useMemo(() => (thumbFile ? URL.createObjectURL(thumbFile) : ""), [thumbFile]);
  useEffect(() => () => void (thumbLokal && URL.revokeObjectURL(thumbLokal)), [thumbLokal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onTutup();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onTutup]);

  function pilihThumb(f: File | null) {
    if (!f) return;
    const err = cekGambar(f);
    if (err) return setError(err);
    setError("");
    setThumbFile(f);
  }

  async function simpan(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!judul.trim()) return setError("Judul wajib diisi.");
    let url = awal.url;
    if (mode === "link") {
      url = link.trim();
      if (!url) return setError("Tempel link YouTube atau Vimeo.");
      if (!sumberVideo(url) || sumberVideo(url)?.kind === "file")
        return setError("Link harus berupa video YouTube atau Vimeo yang valid.");
    } else if (!file && !terupload) {
      return setError("Pilih file video terlebih dahulu.");
    }
    if (file && file.size > MAKS_UKURAN) return setError("Ukuran video maksimal 200 MB.");

    setBusy(true);
    try {
      if (mode === "file" && file) {
        setTahap("video");
        setPersen(0);
        url = await unggahMateri(file, setPersen);
        setPersen(null);
      }
      let thumbnail = thumb;
      if (thumbFile) {
        setTahap("thumbnail");
        thumbnail = await unggahThumbnail(thumbFile);
      }
      setTahap("simpan");
      const err = await onSimpan({ judul: judul.trim(), deskripsi: deskripsi.trim(), url, thumbnail });
      if (err) setError(err);
      else onTutup();
    } catch (er) {
      setError(er instanceof Error ? er.message : "Gagal menyimpan.");
    } finally {
      setBusy(false);
      setPersen(null);
      setTahap("");
    }
  }

  const pratinjauUrl = mode === "link" ? link.trim() : file ? "" : awal.url;
  const thumbAktif = thumbLokal || thumb;
  const labelTombol =
    tahap === "video" && persen !== null
      ? `Mengunggah video ${persen}%`
      : tahap === "thumbnail"
        ? "Mengunggah thumbnail..."
        : busy
          ? "Menyimpan..."
          : baru
            ? "Tambahkan"
            : "Simpan";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={baru ? "Tambah video materi" : `Edit video materi ${no}`}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => e.target === e.currentTarget && !busy && onTutup()}
    >
      <form
        onSubmit={simpan}
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0052A4]">Materi {no}</p>
            <h3 className="text-sm font-bold text-slate-900">
              {baru ? "Tambah video materi" : "Edit video materi"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onTutup}
            disabled={busy}
            aria-label="Tutup"
            className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          <div className="relative aspect-video overflow-hidden rounded-xl bg-slate-900 ring-1 ring-slate-200">
            {thumbAktif ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={thumbAktif} alt="" className="absolute inset-0 h-full w-full object-cover" />
            ) : pratinjauUrl ? (
              <Sampul url={pratinjauUrl} thumbnail="" no={no} />
            ) : (
              <div className="absolute inset-0 grid place-items-center px-4 text-center text-xs text-white/60">
                {file ? `File dipilih: ${file.name}` : "Pratinjau muncul setelah video dipilih"}
              </div>
            )}
            <span className="absolute bottom-2 left-2 rounded-md bg-slate-950/70 px-2 py-0.5 text-[10px] font-semibold text-white">
              {thumbAktif ? "Thumbnail kustom" : "Pratinjau tampilan"}
            </span>
          </div>

          <label className="block">
            <span className="mb-1 flex justify-between text-xs font-medium text-slate-600">
              <span>
                Judul <span className="text-red-500">*</span>
              </span>
              <span className="text-slate-400">{judul.length}/{MAKS_JUDUL}</span>
            </span>
            <input
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              maxLength={MAKS_JUDUL}
              placeholder="Contoh: Memahami peluang bisnis di Korea"
              className={input}
              autoFocus
            />
          </label>

          <label className="block">
            <span className="mb-1 flex justify-between text-xs font-medium text-slate-600">
              <span>Deskripsi singkat</span>
              <span className="text-slate-400">{deskripsi.length}/{MAKS_DESKRIPSI}</span>
            </span>
            <textarea
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              maxLength={MAKS_DESKRIPSI}
              rows={2}
              placeholder="Opsional. Ringkasan isi video dalam 1–2 kalimat."
              className={`${input} resize-y`}
            />
          </label>

          <div>
            <span className="mb-1 block text-xs font-medium text-slate-600">
              Sumber video <span className="text-red-500">*</span>
            </span>
            <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  ["link", Link2, "Link YouTube/Vimeo"],
                  ["file", UploadCloud, "Upload file"],
                ] as [Mode, LucideIcon, string][]
              ).map(([m, Icon, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  disabled={busy}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
                    mode === m ? "bg-white text-[#0052A4] shadow-sm" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" /> {label}
                </button>
              ))}
            </div>
          </div>

          {mode === "link" ? (
            <input
              type="url"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className={input}
              aria-label="Link video"
            />
          ) : (
            <div className="space-y-2">
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setSeret(true);
                }}
                onDragLeave={() => setSeret(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setSeret(false);
                  setFile(e.dataTransfer.files?.[0] ?? null);
                }}
                className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors ${
                  seret
                    ? "border-[#0052A4] bg-[#0052A4]/5"
                    : file
                      ? "border-emerald-300 bg-emerald-50/60"
                      : "border-slate-300 bg-slate-50 hover:border-[#0052A4]/50"
                }`}
              >
                <input
                  type="file"
                  accept={FORMAT_VIDEO}
                  className="sr-only"
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null);
                    e.target.value = "";
                  }}
                />
                <UploadCloud className={`h-6 w-6 ${file ? "text-emerald-600" : "text-slate-400"}`} />
                <span className="max-w-full truncate text-xs font-semibold text-slate-700">
                  {file
                    ? file.name
                    : terupload
                      ? "File sudah terpasang · klik untuk mengganti"
                      : "Klik atau seret file video ke sini"}
                </span>
                <span className="text-[11px] text-slate-500">
                  {file
                    ? `${(file.size / 1024 / 1024).toFixed(1)} MB`
                    : "MP4, WebM, OGG, MOV, M4V · maks. 200 MB"}
                </span>
              </label>
              {persen !== null && (
                <div className="flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-[#0052A4] transition-[width] duration-150"
                      style={{ width: `${persen}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-[#0052A4]">{persen}%</span>
                </div>
              )}
            </div>
          )}

          {/* Thumbnail */}
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-600">Thumbnail (opsional)</span>
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <span className="relative block aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-slate-200 ring-1 ring-slate-200">
                {thumbAktif ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumbAktif} alt="" className="absolute inset-0 h-full w-full object-cover" />
                ) : (
                  <span className="absolute inset-0 grid place-items-center text-slate-400">
                    <ImageIcon className="h-5 w-5" />
                  </span>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-700">
                  {thumbFile ? thumbFile.name : thumb ? "Thumbnail kustom terpasang" : "Otomatis"}
                </p>
                <p className="text-[11px] leading-4 text-slate-500">
                  {thumbAktif
                    ? "JPG, PNG, WebP · maks. 5 MB · rasio 16:9 disarankan"
                    : "Tanpa gambar: YouTube pakai sampul bawaan, file pakai cuplikan video."}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <label className={`${ghost} h-8 cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
                    <input
                      type="file"
                      accept={FORMAT_GAMBAR}
                      className="sr-only"
                      disabled={busy}
                      onChange={(e) => {
                        pilihThumb(e.target.files?.[0] ?? null);
                        e.target.value = "";
                      }}
                    />
                    <UploadCloud className="h-3.5 w-3.5" />
                    {thumbAktif ? "Ganti gambar" : "Pilih gambar"}
                  </label>
                  {thumbAktif && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setThumbFile(null);
                        setThumb("");
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Hapus
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {error && (
            <p className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 ring-1 ring-red-200">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3.5">
          <button type="button" onClick={onTutup} disabled={busy} className={ghost}>
            Batal
          </button>
          <button type="submit" disabled={busy} className={primary}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : baru ? <Plus className="h-3.5 w-3.5" /> : null}
            {labelTombol}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ---------------- Daftar materi ---------------- */

export default function MateriVideo({
  awal,
  loading,
  onBerubah,
}: {
  awal: VideoMateri[];
  loading: boolean;
  onBerubah: (list: VideoMateri[]) => void;
}) {
  const [materi, setMateri] = useState<VideoMateri[]>([]);
  /** Indeks materi yang diedit; "baru" = tambah materi baru di akhir daftar. */
  const [edit, setEdit] = useState<number | "baru" | null>(null);
  const [proses, setProses] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);

  useEffect(() => {
    setMateri(awal.filter((m) => m.url));
  }, [awal]);

  useEffect(() => {
    if (!msg?.ok) return;
    const t = window.setTimeout(() => setMsg(null), 5000);
    return () => window.clearTimeout(t);
  }, [msg]);

  const penuh = materi.length >= MAKS_MATERI;

  /** Simpan seluruh daftar ke server. Mengembalikan pesan error atau null. */
  async function simpanList(list: VideoMateri[], teks: string): Promise<string | null> {
    try {
      const res = await fetch("/api/admin/video/materi", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ materi: list }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) return json?.error || "Gagal menyimpan video materi.";
      const baru = (json.materi ?? []) as VideoMateri[];
      setMateri(baru);
      onBerubah(baru);
      setMsg({ ok: true, text: teks });
      return null;
    } catch {
      return "Gagal menyimpan. Periksa koneksi Anda.";
    }
  }

  async function jalankan(kunci: string, list: VideoMateri[], teks: string) {
    setProses(kunci);
    setMsg(null);
    const err = await simpanList(list, teks);
    if (err) setMsg({ ok: false, text: err });
    setProses(null);
  }

  function hapus(i: number) {
    const m = materi[i];
    if (!confirm(`Hapus video materi "${m.judul}"? File yang diunggah juga akan dihapus.`)) return;
    void jalankan(
      `hapus-${i}`,
      materi.filter((_, j) => j !== i),
      `Video materi "${m.judul}" dihapus.`,
    );
  }

  function geser(i: number, arah: -1 | 1) {
    const j = i + arah;
    if (j < 0 || j >= materi.length) return;
    const list = [...materi];
    [list[i], list[j]] = [list[j], list[i]];
    void jalankan(`geser-${i}`, list, "Urutan video materi diperbarui.");
  }

  const bukaTambah = () => {
    setMsg(null);
    setEdit("baru");
  };

  const idxEdit = edit === "baru" ? materi.length : edit;

  return (
    <section className={card}>
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#0052A4]/10 text-[#0052A4]">
            <Layers className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0">
            <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900">
              Video materi lanjutan
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                {materi.length} video
              </span>
            </h3>
            <p className="mt-0.5 text-xs leading-5 text-slate-500">
              Tampil di bawah video pengarahan dan terbuka setelah video itu selesai ditonton. Boleh
              diputar ulang. Urutan di sini sama dengan urutan di ruang member.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={bukaTambah}
          disabled={loading || penuh || proses !== null}
          title={penuh ? `Maksimal ${MAKS_MATERI} video materi` : undefined}
          className={`${primary} shrink-0`}
        >
          <Plus className="h-3.5 w-3.5" /> Tambah video materi
        </button>
      </div>

      <div className="space-y-3 p-5">
        {msg && (
          <p
            role="status"
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs ${
              msg.ok
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                : "bg-red-50 text-red-700 ring-1 ring-red-200"
            }`}
          >
            {msg.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
            {msg.text}
          </p>
        )}

        {loading ? (
          <div className="grid place-items-center rounded-xl border border-dashed border-slate-300 py-12">
            <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
          </div>
        ) : materi.length === 0 ? (
          <button
            type="button"
            onClick={bukaTambah}
            className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-10 text-center transition-colors hover:border-[#0052A4]/50 hover:bg-[#0052A4]/5"
          >
            <span className="grid h-11 w-11 place-items-center rounded-full bg-white text-[#0052A4] shadow-sm ring-1 ring-slate-200">
              <Plus className="h-5 w-5" />
            </span>
            <span className="text-sm font-semibold text-slate-800">Belum ada video materi</span>
            <span className="max-w-sm text-xs leading-5 text-slate-500">
              Tambahkan video materi sebanyak yang dibutuhkan, lengkap dengan judul, deskripsi, dan
              thumbnail.
            </span>
          </button>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {materi.map((m, i) => {
              const no = i + 1;
              const s = sumberVideo(m.url);
              const sibuk = proses !== null;
              return (
                <li
                  key={`${i}-${m.url}`}
                  className="flex flex-col overflow-hidden rounded-xl bg-white ring-1 ring-slate-200 transition-shadow hover:shadow-md"
                >
                  <button
                    type="button"
                    onClick={() => setEdit(i)}
                    disabled={sibuk}
                    className="group relative block aspect-video w-full overflow-hidden bg-slate-900 text-left"
                    aria-label={`Edit video materi ${no}`}
                  >
                    <Sampul url={m.url} thumbnail={m.thumbnail} no={no} />
                    <span className="absolute inset-0 grid place-items-center bg-slate-950/0 opacity-0 transition group-hover:bg-slate-950/40 group-hover:opacity-100">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow">
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </span>
                    </span>
                    <span className="absolute left-2 top-2 rounded-md bg-slate-950/70 px-2 py-0.5 text-[11px] font-semibold text-white">
                      Materi {no}
                    </span>
                    <span className="absolute right-2 top-2 flex gap-1">
                      {m.thumbnail && (
                        <span className="rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          Thumbnail
                        </span>
                      )}
                      <span className="rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {s?.kind === "file" ? "File" : s?.kind === "vimeo" ? "Vimeo" : "YouTube"}
                      </span>
                    </span>
                  </button>

                  <div className="flex flex-1 flex-col p-3.5">
                    <p className="line-clamp-2 text-sm font-semibold leading-5 text-slate-900">{m.judul}</p>
                    <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-xs leading-5 text-slate-500">
                      {m.deskripsi || "Tanpa deskripsi."}
                    </p>
                    <div className="mt-3 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEdit(i)}
                        disabled={sibuk}
                        className={`${ghost} mr-auto flex-1`}
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => geser(i, -1)}
                        disabled={sibuk || i === 0}
                        aria-label={`Naikkan urutan materi ${no}`}
                        title="Naikkan urutan"
                        className={ikon}
                      >
                        {proses === `geser-${i}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ArrowUp className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => geser(i, 1)}
                        disabled={sibuk || i === materi.length - 1}
                        aria-label={`Turunkan urutan materi ${no}`}
                        title="Turunkan urutan"
                        className={ikon}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => hapus(i)}
                        disabled={sibuk}
                        aria-label={`Hapus video materi ${no}`}
                        title="Hapus"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-red-600 transition-colors hover:bg-red-50 disabled:opacity-40"
                      >
                        {proses === `hapus-${i}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}

            {!penuh && (
              <li>
                <button
                  type="button"
                  onClick={bukaTambah}
                  disabled={proses !== null}
                  className="flex h-full min-h-[14rem] w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 text-slate-500 transition-colors hover:border-[#0052A4]/50 hover:bg-[#0052A4]/5 hover:text-[#0052A4] disabled:opacity-60"
                >
                  <span className="grid h-10 w-10 place-items-center rounded-full border-2 border-dashed border-current">
                    <Plus className="h-5 w-5" />
                  </span>
                  <span className="text-xs font-semibold">Tambah video materi</span>
                </button>
              </li>
            )}
          </ul>
        )}

        {penuh && (
          <p className="text-[11px] text-slate-500">Batas maksimal {MAKS_MATERI} video materi tercapai.</p>
        )}
      </div>

      {edit !== null && idxEdit !== null && (
        <EditorMateri
          no={idxEdit + 1}
          baru={edit === "baru"}
          awal={edit === "baru" ? { ...MATERI_KOSONG } : materi[edit]}
          onTutup={() => setEdit(null)}
          onSimpan={(m) =>
            edit === "baru"
              ? simpanList([...materi, m], `Video materi "${m.judul}" ditambahkan dan tampil di ruang member.`)
              : simpanList(
                  materi.map((x, j) => (j === edit ? m : x)),
                  `Video materi "${m.judul}" tersimpan.`,
                )
          }
        />
      )}
    </section>
  );
}
