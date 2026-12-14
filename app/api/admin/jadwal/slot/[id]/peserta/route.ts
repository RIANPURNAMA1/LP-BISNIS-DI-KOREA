import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { STATUS_MENGUNCI } from "@/lib/jadwal";
import { ambilPesertaKonsultasi, kirimNotifikasiJadwal, pesanKursi } from "@/lib/jadwal-peserta";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

const CATATAN_MANUAL = "Ditambahkan manual oleh admin.";
const UKURAN_HALAMAN = 20;
const MAKS_SEKALI = 50;

/**
 * Daftar peserta yang bisa ditambahkan ke slot: belum punya jadwal aktif.
 * Mendukung pencarian (nama/email/WhatsApp) dan halaman; waitinglist tampil lebih dulu.
 */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const slotId = parseInt(params.id, 10);
    if (!Number.isInteger(slotId)) return fail("ID tidak valid.");

    const url = new URL(req.url);
    const search = (url.searchParams.get("search") ?? "").trim().slice(0, 100);
    const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10) || 1);

    const where = {
      jadwal: { none: { status: { in: [...STATUS_MENGUNCI] } } },
      ...(search
        ? {
            OR: [
              { nama: { contains: search } },
              { email: { contains: search } },
              { whatsapp: { contains: search } },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      prisma.pendaftaran.count({ where }),
      prisma.pendaftaran.findMany({
        where,
        orderBy: [{ nama: "asc" }, { id: "asc" }],
        skip: (page - 1) * UKURAN_HALAMAN,
        take: UKURAN_HALAMAN,
        select: {
          id: true,
          nama: true,
          whatsapp: true,
          email: true,
          posisiKonsultasi: true,
          aksesAktifAt: true,
          waitinglist: { select: { status: true } },
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: rows.map((r) => ({
        id: r.id,
        nama: r.nama,
        whatsapp: r.whatsapp,
        email: r.email,
        posisi: r.posisiKonsultasi,
        aktif: !!r.aksesAktifAt,
        waiting: r.waitinglist?.status === "menunggu" || r.waitinglist?.status === "diproses",
      })),
      total,
      ada_lagi: page * UKURAN_HALAMAN < total,
    });
  } catch (error) {
    console.error("GET /api/admin/jadwal/slot/[id]/peserta error:", error);
    return fail("Terjadi kesalahan server.", 500);
  }
}

/**
 * Admin memasukkan satu atau beberapa peserta ke slot jadwal konsultasi secara manual.
 * Tidak mensyaratkan video selesai / konfirmasi posisi; kursi tetap dibatasi kuota slot,
 * dan satu peserta hanya boleh punya satu jadwal aktif.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);

    const slotId = parseInt(params.id, 10);
    const body = await req.json().catch(() => null);
    const mentah: unknown[] = Array.isArray(body?.pendaftaranIds)
      ? body.pendaftaranIds
      : body?.pendaftaranId !== undefined
        ? [body.pendaftaranId]
        : [];
    const ids = Array.from(new Set(mentah.map(Number))).filter((n) => Number.isInteger(n));
    if (!Number.isInteger(slotId) || ids.length === 0) return fail("Pilih minimal satu peserta.");
    if (ids.length > MAKS_SEKALI) return fail(`Maksimal ${MAKS_SEKALI} peserta sekali tambah.`);

    const slot = await prisma.jadwalSlot.findUnique({ where: { id: slotId } });
    if (!slot) return fail("Slot tidak ditemukan.", 404);
    if (!slot.aktif) return fail("Slot sedang nonaktif. Aktifkan dulu slot ini.", 409);

    const berhasil: { id: number; nama: string }[] = [];
    const gagal: { id: number; nama: string; alasan: string }[] = [];

    for (const pendaftaranId of ids) {
      const peserta = await ambilPesertaKonsultasi(pendaftaranId);
      if (!peserta) {
        gagal.push({ id: pendaftaranId, nama: `#${pendaftaranId}`, alasan: "Peserta tidak ditemukan." });
        continue;
      }

      const aktif = await prisma.jadwalSesi.findFirst({
        where: { pendaftaranId, status: { in: [...STATUS_MENGUNCI] } },
        select: { id: true },
      });
      if (aktif) {
        gagal.push({ id: peserta.id, nama: peserta.nama, alasan: "Sudah punya jadwal aktif." });
        continue;
      }

      const jadwal = await pesanKursi({
        peserta,
        tanggal: slot.tanggal,
        jam: slot.jam,
        kategori: slot.kategori,
        catatan: CATATAN_MANUAL,
        olehAdmin: true,
      });
      if (!jadwal) {
        gagal.push({ id: peserta.id, nama: peserta.nama, alasan: "Slot penuh atau sudah lewat." });
        continue;
      }

      await Promise.all([
        // Peserta tanpa kategori diberi kategori slot, supaya jadwalnya konsisten di admin.
        peserta.posisiKonsultasi
          ? null
          : prisma.pendaftaran.update({
              where: { id: peserta.id },
              data: { posisiKonsultasi: slot.kategori },
            }),
        // Bila peserta sedang di waitinglist, tandai sudah ditambahkan.
        prisma.waitinglist.updateMany({
          where: { pendaftaranId, status: { in: ["menunggu", "diproses"] } },
          data: { status: "ditambahkan" },
        }),
      ]);

      kirimNotifikasiJadwal(peserta, jadwal);
      berhasil.push({ id: peserta.id, nama: peserta.nama });
    }

    if (berhasil.length === 0) {
      return fail(gagal.map((g) => `${g.nama}: ${g.alasan}`).join(" "), 409);
    }
    return NextResponse.json({ success: true, berhasil, gagal }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/jadwal/slot/[id]/peserta error:", error);
    return fail("Terjadi kesalahan server.", 500);
  }
}
