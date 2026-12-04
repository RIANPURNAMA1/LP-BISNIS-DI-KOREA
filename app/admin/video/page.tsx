"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clapperboard,
  ExternalLink,
  FileVideo,
  ImageIcon,
  Layers,
  Link2,
  Loader2,
  Lock,
  MessageSquareText,
  Trash2,
  UploadCloud,
  X,
  type LucideIcon,
} from "lucide-react";
import MateriVideo from "./MateriVideo";
import {
  embedUrl,
  sumberVideo,
  type VideoMateri,
} from "@/lib/video-materi";

type Mode = "file" | "link";
type Tab = "pengarahan" | "lanjutan" | "arahan";
type Msg = { ok: boolean; text: string } | null;
type ProgresUnggah = {
  persen: number;
  terkirim: number;
  total: number;
  kecepatan: number; // byte/detik
  tahap: "unggah" | "simpan" | "selesai";
  bagian?: string; // mis. "Bagian 3/23"
};

const card = "rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70";
const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0052A4] focus:outline-none focus:ring-2 focus:ring-[#0052A4]/20";
const primary =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#0052A4] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#00438a] disabled:cursor-not-allowed disabled:opacity-60";
const ghost =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60";
const danger =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60";

const formatMB = (byte: number) => `${(byte / 1024 / 1024).toFixed(1)} MB`;
const formatKecepatan = (bps: number) =>
  bps >= 1024 * 1024
    ? `${(bps / 1024 / 1024).toFixed(1)} MB/s`
    : `${Math.round(bps / 1024)} KB/s`;
const formatSisa = (detik: number) =>
  detik >= 60 ? `${Math.floor(detik / 60)}m ${String(detik % 60).padStart(2, "0")}s` : `${detik}s`;

type ResponsUnggah = {
  status: number;
  json: { success?: boolean; videoUrl?: string; error?: string; diterima?: number } | null;
};

/** Potongan 5 MB: aman dari batas 100 MB Cloudflare dan memory PM2. */
const UKURAN_POTONGAN = 5 * 1024 * 1024;
const BATAS_POTONGAN = 20 * 1024 * 1024;
const FORMAT_VIDEO = "video/mp4,video/webm,video/ogg,video/quicktime,.mp4,.webm,.ogg,.mov,.m4v";

const idUnggahBaru = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;

/**
 * fetch() tidak menyediakan progres upload. XMLHttpRequest.upload.onprogress
 * memberi byte yang sudah terkirim secara real-time.
 */
function kirimFormData(
  url: string,
  body: FormData,
  onProgres: (terkirim: number) => void,
): Promise<ResponsUnggah> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgres(e.loaded);
    };
    xhr.onload = () => {
      let json: ResponsUnggah["json"] = null;
      try {
        json = JSON.parse(xhr.responseText);
      } catch {
        /* respons bukan JSON */
      }
      resolve({ status: xhr.status, json });
    };
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(body);
  });
}

/* ---------------- Komponen kecil ---------------- */

function JudulKartu({
  icon: Icon,
  title,
  desc,
  aksi,
}: {
  icon: LucideIcon;
  title: string;
  desc: string;
  aksi?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#0052A4]/10 text-[#0052A4]">
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <p className="mt-0.5 text-xs leading-5 text-slate-500">{desc}</p>
        </div>
      </div>
      {aksi}
    </div>
  );
}

/** Area pilih file: klik atau seret-lepas. */
function ZonaFile({
  accept,
  file,
  onPilih,
  judul,
  petunjuk,
  icon: Icon,
}: {
  accept: string;
  file: File | null;
  onPilih: (f: File | null) => void;
  judul: string;
  petunjuk: string;
  icon: LucideIcon;
}) {
  const [seret, setSeret] = useState(false);
  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setSeret(true);
      }}
      onDragLeave={() => setSeret(false)}
      onDrop={(e) => {
        e.preventDefault();
        setSeret(false);
        onPilih(e.dataTransfer.files?.[0] ?? null);
      }}
      className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors ${
        seret
          ? "border-[#0052A4] bg-[#0052A4]/5"
          : file
            ? "border-emerald-300 bg-emerald-50/60"
            : "border-slate-300 bg-slate-50 hover:border-[#0052A4]/50 hover:bg-[#0052A4]/[0.03]"
      }`}
    >
      <input
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          onPilih(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
      <Icon className={`h-6 w-6 ${file ? "text-emerald-600" : "text-slate-400"}`} />
      {file ? (
        <>
          <span className="max-w-full truncate text-xs font-semibold text-slate-800">{file.name}</span>
          <span className="text-[11px] text-slate-500">{formatMB(file.size)} · klik untuk ganti</span>
        </>
      ) : (
        <>
          <span className="text-xs font-semibold text-slate-700">{judul}</span>
          <span className="text-[11px] text-slate-500">{petunjuk}</span>
        </>
      )}
    </label>
  );
}

/** Pratinjau video utama untuk admin (bisa diputar bebas, tanpa batasan skip). */
function PratinjauUtama({ url, poster }: { url: string; poster: string }) {
  const s = sumberVideo(url);
  if (!url) {
    return (
      <div className="grid aspect-video place-items-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-6 text-center">
        <div>
          <Clapperboard className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-600">Belum ada video pengarahan</p>
          <p className="mt-0.5 text-xs text-slate-500">
            Peserta melihat pesan &ldquo;Video belum tersedia&rdquo;. Pasang video lewat panel di samping.
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="relative aspect-video overflow-hidden rounded-xl bg-black ring-1 ring-slate-200">
      {s?.kind === "file" ? (
        <video
          key={s.src}
          src={s.src}
          poster={poster || undefined}
          controls
          playsInline
          preload="metadata"
          className="absolute inset-0 h-full w-full object-contain"
        />
      ) : s ? (
        <iframe
          key={url}
          src={embedUrl(s, false)}
          title="Pratinjau video pengarahan"
          allow="encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          className="absolute inset-0 h-full w-full"
        />
      ) : (
        <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-white/80">
          Pratinjau tidak tersedia untuk link ini.
        </p>
      )}
    </div>
  );
}

/* ---------------- Halaman ---------------- */

export default function AdminVideo() {
  const [arahan, setArahan] = useState("");
  const [arahanTersimpan, setArahanTersimpan] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [mode, setMode] = useState<Mode>("link");
  const [link, setLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [arahanBusy, setArahanBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [progres, setProgres] = useState<ProgresUnggah | null>(null);
  const [thumbUrl, setThumbUrl] = useState("");
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [thumbPreview, setThumbPreview] = useState("");
  const [thumbBusy, setThumbBusy] = useState(false);
  const [materi, setMateri] = useState<VideoMateri[]>([]);
  const [tab, setTab] = useState<Tab>("pengarahan");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/konten", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error();
      const data = json.data as {
        videoUrl: string;
        thumbnailUrl?: string;
        arahan: string;
        materi?: VideoMateri[];
      };
      const url = (data.videoUrl ?? "").trim();
      setVideoUrl(url);
      setArahan(data.arahan ?? "");
      setArahanTersimpan(data.arahan ?? "");
      setThumbUrl((data.thumbnailUrl ?? "").trim());
      setMateri(data.materi ?? []);
      const uploaded = url.startsWith("/api/video/");
      setMode(uploaded ? "file" : "link");
      if (!uploaded) setLink(url);
    } catch {
      setMsg({ ok: false, text: "Gagal memuat pengaturan video." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Pesan sukses hilang sendiri; pesan gagal tetap sampai ditutup.
  useEffect(() => {
    if (!msg?.ok) return;
    const t = window.setTimeout(() => setMsg(null), 5000);
    return () => window.clearTimeout(t);
  }, [msg]);

  async function unggahFile(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setMsg({ ok: false, text: "Pilih file video terlebih dahulu." });
      return;
    }

    const mulai = Date.now();
    let uploadId = "";
    const update = (terkirim: number, tahap: ProgresUnggah["tahap"], bagian?: string) => {
      const detik = Math.max((Date.now() - mulai) / 1000, 0.1);
      setProgres({
        persen: Math.min(100, Math.round((terkirim / file.size) * 100)),
        terkirim,
        total: file.size,
        kecepatan: terkirim / detik,
        tahap,
        bagian,
      });
    };

    setSaving(true);
    setMsg(null);
    update(0, "unggah");
    try {
      let videoUrlBaru = "";

      if (file.size > BATAS_POTONGAN) {
        // File besar dipecah per 5 MB agar tidak mentok di Cloudflare (100 MB),
        // Nginx timeout, atau batas memory PM2.
        uploadId = idUnggahBaru();
        const jumlah = Math.ceil(file.size / UKURAN_POTONGAN);
        for (let i = 0; i < jumlah; i++) {
          const awal = i * UKURAN_POTONGAN;
          const akhir = Math.min(awal + UKURAN_POTONGAN, file.size);
          const body = new FormData();
          body.append("uploadId", uploadId);
          body.append("index", String(i));
          body.append("total", String(jumlah));
          body.append("nama", file.name);
          body.append("chunk", file.slice(awal, akhir), `bagian-${i}`);
          const res = await kirimFormData("/api/admin/video/chunk", body, (loaded) =>
            update(awal + loaded, "unggah", `Bagian ${i + 1}/${jumlah}`),
          );
          if (res.status < 200 || res.status >= 300 || !res.json?.success) {
            throw new Error(res.json?.error || `Gagal mengunggah bagian ${i + 1}.`);
          }
        }
        update(file.size, "simpan");
        const res = await fetch("/api/admin/video/finalize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ uploadId, nama: file.name, arahan, total: jumlah }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.videoUrl)
          throw new Error(json?.error || "Gagal menyimpan video.");
        videoUrlBaru = json.videoUrl;
      } else {
        const body = new FormData();
        body.append("file", file);
        body.append("arahan", arahan);
        const res = await kirimFormData("/api/admin/video", body, (loaded) =>
          update(loaded, "unggah"),
        );
        update(file.size, "simpan");
        if (res.status < 200 || res.status >= 300 || !res.json?.videoUrl) {
          throw new Error(res.json?.error || "Gagal mengunggah video.");
        }
        videoUrlBaru = res.json.videoUrl;
      }

      setVideoUrl(videoUrlBaru);
      setArahanTersimpan(arahan);
      setFile(null);
      update(file.size, "selesai");
      setMsg({ ok: true, text: "Video berhasil diunggah dan ditampilkan ke peserta." });
    } catch (err) {
      if (uploadId) {
        await fetch(`/api/admin/video/chunk?uploadId=${encodeURIComponent(uploadId)}`, {
          method: "DELETE",
        }).catch(() => undefined);
      }
      setProgres(null);
      setMsg({
        ok: false,
        text:
          err instanceof Error && err.message !== "network"
            ? err.message
            : "Gagal mengunggah. Periksa koneksi Anda.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function simpanLink(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/video", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoUrl: link, arahan }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setMsg({ ok: false, text: json?.error || "Gagal menyimpan link." });
        return;
      }
      setVideoUrl(json.videoUrl);
      setArahanTersimpan(arahan);
      setMsg({ ok: true, text: "Link video tersimpan dan ditampilkan ke peserta." });
    } catch {
      setMsg({ ok: false, text: "Gagal menyimpan. Periksa koneksi Anda." });
    } finally {
      setSaving(false);
    }
  }

  async function hapusVideo() {
    if (!confirm("Hapus video pengarahan? File yang diunggah juga akan terhapus.")) return;
    setDeleting(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/video", { method: "DELETE" });
      if (!res.ok) throw new Error();
      setVideoUrl("");
      setLink("");
      setFile(null);
      setProgres(null);
      setMsg({ ok: true, text: "Video pengarahan dihapus." });
    } catch {
      setMsg({ ok: false, text: "Gagal menghapus video." });
    } finally {
      setDeleting(false);
    }
  }

  /** Simpan teks arahan saja, tanpa mengganti video. */
  async function simpanArahan() {
    if (arahan.length > 1000) {
      setMsg({ ok: false, text: "Teks arahan maksimal 1000 karakter." });
      return;
    }
    setArahanBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/konten", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoUrl, arahan }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Gagal menyimpan teks arahan.");
      setArahanTersimpan(arahan);
      setMsg({ ok: true, text: "Teks arahan tersimpan." });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Gagal menyimpan teks arahan." });
    } finally {
      setArahanBusy(false);
    }
  }

  // Pratinjau gambar yang baru dipilih sebelum diunggah.
  useEffect(() => {
    if (!thumbFile) {
      setThumbPreview("");
      return;
    }
    const url = URL.createObjectURL(thumbFile);
    setThumbPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [thumbFile]);

  async function unggahThumbnail() {
    if (!thumbFile) {
      setMsg({ ok: false, text: "Pilih gambar thumbnail terlebih dahulu." });
      return;
    }
    setThumbBusy(true);
    setMsg(null);
    try {
      const body = new FormData();
      body.append("file", thumbFile);
      const res = await fetch("/api/admin/video/thumbnail", { method: "POST", body });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.thumbnailUrl)
        throw new Error(json?.error || "Gagal mengunggah thumbnail.");
      setThumbUrl(json.thumbnailUrl);
      setThumbFile(null);
      setMsg({ ok: true, text: "Thumbnail tersimpan dan ditampilkan ke peserta." });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Gagal mengunggah thumbnail." });
    } finally {
      setThumbBusy(false);
    }
  }

  async function hapusThumbnail() {
    if (!confirm("Hapus thumbnail? Peserta akan melihat poster bawaan.")) return;
    setThumbBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/video/thumbnail", { method: "DELETE" });
      if (!res.ok) throw new Error();
      setThumbUrl("");
      setThumbFile(null);
      setMsg({ ok: true, text: "Thumbnail dihapus." });
    } catch {
      setMsg({ ok: false, text: "Gagal menghapus thumbnail." });
    } finally {
      setThumbBusy(false);
    }
  }

  const fileVideo = videoUrl.startsWith("/api/video/");
  const materiTerisi = materi.filter((m) => m.url).length;
  const arahanBerubah = arahan !== arahanTersimpan;

  const tabItems: { key: Tab; label: string; icon: LucideIcon; info: string; ok?: boolean }[] = [
    { key: "pengarahan", label: "Video pengarahan", icon: Clapperboard, info: loading ? "" : videoUrl ? "Terpasang" : "Kosong", ok: !!videoUrl },
    { key: "lanjutan", label: "Video lanjutan", icon: Layers, info: loading ? "" : String(materiTerisi), ok: materiTerisi > 0 },
    { key: "arahan", label: "Teks arahan", icon: MessageSquareText, info: "" },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      {/* Judul */}
      <div>
        <h2 className="text-base font-bold text-slate-900">Kelola Video</h2>
        <p className="mt-0.5 text-sm text-slate-500">
          Atur video yang tampil di ruang member peserta. Pilih tab di bawah, lalu simpan per bagian.
        </p>
      </div>

      {msg && (
        <div
          role="status"
          className={`sticky top-2 z-30 flex items-start gap-2 rounded-lg px-3.5 py-2.5 text-sm font-medium shadow-sm ring-1 ${
            msg.ok
              ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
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
            className="grid h-5 w-5 place-items-center rounded opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Tab */}
      <div role="tablist" aria-label="Bagian pengaturan video" className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        {tabItems.map((t) => {
          const aktif = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={aktif}
              onClick={() => setTab(t.key)}
              className={`flex min-w-fit flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                aktif ? "bg-white text-[#0052A4] shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
              {t.info && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    t.ok ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                  }`}
                >
                  {t.info}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ---------- Tab: Video pengarahan ---------- */}
      {tab === "pengarahan" && (
        <div className="space-y-4">
          <section className={card}>
            <JudulKartu
              icon={Clapperboard}
              title="Video pengarahan"
              desc="Wajib ditonton peserta sampai selesai, tidak bisa di-skip atau dipercepat."
              aksi={
                videoUrl && !loading ? (
                  <button onClick={hapusVideo} disabled={deleting || saving} className={danger}>
                    {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    Hapus
                  </button>
                ) : null
              }
            />
            <div className="grid gap-5 p-4 md:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
              {/* Pratinjau (kecil) */}
              <div className="space-y-2">
                {loading ? (
                  <div className="grid aspect-video place-items-center rounded-lg bg-slate-50">
                    <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                  </div>
                ) : (
                  <PratinjauUtama url={videoUrl} poster={thumbUrl} />
                )}
                {videoUrl && !loading && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">
                      {fileVideo ? <FileVideo className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
                      {fileVideo ? "File video" : "Link video"}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                      <Lock className="h-3 w-3" /> Wajib tonton
                    </span>
                    {!fileVideo && (
                      <a
                        href={videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-w-0 max-w-full items-center gap-1 font-medium text-[#0052A4] hover:underline"
                      >
                        <span className="truncate">{videoUrl}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* Pasang / ganti video */}
              <div>
                <h4 className="text-sm font-bold text-slate-900">{videoUrl ? "Ganti video" : "Pasang video"}</h4>
                <p className="mt-0.5 text-xs text-slate-500">Video lama otomatis diganti setelah disimpan.</p>

                <div className="mt-3 inline-flex gap-1 rounded-lg bg-slate-100 p-1">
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
                      disabled={saving}
                      className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                        mode === m ? "bg-white text-[#0052A4] shadow-sm" : "text-slate-500 hover:text-slate-700"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" /> {label}
                    </button>
                  ))}
                </div>

                {mode === "file" ? (
                  <form onSubmit={unggahFile} className="mt-3 space-y-3">
                    <ZonaFile
                      accept={FORMAT_VIDEO}
                      file={file}
                      onPilih={(f) => {
                        setFile(f);
                        setProgres(null);
                        setMsg(null);
                      }}
                      icon={UploadCloud}
                      judul="Klik atau seret file video ke sini"
                      petunjuk="MP4, WebM, OGG, MOV, M4V · maks. 200 MB"
                    />

                  {progres && (
                    <div className="space-y-1.5 rounded-lg bg-white px-3 py-2.5 ring-1 ring-slate-200">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="min-w-0 truncate font-medium text-slate-700">
                          {progres.tahap === "unggah"
                            ? `${progres.bagian ? `${progres.bagian} · ` : ""}${formatMB(progres.terkirim)} / ${formatMB(progres.total)} · ${formatKecepatan(progres.kecepatan)}`
                            : progres.tahap === "simpan"
                              ? "Menyimpan video di server…"
                              : "Upload selesai"}
                        </span>
                        <span className="shrink-0 font-bold text-[#0052A4]">{progres.persen}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full transition-[width] duration-150 ${
                            progres.tahap === "selesai" ? "bg-emerald-500" : "bg-[#0052A4]"
                          }`}
                          style={{ width: `${progres.persen}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {progres.tahap === "unggah" && progres.kecepatan > 0
                          ? `Perkiraan selesai ± ${formatSisa(
                              Math.max(0, Math.round((progres.total - progres.terkirim) / progres.kecepatan)),
                            )}. Jangan tutup halaman selama proses.`
                          : progres.tahap === "simpan"
                            ? "Mohon tunggu, video sedang ditulis ke penyimpanan."
                            : "Video siap ditonton peserta."}
                      </p>
                    </div>
                  )}

                  <button type="submit" disabled={saving || !file} className={`${primary} w-full`}>
                    {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {saving && progres?.tahap === "unggah"
                      ? `Mengunggah ${progres.persen}%`
                      : saving && progres?.tahap === "simpan"
                        ? "Menyimpan..."
                        : "Unggah & tampilkan"}
                  </button>
                  </form>
                ) : (
                <form onSubmit={simpanLink} className="mt-3 space-y-3">
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-slate-600">Link video</span>
                    <input
                      type="url"
                      value={link}
                      onChange={(e) => setLink(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className={input}
                      required
                    />
                    <span className="mt-1 block text-[11px] text-slate-500">
                      YouTube (watch, youtu.be, shorts) atau Vimeo.
                    </span>
                  </label>
                  <button
                    type="submit"
                    disabled={saving || !link.trim() || link.trim() === videoUrl}
                    className={`${primary} w-full`}
                  >
                    {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Simpan link
                  </button>
                </form>
                )}
              </div>
            </div>
          </section>

          {/* Thumbnail */}
          <section className={card}>
            <JudulKartu
              icon={ImageIcon}
              title="Thumbnail"
              desc="Sampul sebelum peserta menekan play. Disarankan 1280×720 px (16:9), maks. 5 MB."
              aksi={
                thumbUrl && !thumbFile ? (
                  <button type="button" onClick={hapusThumbnail} disabled={thumbBusy} className={danger}>
                    <Trash2 className="h-3.5 w-3.5" /> Hapus
                  </button>
                ) : null
              }
            />
            <div className="grid gap-4 p-4 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
              <div className="relative aspect-video overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={thumbPreview || thumbUrl || "/thumbnail-video-pengarahan.svg"}
                  alt="Thumbnail video"
                  className="h-full w-full object-cover"
                />
                <span
                  className={`absolute left-1.5 top-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white ${
                    thumbFile ? "bg-amber-500" : thumbUrl ? "bg-emerald-600" : "bg-slate-500"
                  }`}
                >
                  {thumbFile ? "Belum disimpan" : thumbUrl ? "Aktif" : "Poster bawaan"}
                </span>
              </div>
              <div className="flex flex-col gap-2.5">
                <ZonaFile
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  file={thumbFile}
                  onPilih={(f) => {
                    setThumbFile(f);
                    setMsg(null);
                  }}
                  icon={ImageIcon}
                  judul="Klik atau seret gambar"
                  petunjuk="JPG, PNG, WebP · maks. 5 MB"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void unggahThumbnail()}
                    disabled={thumbBusy || !thumbFile}
                    className={primary}
                  >
                    {thumbBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Simpan thumbnail
                  </button>
                  {thumbFile && (
                    <button type="button" onClick={() => setThumbFile(null)} disabled={thumbBusy} className={ghost}>
                      Batal
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ---------- Tab: Video lanjutan ---------- */}
      {tab === "lanjutan" && <MateriVideo awal={materi} loading={loading} onBerubah={setMateri} />}

      {/* ---------- Tab: Teks arahan ---------- */}
      {tab === "arahan" && (
        <section className={card}>
          <JudulKartu
            icon={MessageSquareText}
            title="Teks arahan"
            desc="Tampil sebagai &ldquo;Catatan dari admin&rdquo; di ruang member. Kosongkan untuk teks bawaan."
          />
          <div className="space-y-3 p-4">
            <textarea
              value={arahan}
              onChange={(e) => setArahan(e.target.value)}
              rows={5}
              maxLength={1000}
              disabled={loading}
              placeholder="Contoh: Tonton video sampai selesai, lalu konfirmasi data diri."
              className={`${input} resize-y`}
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                {arahan.length}/1000{arahanBerubah && " · ada perubahan belum disimpan"}
              </span>
              <button
                type="button"
                onClick={() => void simpanArahan()}
                disabled={arahanBusy || !arahanBerubah}
                className={primary}
              >
                {arahanBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Simpan arahan
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
