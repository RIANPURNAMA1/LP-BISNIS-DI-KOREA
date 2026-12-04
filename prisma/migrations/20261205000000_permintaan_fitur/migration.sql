-- Permintaan perbaikan / fitur baru dari admin (halaman Dokumentasi fitur).
CREATE TABLE `permintaan_fitur` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `jenis` VARCHAR(20) NOT NULL,
    `menu` VARCHAR(60) NOT NULL DEFAULT '',
    `fitur` VARCHAR(80) NOT NULL DEFAULT '',
    `judul` VARCHAR(160) NOT NULL,
    `deskripsi` TEXT NOT NULL,
    `prioritas` VARCHAR(10) NOT NULL DEFAULT 'sedang',
    `status` VARCHAR(15) NOT NULL DEFAULT 'baru',
    `catatan_developer` TEXT NOT NULL,
    `pengaju` VARCHAR(255) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `permintaan_fitur_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
