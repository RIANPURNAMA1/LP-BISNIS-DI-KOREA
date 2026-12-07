"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Construction, Lock } from "lucide-react";

/**
 * Menu admin yang masih tahap pengembangan: tampil terkunci di sidebar dan halamannya tidak bisa dibuka.
 * Untuk membuka fitur, hapus href-nya dari daftar ini.
 */
export const FITUR_TERKUNCI: Record<string, string> = {
  "/admin/dokumentasi": "Dokumentasi Fitur",
};

/** Nama fitur terkunci untuk path ini (termasuk sub-halaman), atau null bila tidak terkunci. */
export function fiturTerkunci(pathname: string): string | null {
  for (const [href, nama] of Object.entries(FITUR_TERKUNCI)) {
    if (pathname === href || pathname.startsWith(href + "/")) return nama;
  }
  return null;
}

/** Popup "Tahap pengembangan". */
export function PopupPengembangan({
  nama,
  onClose,
  labelTombol = "Mengerti",
}: {
  nama: string;
  onClose: () => void;
  labelTombol?: string;
}) {
  const [siap, setSiap] = useState(false);
  useEffect(() => setSiap(true), []);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  if (!siap) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="popup-pengembangan-judul"
        className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl"
      >
        <span className="relative mx-auto grid h-16 w-16 place-items-center rounded-full bg-amber-50 text-amber-600 ring-8 ring-amber-50/60">
          <Construction className="h-8 w-8" />
          <span className="absolute -bottom-1 -right-1 grid h-7 w-7 place-items-center rounded-full bg-white text-slate-500 shadow ring-1 ring-slate-200">
            <Lock className="h-3.5 w-3.5" />
          </span>
        </span>
        <p className="mt-5 text-[11px] font-semibold uppercase tracking-wider text-amber-600">Tahap pengembangan</p>
        <h2 id="popup-pengembangan-judul" className="mt-1 text-lg font-bold text-slate-900">
          {nama} masih terkunci
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          Fitur ini sedang dalam tahap pengembangan dan belum bisa digunakan. Fitur akan dibuka setelah selesai
          dikembangkan dan diuji.
        </p>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#0052A4] text-sm font-semibold text-white transition-colors hover:bg-[#004080]"
        >
          {labelTombol}
        </button>
      </div>
    </div>,
    document.body,
  );
}
