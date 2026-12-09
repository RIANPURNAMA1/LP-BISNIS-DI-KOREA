"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import DaftarPage from "@/components/DaftarPage";
import { RegistrationFieldError } from "@/components/DaftarPage";
import type {
  RegistrationPayload,
  RegistrationResult,
} from "@/components/DaftarPage";

function FormDaftar() {
  const sp = useSearchParams();
  const ref = (sp.get("ref") ?? "").trim().toUpperCase();
  const vid = (sp.get("vid") ?? "").trim().toLowerCase();
  const source = (sp.get("utm_source") ?? "").trim().slice(0, 100);
  const refValid = /^[A-Z0-9]{1,20}$/.test(ref);
  const [rek, setRek] = useState<{ name: string; code: string } | null>(null);

  useEffect(() => {
    if (!refValid) return;
    let off = false;
    fetch(`/api/katsm/affiliate?ref=${ref}`)
      .then((r) => r.json())
      .then((j) => { if (!off && j.found) setRek({ name: j.name, code: j.code }); })
      .catch(() => {});
    return () => { off = true; };
  }, [ref, refValid]);

  async function handleSubmit(
    data: RegistrationPayload,
  ): Promise<RegistrationResult> {
    const res = await fetch("/api/pendaftaran", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...data,
        ...(rek ? { katsmRef: rek.code } : {}),
        ...(rek && /^[a-f0-9]{1,64}$/.test(vid) ? { katsmVid: vid } : {}),
        ...(rek && source ? { katsmSource: source } : {}),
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
    <DaftarPage
      onSubmit={handleSubmit}
      rekomendasi={
        rek ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <p className="text-xs font-medium uppercase tracking-wide text-emerald-600">Direkomendasikan oleh</p>
            <p className="mt-0.5 font-semibold">{rek.name} <span className="font-mono text-xs font-normal text-emerald-600">({rek.code})</span></p>
          </div>
        ) : null
      }
    />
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
