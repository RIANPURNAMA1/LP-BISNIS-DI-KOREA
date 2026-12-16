-- Funnel link member KAT SM: tahap perjalanan calon peserta (tanpa data pribadi, simpan 90 hari)
CREATE TABLE `funnel_event` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `katsm_ref` VARCHAR(20) NOT NULL,
    `vid` VARCHAR(64) NOT NULL,
    `tahap` VARCHAR(20) NOT NULL,
    `halaman` VARCHAR(200) NULL,
    `utm_source` VARCHAR(100) NULL,
    `perangkat` VARCHAR(20) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `funnel_event_katsm_ref_created_at_idx`(`katsm_ref`, `created_at`),
    INDEX `funnel_event_vid_tahap_created_at_idx`(`vid`, `tahap`, `created_at`),
    INDEX `funnel_event_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
