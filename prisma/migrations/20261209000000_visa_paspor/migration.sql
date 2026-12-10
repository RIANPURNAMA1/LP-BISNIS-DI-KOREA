-- Status visa & paspor peserta (kolom sudah ada di schema.prisma tetapi belum punya migrasi,
-- sehingga database production error P2022 "column visa_status does not exist").
-- Kosong ('') untuk data lama.
ALTER TABLE `pendaftaran`
    ADD COLUMN `visa_status` VARCHAR(20) NOT NULL DEFAULT '',
    ADD COLUMN `visa_berlaku_sampai` DATE NULL,
    ADD COLUMN `paspor_status` VARCHAR(20) NOT NULL DEFAULT '',
    ADD COLUMN `paspor_berlaku_sampai` DATE NULL;
