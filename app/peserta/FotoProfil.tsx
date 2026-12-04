"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { urlAvatarBawaan } from "@/lib/avatar";

const MAKS = 2 * 1024 * 1024;
const FORMAT = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";

/** Avatar peserta: foto profil bila ada, selain itu inisial nama. */
export function Avatar({
  nama,
  fotoUrl,
  jenisKelamin,
  className = "",
}: {
  nama: string;
  fotoUrl?: string | null;
  jenisKelamin?: string | null;
  className?: string;
}) {
  const inisial = nama.trim().charAt(0).toUpperCase() || "P";
  const bawaan = urlAvatarBawaan(jenisKelamin);
  const src = fotoUrl || bawaan;
  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-[#0C2242] via-[#0A3D7A] to-[#0052A4] font-bold text-white ${className}`}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={`Foto profil ${nama}`} className="h-full w-full object-cover" />
      ) : (
        inisial
      )}
    </span>
  );
}

/** Avatar besar dengan tombol kamera untuk unggah/ganti foto, plus hapus foto. */
export default function FotoProfil({
  nama,
  fotoUrl: awal,
  jenisKelamin,
  ukuran = "lg",
}: {
  nama: string;
  fotoUrl?: string | null;
  jenisKelamin?: string | null;
  ukuran?: "lg" | "md";
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [foto, setFoto] = useState(awal ?? "");
  const [busy, setBusy] = useState<"unggah" | "hapus" | null>(null);
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);

  async function unggah(file: File | null) {
    if (!file) return;
    setPesan(null);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type))
      return setPesan({ ok: false, teks: "Format foto harus JPG, PNG, atau WebP." });
    if (file.size > MAKS) return setPesan({ ok: false, teks: "Ukuran foto maksimal 2 MB." });

    setBusy("unggah");
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/peserta/foto", { method: "POST", body });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.fotoUrl) throw new Error(json?.error || "Gagal mengunggah foto.");
      setFoto(json.fotoUrl);
      setPesan({ ok: true, teks: "Foto profil diperbarui." });
      router.refresh(); // avatar di sapaan ikut berganti
    } catch (e) {
      setPesan({ ok: false, teks: e instanceof Error ? e.message : "Gagal mengunggah foto." });
    } finally {
      setBusy(null);
    }
  }

  async function hapus() {
    if (!confirm("Hapus foto profil?")) return;
    setPesan(null);
    setBusy("hapus");
    try {
      const res = await fetch("/api/peserta/foto", { method: "DELETE" });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Gagal menghapus foto.");
      setFoto("");
      setPesan({ ok: true, teks: "Foto profil dihapus." });
      router.refresh();
    } catch (e) {
      setPesan({ ok: false, teks: e instanceof Error ? e.message : "Gagal menghapus foto." });
    } finally {
      setBusy(null);
    }
  }

  const besar = ukuran === "lg";

  return (
    <div className={`flex flex-col ${besar ? "items-center text-center lg:items-start lg:text-left" : "items-start"}`}>
      <div className="relative">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy !== null}
          aria-label={foto ? "Ganti foto profil" : "Unggah foto profil"}
          className="group relative block rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052A4] focus-visible:ring-offset-2"
        >
          <Avatar
            nama={nama}
            fotoUrl={foto}
            jenisKelamin={jenisKelamin}
            className={
              besar
                ? "h-24 w-24 text-3xl shadow-lg shadow-[#0052A4]/25 ring-4 ring-[#0052A4]/10 lg:h-20 lg:w-20 lg:text-2xl"
                : "h-16 w-16 text-xl ring-2 ring-[#0052A4]/10"
            }
          />
          <span className="absolute inset-0 grid place-items-center rounded-full bg-slate-950/0 text-white opacity-0 transition group-hover:bg-slate-950/40 group-hover:opacity-100">
            {busy === "unggah" ? <Loader2 className="h-6 w-6 animate-spin" /> : <Camera className="h-6 w-6" />}
          </span>
          {busy === "unggah" && (
            <span className="absolute inset-0 grid place-items-center rounded-full bg-slate-950/50 text-white">
              <Loader2 className="h-6 w-6 animate-spin" />
            </span>
          )}
        </button>
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-0 right-0 grid place-items-center rounded-full bg-[#0052A4] text-white shadow-md ring-2 ring-white dark:ring-slate-900 ${
            besar ? "h-8 w-8" : "h-6 w-6"
          }`}
        >
          <Camera className={besar ? "h-4 w-4" : "h-3 w-3"} />
        </span>
        <input
          ref={inputRef}
          type="file"
          accept={FORMAT}
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            void unggah(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />
      </div>

      <div className={`mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold ${besar ? "justify-center lg:justify-start" : ""}`}>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy !== null}
          className="text-[#0052A4] hover:underline disabled:opacity-60 dark:text-sky-400"
        >
          {foto ? "Ganti foto" : "Unggah foto"}
        </button>
        {foto && (
          <button
            type="button"
            onClick={() => void hapus()}
            disabled={busy !== null}
            className="inline-flex items-center gap-1 text-red-600 hover:underline disabled:opacity-60 dark:text-red-400"
          >
            {busy === "hapus" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
            Hapus
          </button>
        )}
      </div>
      {pesan ? (
        <p
          role="status"
          className={`mt-1 text-xs ${pesan.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}
        >
          {pesan.teks}
        </p>
      ) : (
        !foto && <p className="mt-0.5 text-[11px] text-slate-400">JPG, PNG, WebP · maks. 2 MB</p>
      )}
    </div>
  );
}
