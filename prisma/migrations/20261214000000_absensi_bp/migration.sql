-- Absensi Business Presentation per jadwal peserta.
-- kehadiran: '' = belum diabsen | 'hadir' | 'tidak_hadir'
ALTER TABLE `jadwal_sesi`
    ADD COLUMN `kehadiran` VARCHAR(20) NOT NULL DEFAULT '',
    ADD COLUMN `alasan_tidak_hadir` VARCHAR(500) NULL,
    ADD COLUMN `absen_at` DATETIME(3) NULL;
