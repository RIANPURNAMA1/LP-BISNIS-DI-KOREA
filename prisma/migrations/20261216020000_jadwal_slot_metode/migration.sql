-- Metode BP per slot: online (Zoom) / offline (lokasi tatap muka)
ALTER TABLE `jadwal_slot`
  ADD COLUMN `metode` VARCHAR(10) NOT NULL DEFAULT 'online',
  ADD COLUMN `lokasi_nama` VARCHAR(150) NULL,
  ADD COLUMN `lokasi_alamat` VARCHAR(500) NULL,
  ADD COLUMN `maps_link` VARCHAR(500) NULL;
