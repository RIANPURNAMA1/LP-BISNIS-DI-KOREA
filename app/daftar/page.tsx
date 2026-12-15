"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import DaftarPage from "@/components/DaftarPage";
import { KATSM_REF_COOKIE, KATSM_VID_COOKIE, bacaCookie, bersihkanRef, bersihkanVid } from "@/lib/katsm-ref";
import { RegistrationFieldError } from "@/components/DaftarPage";
import type {
  RegistrationPayload,
  RegistrationResult,
} from "@/components/DaftarPage";

function FormDaftar() {
  const sp = useSearchParams();
  const source = (sp.get("utm_source") ?? "").trim().slice(0, 100);
  // Kode referral: dari URL (?ref=) atau cookie yang disimpan saat calon peserta mendarat lewat link affiliate.
  const [ref, setRef] = useState<string | null>(null);
  const [vid, setVid] = useState<string | null>(null);
  useEffect(() => {
    const dariUrl = bersihkanRef(sp.get("ref"));
    setRef(dariUrl ?? bersihkanRef(bacaCookie(KATSM_REF_COOKIE)));
    setVid(dariUrl ? bersihkanVid(sp.get("vid")) : bersihkanVid(bacaCookie(KATSM_VID_COOKIE)));
  }, [sp]);
  const [rek, setRek] = useState<{ name: string; code: string } | null>(null);

  useEffect(() => {
    if (!ref) return;
    let off = false;
    fetch(`/api/katsm/affiliate?ref=${ref}`)
      .then((r) => r.json())
      .then((j) => { if (!off && j.found) setRek({ name: j.name, code: j.code }); })
      .catch(() => {});
    return () => { off = true; };
  }, [ref]);

  async function handleSubmit(
    data: RegistrationPayload,
  ): Promise<RegistrationResult> {
    const res = await fetch("/api/pendaftaran", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...data,
        // Kode ref tetap dikirim walau pengecekan nama member gagal/lambat; KAT SM memvalidasi ulang.
        ...(ref ? { katsmRef: rek?.code ?? ref } : {}),
        ...(ref && vid ? { katsmVid: vid } : {}),
        ...(ref && source ? { katsmSource: source } : {}),
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      if (res.status === 409 && err?.field === "email") {
        throw new RegistrationFieldError("email", err.error);
      }
      // 400 = validasi gagal di server: tampilkan alasan pertamanya, bukan pesan koneksi.
      if (res.status === 400 && err?.errors) {
        const [kolom, pesan] =
          Object.entries(err.errors as Record<string, string[]>).find(
            ([, v]) => v?.length,
          ) ?? [];
        if (kolom && pesan?.[0])
          throw new Error(`Data belum valid (${kolom}): ${pesan[0]}`);
      }
      throw new Error(
        "Pendaftaran belum terkirim. Periksa koneksi Anda lalu coba lagi.",
      );
    }
    // Langsung masuk sebagai peserta; jika gagal, peserta diminta login manual.
    const login = await signIn("peserta", {
      email: data.email,
      password: data.password,
      redirect: false,
    }).catch(() => null);
    return { loggedIn: !!login && !login.error };
  }

  return (
    // Nama affiliate tidak ditampilkan ke calon peserta; kode ref tetap dikirim untuk atribusi komisi.
    <DaftarPage onSubmit={handleSubmit} />
  );
}

export default function Daftar() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
          Memuat formulir pendaftaran...
        </div>
      }
    >
      <FormDaftar />
    </Suspense>
  );
}
