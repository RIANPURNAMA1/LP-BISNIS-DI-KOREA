-- Jenis kelamin pendaftar (laki_laki | perempuan). Data lama dibiarkan kosong.
ALTER TABLE `pendaftaran` ADD COLUMN `jenis_kelamin` VARCHAR(20) NOT NULL DEFAULT '';
