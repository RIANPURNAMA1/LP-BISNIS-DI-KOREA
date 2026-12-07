-- Tautan permintaan ke tiket di Help Desk (helpdesk-next).
ALTER TABLE `permintaan_fitur`
    ADD COLUMN `helpdesk_kode` VARCHAR(16) NULL,
    ADD COLUMN `helpdesk_url` VARCHAR(500) NOT NULL DEFAULT '';
