-- CreateTable
CREATE TABLE `status_join` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `value` VARCHAR(30) NOT NULL,
    `label` VARCHAR(60) NOT NULL,
    `warna` VARCHAR(20) NOT NULL DEFAULT 'slate',
    `urutan` INTEGER NOT NULL DEFAULT 0,
    `sistem` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `status_join_value_key`(`value`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `status_join` (`value`, `label`, `warna`, `urutan`, `sistem`, `updated_at`) VALUES
  ('', 'Belum ikut', 'slate', 1, true, NOW(3)),
  ('join', 'Sudah join bisnis', 'amber', 2, true, NOW(3)),
  ('webinar', 'Ikut webinar', 'sky', 3, false, NOW(3)),
  ('seminar', 'Ikut seminar', 'emerald', 4, false, NOW(3)),
  ('keduanya', 'Webinar & seminar', 'blue', 5, false, NOW(3));
