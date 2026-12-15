import crypto from "node:crypto";
import prisma from "@/lib/db";
import { getHarga } from "@/lib/pembayaran";

/**
 * Webhook ke KAT SM (POST {KATSM_URL}/api/v1/webhooks/bdk).
 * Header X-KATSM-Signature: sha256=<HMAC-SHA256(body, KATSM_WEBHOOK_SECRET)>
 * — secret harus sama dengan BDK_WEBHOOK_SECRET di KAT SM.
 * Hanya pendaftar yang datang lewat link affiliate KAT SM (katsmRef terisi) yang dikirim.
 * KAT SM idempoten per event_id, jadi pengiriman ulang aman.
 */

type Kirim = { type: string; eventId: string; data: Record<string, unknown> };

const externalId = (pendaftaranId: number) => `BDK-${pendaftaranId}`;

async function kirim({ type, eventId, data }: Kirim): Promise<boolean> {
  const secret = process.env.KATSM_WEBHOOK_SECRET;
  if (!secret) {
    console.warn("[katsm-webhook] KATSM_WEBHOOK_SECRET kosong — webhook tidak dikirim.");
    return false;
  }
  const base = process.env.KATSM_URL || "http://localhost:3100";
  const body = JSON.stringify({ event_id: eventId, type, data });
  const signature = "sha256=" + crypto.createHmac("sha256", secret).update(body, "utf8").digest("hex");

  for (let percobaan = 1; percobaan <= 3; percobaan++) {
    try {
      const res = await fetch(`${base}/api/v1/webhooks/bdk`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-katsm-signature": signature },
        body,
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) return true;
      const teks = await res.text().catch(() => "");
      console.error(`[katsm-webhook] ${type} ${eventId} → HTTP ${res.status} ${teks.slice(0, 300)}`);
      // 4xx = payload/signature salah: kirim ulang tidak akan berhasil.
      if (res.status < 500) return false;
    } catch (e) {
      console.error(`[katsm-webhook] ${type} ${eventId} percobaan ${percobaan} gagal:`, e instanceof Error ? e.message : e);
    }
    await new Promise((r) => setTimeout(r, percobaan * 2000));
  }
  return false;
}

async function dataPendaftar(pendaftaranId: number) {
  return prisma.pendaftaran.findUnique({
    where: { id: pendaftaranId },
    select: { id: true, nama: true, whatsapp: true, email: true, kabupaten: true, katsmRef: true, katsmVid: true },
  });
}

/** registration.created — membuat lead + order (harga BDK) di KAT SM untuk affiliate pemilik ref. */
export async function kirimPendaftaranKeKatsm(pendaftaranId: number): Promise<boolean> {
  const p = await dataPendaftar(pendaftaranId);
  if (!p?.katsmRef) return false;
  return kirim({
    type: "registration.created",
    eventId: `bdk-reg-${p.id}`,
    data: {
      external_id: externalId(p.id),
      name: p.nama,
      whatsapp: p.whatsapp,
      email: p.email,
      city: p.kabupaten,
      ref: p.katsmRef,
      vid: p.katsmVid,
      product_code: "BDK",
      // Dasar komisi = harga BDK (tanpa kode unik transfer).
      gross_amount: await getHarga(),
      discount: 0,
    },
  });
}

/** payment.paid — order di KAT SM jadi PAID dan komisi affiliate masuk ke saldo iklan. */
export async function kirimPembayaranKeKatsm(pembayaranId: number): Promise<boolean> {
  const bayar = await prisma.pembayaranKonsultasi.findUnique({
    where: { id: pembayaranId },
    select: { id: true, pendaftaranId: true, jumlah: true, metode: true, status: true },
  });
  if (!bayar || bayar.status !== "dikonfirmasi") return false;
  const p = await dataPendaftar(bayar.pendaftaranId);
  if (!p?.katsmRef) return false;
  // Pastikan order sudah ada di KAT SM (event pendaftaran idempoten — duplikat diabaikan).
  if (!(await kirimPendaftaranKeKatsm(p.id))) return false;
  return kirim({
    type: "payment.paid",
    eventId: `bdk-paid-${bayar.id}`,
    data: { external_id: externalId(p.id), amount: bayar.jumlah, method: bayar.metode },
  });
}

/**
 * Akses diaktifkan manual oleh admin BDK → di KAT SM dianggap lunas (harga BDK), sehingga
 * tracking member berubah jadi "Lunas" dan komisi member ikut masuk. Satu kali per aktivasi.
 */
export async function kirimAksesManualKeKatsm(pendaftaranId: number): Promise<boolean> {
  const p = await prisma.pendaftaran.findUnique({
    where: { id: pendaftaranId },
    select: { id: true, katsmRef: true, aksesAktifAt: true, aksesVia: true },
  });
  if (!p?.katsmRef || !p.aksesAktifAt || p.aksesVia !== "manual") return false;
  if (!(await kirimPendaftaranKeKatsm(p.id))) return false;
  return kirim({
    type: "payment.paid",
    eventId: `bdk-manual-${p.id}-${p.aksesAktifAt.getTime()}`,
    data: { external_id: externalId(p.id), amount: await getHarga(), method: "manual_admin" },
  });
}

/** payment.refunded — pembayaran yang sudah dikonfirmasi dibatalkan: komisi di KAT SM dibalik. */
export async function kirimPembatalanKeKatsm(pendaftaranId: number, alasan: string): Promise<boolean> {
  const p = await dataPendaftar(pendaftaranId);
  if (!p?.katsmRef) return false;
  return kirim({
    type: "payment.refunded",
    eventId: `bdk-refund-${p.id}-${Date.now()}`,
    data: { external_id: externalId(p.id), reason: alasan || "Pembayaran dibatalkan admin BDK" },
  });
}

/** Jalankan di latar belakang: kegagalan webhook tidak boleh menggagalkan proses BDK. */
export function diLatar(job: Promise<unknown>) {
  void job.catch((e) => console.error("[katsm-webhook]", e));
}
