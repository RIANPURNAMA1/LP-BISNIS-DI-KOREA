"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { KATSM_REF_COOKIE, KATSM_VID_COOKIE, bacaCookie, bersihkanRef, bersihkanVid } from "@/lib/katsm-ref";

/**
 * Mencatat perjalanan calon peserta yang datang dari link member KAT SM:
 *   lihat_lp    → beranda (/) terbuka
 *   klik_daftar → tautan ke /daftar diklik (dari halaman mana pun selain /daftar)
 *   buka_form   → /daftar terbuka
 *   mulai_isi   → kolom pertama form /daftar mulai diisi
 * Hanya jalan bila ada cookie kode member (diset middleware dari ?ref=). Tanpa data pribadi.
 */
const FALLBACK_VID_COOKIE = "bdk_funnel_vid";
const UTM_KEY = "bdk_funnel_utm";

function acakHex() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** ID pengunjung: pakai ID dari KAT SM bila ada (supaya tersambung dengan data klik), kalau tidak buat sendiri. */
function ambilVid(): string {
  const dariKatsm = bersihkanVid(bacaCookie(KATSM_VID_COOKIE));
  if (dariKatsm) return dariKatsm;
  const lama = bersihkanVid(bacaCookie(FALLBACK_VID_COOKIE));
  if (lama) return lama;
  const baru = acakHex();
  document.cookie = `${FALLBACK_VID_COOKIE}=${baru}; path=/; max-age=${30 * 86400}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  return baru;
}

function kirim(tahap: string) {
  try {
    const ref = bersihkanRef(bacaCookie(KATSM_REF_COOKIE));
    if (!ref) return;
    // Sekali per tab per tahap per member: server juga menyaring sekali per hari.
    const kunci = `bdk_funnel_${ref}_${tahap}`;
    if (sessionStorage.getItem(kunci)) return;
    sessionStorage.setItem(kunci, "1");
    void fetch("/api/funnel", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tahap, vid: ambilVid(), utm: sessionStorage.getItem(UTM_KEY), halaman: location.pathname }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* sessionStorage/cookie diblokir: lewati */
  }
}

export default function FunnelTracker() {
  const pathname = usePathname();

  useEffect(() => {
    try {
      const utm = new URLSearchParams(location.search).get("utm_source");
      if (utm) sessionStorage.setItem(UTM_KEY, utm.slice(0, 100));
    } catch { /* abaikan */ }
    if (pathname === "/") kirim("lihat_lp");
    else if (pathname === "/daftar") kirim("buka_form");
  }, [pathname]);

  useEffect(() => {
    const onKlik = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || location.pathname === "/daftar") return;
      try {
        const u = new URL(a.href, location.href);
        if (u.origin === location.origin && u.pathname === "/daftar") kirim("klik_daftar");
      } catch { /* href tidak valid */ }
    };
    const onFokus = (e: FocusEvent) => {
      if (location.pathname !== "/daftar") return;
      const t = e.target as Element | null;
      if (t && t.closest("form") && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) kirim("mulai_isi");
    };
    document.addEventListener("click", onKlik, true);
    document.addEventListener("focusin", onFokus, true);
    return () => {
      document.removeEventListener("click", onKlik, true);
      document.removeEventListener("focusin", onFokus, true);
    };
  }, []);

  return null;
}
