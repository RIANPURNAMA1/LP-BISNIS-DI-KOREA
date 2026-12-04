-- Tautan permintaan ke kartu di Task Manager.
ALTER TABLE `permintaan_fitur`
    ADD COLUMN `card_id` VARCHAR(40) NULL,
    ADD COLUMN `card_url` VARCHAR(500) NOT NULL DEFAULT '';
