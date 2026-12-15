import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { requireAdmin } from "@/lib/guard";
import prisma from "@/lib/db";
import { getStatusJoin, statusWhere } from "@/lib/statusJoin";
import { posisiWhere } from "@/lib/posisi";
import { notifyPendaftaranBaru, notifyPesertaWa } from "@/lib/wa-notif";
import { notifyPesertaTerdaftar } from "@/lib/email";
import { pilihJadwal } from "@/lib/jadwal-format";
import { hitungStatusPeserta, infoStatusPeserta } from "@/lib/status-peserta";
import { ambilStatusKustom } from "@/lib/status-peserta-db";
import { batasBayarDari, generateKodeBayar } from "@/lib/pembayaran";
import { diLatar, kirimPendaftaranKeKatsm } from "@/lib/katsm-webhook";
import { KATSM_REF_COOKIE, KATSM_VID_COOKIE, bersihkanRef, bersihkanVid } from "@/lib/katsm-ref";
import {
  pendaftaranSchema,
  listQuerySchema,
  serializeTujuan,
  parseTujuan,
} from "@/lib/validations";

// ─── POST — Simpan pendaftaran baru ──────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Validasi dengan Zod
    const result = pendaftaranSchema.safeParse(body);
    if (!result.success) {
      const errors = result.error.flatten().fieldErrors;
      return NextResponse.json(
        { success: false, error: "Validasi gagal.", errors },
        { status: 400 }
      );
    }

    // Email harus unik: satu email hanya boleh mendaftar sekali.
    const email = result.data.email.trim().toLowerCase();
    const sudahAda = await prisma.pendaftaran.findFirst({
      where: { email },
      select: { id: true },
    });
    if (sudahAda) {
      return NextResponse.json(
        {
          success: false,
          field: "email",
          error:
            "Email ini sudah terdaftar. Gunakan email lain atau hubungi admin jika Anda sudah pernah mendaftar.",
        },
        { status: 409 }
      );
    }

    // Simpan ke database via Prisma (password disimpan sebagai hash).
    const { password, katsmRef: refBody, katsmVid: vidBody, katsmSource, visaBerlakuSampai, pasporBerlakuSampai, ...data } = result.data;
    // Cadangan: bila form tidak mengirim kode ref, pakai cookie dari link affiliate (lihat middleware).
    const refCookie = bersihkanRef(req.cookies.get(KATSM_REF_COOKIE)?.value);
    const katsmRef = refBody ?? refCookie ?? undefined;
    const katsmVid = refBody ? vidBody : refCookie ? (bersihkanVid(req.cookies.get(KATSM_VID_COOKIE)?.value) ?? undefined) : undefined;
    const daftarPada = new Date();
    const kodeBayar = await generateKodeBayar();
    const pendaftaran = await prisma.pendaftaran.create({
      data: {
        ...data,
        visaBerlakuSampai: visaBerlakuSampai ? new Date(`${visaBerlakuSampai}T00:00:00Z`) : null,
        pasporBerlakuSampai: pasporBerlakuSampai ? new Date(`${pasporBerlakuSampai}T00:00:00Z`) : null,
        email,
        katsmRef: katsmRef ? katsmRef.toUpperCase() : null,
        katsmVid: katsmVid ?? null,
        katsmSource: katsmSource ?? null,
        password: await bcrypt.hash(password, 10),
        tujuan: serializeTujuan(result.data.tujuan),
        // Kode unik nominal (mis. 011 → Rp99.011) & batas bayar 24 jam sejak daftar.
        kodeBayar,
        batasBayarAt: batasBayarDari(daftarPada),
      },
    });

    // Notifikasi WhatsApp ke admin (di latar belakang; tidak menunda/menggagalkan respons).
    void notifyPendaftaranBaru({
      id: pendaftaran.id,
      nama: pendaftaran.nama,
      whatsapp: pendaftaran.whatsapp,
      email: pendaftaran.email,
      provinsi: pendaftaran.provinsi,
      kabupaten: pendaftaran.kabupaten,
      desa: pendaftaran.desa,
      status: pendaftaran.status,
      ide: pendaftaran.ide,
      pendapatan: pendaftaran.pendapatan,
      tujuan: parseTujuan(pendaftaran.tujuan),
      sumber: pendaftaran.sumber,
      createdAt: pendaftaran.createdAt,
    });

    // Email konfirmasi ke peserta (di latar belakang; gagal kirim tidak memengaruhi pendaftaran).
    void notifyPesertaTerdaftar({ nama: pendaftaran.nama, email: pendaftaran.email });

    // WA ke pendaftar: isi sama dengan email, plus link upload bukti bayar.
    void notifyPesertaWa({
      nama: pendaftaran.nama,
      whatsapp: pendaftaran.whatsapp,
      kodeBayar: pendaftaran.kodeBayar,
      batasBayarAt: pendaftaran.batasBayarAt,
    });

    // Pendaftar lewat link affiliate KAT SM → buat lead/order di KAT SM (di latar belakang).
    if (pendaftaran.katsmRef) diLatar(kirimPendaftaranKeKatsm(pendaftaran.id));

    return NextResponse.json(
      { success: true, id: pendaftaran.id },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/pendaftaran error:", error);
    return NextResponse.json(
      { success: false, error: "Terjadi kesalahan server." },
      { status: 500 }
    );
  }
}

// ─── GET — Daftar pendaftar dengan pagination ────────────────────
export async function GET(req: NextRequest) {
  try {
    const session = await requireAdmin();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: "Tidak terautentikasi." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const query = listQuerySchema.parse(Object.fromEntries(searchParams));

    const kategoriWhere = posisiWhere(query.kategori);
    const baseWhere = {
      ...(query.search
        ? {
            OR: [
              { nama: { contains: query.search } },
              { email: { contains: query.search } },
              { whatsapp: { contains: query.search } },
            ],
          }
        : {}),
      ...statusWhere(query.event, await getStatusJoin()),
      ...kategoriWhere,
    };
    // Meeting lanjutan = peserta yang sudah submit konfirmasi(posisi A–D).
    // Syarat "punya posisi" hanya dipakai bila tidak ada filter kategori,
    // supaya tidak menimpa posisiKonsultasi: "A"–"D" dari filter.
    const meetingWhere = {
      ...baseWhere,
      konsultasiAt: { not: null },
      ...("posisiKonsultasi" in kategoriWhere
        ? {}
        : { posisiKonsultasi: { not: null } }),
    };
    // Belum bayar: akses belum aktif dan tidak ada bukti bayar yang sedang menunggu verifikasi.
    const belumBayarWhere = {
      ...baseWhere,
      aksesAktifAt: null,
      pembayaran: { none: { status: "menunggu" } },
    };
    // Join program: sudah bayar (akses sudah diaktifkan).
    const sudahBayarWhere = {
      ...baseWhere,
      aksesAktifAt: { not: null },
    };
    const where =
      query.bayar === "belum"
        ? belumBayarWhere
        : query.bayar === "sudah"
          ? sudahBayarWhere
          : query.meeting === "1"
            ? meetingWhere
            : baseWhere;

    const [rows, totalSemua, totalMeeting, totalBelumBayar, totalSudahBayar] = await Promise.all([
      prisma.pendaftaran.findMany({
        omit: { password: true },
        where,
        orderBy: { [query.sort]: query.order },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      prisma.pendaftaran.count({ where: baseWhere }),
      prisma.pendaftaran.count({ where: meetingWhere }),
      prisma.pendaftaran.count({ where: belumBayarWhere }),
      prisma.pendaftaran.count({ where: sudahBayarWhere }),
    ]);
    const total =
      query.bayar === "belum"
        ? totalBelumBayar
        : query.bayar === "sudah"
          ? totalSudahBayar
          : query.meeting === "1"
            ? totalMeeting
            : totalSemua;

    // Ambil jadwal milik baris yang tampil untuk ditampilkan di kolom admin.
    const jadwalRows = await prisma.jadwalSesi.findMany({
      where: { pendaftaranId: { in: rows.map((r) => r.id) } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        pendaftaranId: true,
        tanggal: true,
        jam: true,
        status: true,
        catatan: true,
        kehadiran: true,
        alasanTidakHadir: true,
        absenAt: true,
      },
    });
    const jadwalMap = new Map<number, typeof jadwalRows>();
    for (const j of jadwalRows) {
      const list = jadwalMap.get(j.pendaftaranId) ?? [];
      list.push(j);
      jadwalMap.set(j.pendaftaranId, list);
    }
    // Status waitinglist untuk menghitung Status Peserta otomatis.
    const waitingRows = await prisma.waitinglist.findMany({
      where: { pendaftaranId: { in: rows.map((r) => r.id) } },
      select: { pendaftaranId: true, status: true },
    });
    const waitingMap = new Map(waitingRows.map((w) => [w.pendaftaranId, w.status]));
    const kustom = await ambilStatusKustom();

    return NextResponse.json({
      success: true,
      data: rows.map((d) => {
        // Jadwal aktif lebih diprioritaskan daripada jadwal lama yang dibatalkan.
        const jadwal = pilihJadwal(jadwalMap.get(d.id) ?? []);
        const statusPeserta = hitungStatusPeserta({
          aksesAktifAt: d.aksesAktifAt,
          jadwalStatus: jadwal?.status,
          kehadiran: jadwal?.kehadiran,
          waitingStatus: waitingMap.get(d.id),
        });
        return {
          ...d,
          tujuan: parseTujuan(d.tujuan),
          jadwal,
          statusPeserta,
          // Status yang ditampilkan: manual (bila diatur admin) atau otomatis.
          statusInfo: infoStatusPeserta(statusPeserta, d.statusManual, kustom),
        };
      }),
      total,
      totalSemua,
      totalMeeting,
      totalBelumBayar,
      totalSudahBayar,
      page: query.page,
      totalPages: Math.ceil(total / query.limit),
    });
  } catch (error) {
    console.error("GET /api/pendaftaran error:", error);
    return NextResponse.json(
      { success: false, error: "Terjadi kesalahan server." },
      { status: 500 }
    );
  }
}
