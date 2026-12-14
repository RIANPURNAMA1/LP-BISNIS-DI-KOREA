import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { STATUS_DIABSEN } from "@/lib/absensi";
import { STATUS_MENGUNCI } from "@/lib/jadwal";
import { formatTanggal } from "@/lib/jadwal-format";
import { notifyPesertaWaTidakHadirBp } from "@/lib/wa-notif";
import { notifyTidakHadirBp } from "@/lib/email";
import { KEHADIRAN, type Kehadiran } from "@/lib/status-peserta";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

/**
 * Simpan absensi satu peserta di jadwal BP.
 * PUT { kehadiran: "hadir" | "tidak_hadir" | "", alasan?: string }
 * - "hadir": alasan dikosongkan.
 * - "tidak_hadir": alasan (keterangan kenapa tidak hadir) disimpan, opsional.
 * - "": batalkan absensi (kembali ke belum diabsen).
 */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const id = parseInt(params.id, 10);
    const body = await req.json().catch(() => null);
    const kehadiran = body?.kehadiran as Kehadiran;
    if (!Number.isInteger(id) || !KEHADIRAN.includes(kehadiran)) return fail("Data absensi tidak valid.");

    const alasanMentah = typeof body?.alasan === "string" ? body.alasan.trim() : "";
    if (alasanMentah.length > 500) return fail("Keterangan maksimal 500 karakter.");

    const sesi = await prisma.jadwalSesi.findUnique({
      where: { id },
      select: { status: true, kehadiran: true, tanggal: true, jam: true, pendaftaranId: true, pendaftaran: { select: { nama: true, whatsapp: true, email: true } } },
    });
    if (!sesi) return fail("Jadwal peserta tidak ditemukan.", 404);
    if (!STATUS_DIABSEN.includes(sesi.status)) return fail("Jadwal ini sudah dibatalkan/ditolak.", 409);

    // Status jadwal mengikuti absensi:
    //  hadir       → "selesai"     : BP sudah diikuti, peserta tidak bisa memilih jadwal lagi
    //  tidak_hadir → "tidak_hadir" : jadwal tidak lagi aktif, peserta boleh memilih jadwal BP lain
    //  ""          → "dikonfirmasi": absensi dibatalkan, jadwal kembali aktif
    const statusBaru = kehadiran === "hadir" ? "selesai" : kehadiran === "tidak_hadir" ? "tidak_hadir" : "dikonfirmasi";

    // Peserta yang tidak hadir mungkin sudah memilih jadwal baru. Jadwal lama tidak boleh diaktifkan lagi
    // (hadir / batal absen) selama jadwal barunya masih berjalan — dua jadwal aktif sekaligus tidak diizinkan.
    if (sesi.status === "tidak_hadir" && statusBaru !== "tidak_hadir") {
      const lain = await prisma.jadwalSesi.findFirst({
        where: { pendaftaranId: sesi.pendaftaranId, id: { not: id }, status: { in: [...STATUS_MENGUNCI] } },
        select: { tanggal: true, jam: true },
      });
      if (lain)
        return fail(`Peserta sudah memilih jadwal BP baru (${lain.tanggal} ${lain.jam}). Batalkan jadwal baru itu dulu bila absensi ini mau diubah.`, 409);
    }

    const data = await prisma.jadwalSesi.update({
      where: { id },
      data: {
        status: statusBaru,
        kehadiran,
        alasanTidakHadir: kehadiran === "tidak_hadir" ? alasanMentah || null : null,
        absenAt: kehadiran ? new Date() : null,
      },
      select: { id: true, kehadiran: true, alasanTidakHadir: true, absenAt: true },
    });
    // Baru saja ditandai tidak hadir → ajak peserta memilih jadwal BP lain (WA + email, di latar belakang).
    if (kehadiran === "tidak_hadir" && sesi.kehadiran !== "tidak_hadir") {
      const tgl = formatTanggal(sesi.tanggal);
      void notifyPesertaWaTidakHadirBp({ nama: sesi.pendaftaran.nama, whatsapp: sesi.pendaftaran.whatsapp, tanggal: tgl, jam: sesi.jam });
      void notifyTidakHadirBp({ nama: sesi.pendaftaran.nama, email: sesi.pendaftaran.email, tanggal: tgl, jam: sesi.jam });
    }
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("PUT /api/admin/absensi/sesi/[id] error:", error);
    return fail("Terjadi kesalahan server.", 500);
  }
}
