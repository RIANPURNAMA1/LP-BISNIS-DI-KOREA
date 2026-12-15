import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { pilihJadwal } from "@/lib/jadwal-format";
import { hitungStatusPeserta, infoStatusPeserta } from "@/lib/status-peserta";
import { ambilStatusKustom } from "@/lib/status-peserta-db";
import { GRUP_FOLLOW_UP, followUpInfo, isFollowUpStatus, statusDalamGrup, type FollowUpGrup } from "@/lib/follow-up";

export const dynamic = "force-dynamic";

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/** Peserta yang masuk daftar follow up: sudah bayar (akses aktif). */
const SUDAH_BAYAR = { aksesAktifAt: { not: null } } satisfies Prisma.PendaftaranWhereInput;

/**
 * Daftar peserta sudah bayar untuk di-follow up.
 * Query: grup (belum|fu|tidak_respon|nomor_tidak_aktif|siap_bp), status (nilai persis), search, page, limit.
 */
export async function GET(req: NextRequest) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const url = new URL(req.url);
    const search = (url.searchParams.get("search") ?? "").trim().slice(0, 100);
    const grup = url.searchParams.get("grup") as FollowUpGrup | null;
    const status = url.searchParams.get("status");
    const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
    const limit = Math.min(100, Math.max(5, parseInt(url.searchParams.get("limit") ?? "20", 10) || 20));

    const base: Prisma.PendaftaranWhereInput = {
      ...SUDAH_BAYAR,
      ...(search
        ? { OR: [{ nama: { contains: search } }, { email: { contains: search } }, { whatsapp: { contains: search } }] }
        : {}),
    };
    const filter: Prisma.PendaftaranWhereInput =
      status !== null && isFollowUpStatus(status)
        ? { followUpStatus: status }
        : grup && GRUP_FOLLOW_UP.some((g) => g.key === grup)
          ? { followUpStatus: { in: statusDalamGrup(grup) } }
          : {};
    const where = { ...base, ...filter };

    const [total, rows, perStatus] = await Promise.all([
      prisma.pendaftaran.count({ where }),
      prisma.pendaftaran.findMany({
        where,
        // Yang belum pernah dihubungi / paling lama tidak disentuh tampil dulu, lalu yang terbaru bayar.
        orderBy: [{ followUpAt: { sort: "asc", nulls: "first" } }, { aksesAktifAt: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          nama: true,
          whatsapp: true,
          email: true,
          kabupaten: true,
          posisiKonsultasi: true,
          aksesAktifAt: true,
          aksesVia: true,
          statusManual: true,
          followUpStatus: true,
          followUpCatatan: true,
          followUpAt: true,
          waitinglist: { select: { status: true } },
          jadwal: {
            orderBy: { createdAt: "desc" },
            select: { status: true, tanggal: true, jam: true, kehadiran: true },
          },
          _count: { select: { followUps: true } },
        },
      }),
      prisma.pendaftaran.groupBy({ by: ["followUpStatus"], where: base, _count: { _all: true } }),
    ]);

    const jumlah: Record<string, number> = {};
    for (const r of perStatus) jumlah[followUpInfo(r.followUpStatus).value] = (jumlah[followUpInfo(r.followUpStatus).value] ?? 0) + r._count._all;

    return NextResponse.json({
      success: true,
      data: rows.map((r) => {
        const jadwal = pilihJadwal(r.jadwal);
        return {
          id: r.id,
          nama: r.nama,
          whatsapp: r.whatsapp,
          email: r.email,
          kabupaten: r.kabupaten,
          posisi: r.posisiKonsultasi,
          aksesAktifAt: r.aksesAktifAt,
          aksesVia: r.aksesVia,
          followUpStatus: r.followUpStatus,
          followUpCatatan: r.followUpCatatan,
          followUpAt: r.followUpAt,
          jumlahRiwayat: r._count.followUps,
          jadwal: jadwal && jadwal.status !== "batal" && jadwal.status !== "ditolak" ? { tanggal: jadwal.tanggal, jam: jadwal.jam } : null,
          statusPeserta: hitungStatusPeserta({
            aksesAktifAt: r.aksesAktifAt,
            jadwalStatus: jadwal?.status,
            waitingStatus: r.waitinglist?.status,
            kehadiran: jadwal?.kehadiran,
          }),
          statusManual: r.statusManual,
        };
      }),
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      page,
      jumlah,
    });
  } catch (error) {
    console.error("GET /api/admin/follow-up error:", error);
    return fail("Terjadi kesalahan server.", 500);
  }
}
