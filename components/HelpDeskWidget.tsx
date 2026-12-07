"use client";

import { useEffect } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { HELPDESK_AKTIF, HELPDESK_SITE_KEY, HELPDESK_URL, helpdesk } from "@/lib/helpdesk";

type Sesi = { user?: { name?: string | null; email?: string | null; role?: string } } | null;

/**
 * Memasang widget Help Desk di seluruh website (dipanggil sekali di app/layout.tsx).
 * Pengguna yang login otomatis dikenali: nama & email terisi di form,
 * dan admin ditandai sebagai "tim" sehingga tombol "Ajukan revisi / fitur" muncul untuknya.
 */
export default function HelpDeskWidget() {
  const pathname = usePathname();

  // Cek sesi saat pindah halaman (login/logout terdeteksi tanpa reload)
  useEffect(() => {
    if (!HELPDESK_AKTIF) return;
    let batal = false;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((s: Sesi) => {
        if (batal) return;
        const u = s?.user;
        if (u && (u.name || u.email)) {
          helpdesk.identify({ nama: u.name || "", kontak: u.email || "", tim: u.role === "admin" });
        } else {
          helpdesk.reset();
        }
      })
      .catch(() => {});
    return () => {
      batal = true;
    };
  }, [pathname]);

  if (!HELPDESK_AKTIF) return null;
  return <Script src={`${HELPDESK_URL}/widget.js`} data-site-key={HELPDESK_SITE_KEY} strategy="afterInteractive" />;
}
