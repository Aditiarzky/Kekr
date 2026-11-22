import { z } from "zod";

export const ADMIN_SETTING_DEFINITIONS = {
  "job.lease_seconds": {
    min: 60,
    max: 86400,
    default: 900,
    description: "Batas waktu satu job sebelum dikembalikan ke antrean",
  },
  "quota.data_request.concurrent": {
    min: 1,
    max: 50,
    default: 2,
    description: "Permintaan aktif bersamaan per akun",
  },
  "quota.data_request.monthly": {
    min: 0,
    max: 10000,
    default: 10,
    description:
      "Permintaan data baru per akun per bulan (1 permintaan = 1 kategori di 1 kecamatan)",
  },
  "quota.export.monthly_rows": {
    min: 0,
    max: 1000000,
    default: 500,
    description: "Baris export per akun per bulan",
  },
  "quota.global.jobs_daily": {
    min: 0,
    max: 100000,
    default: 50,
    description: "Batas job scrape global per hari (nilai awal, belum diukur)",
  },
  "runner.offline_after_seconds": {
    min: 15,
    max: 3600,
    default: 90,
    description: "Runner dianggap offline bila tidak ada heartbeat selama ini",
  },
  "stale_days.default": {
    min: 1,
    max: 365,
    default: 30,
    description: "Masa basi kategori lainnya (hari)",
  },
  "stale_days.fast": {
    min: 1,
    max: 365,
    default: 30,
    description: "Masa basi kategori cepat berubah (hari)",
  },
  "stale_days.stable": {
    min: 1,
    max: 365,
    default: 60,
    description: "Masa basi kategori relatif stabil (hari)",
  },
} as const;

export type AdminSettingKey = keyof typeof ADMIN_SETTING_DEFINITIONS;

// Skema Zod dinamis untuk memvalidasi payload PUT
const shape = Object.fromEntries(
  Object.entries(ADMIN_SETTING_DEFINITIONS).map(([key, def]) => [
    key,
    // Terima number atau string angka (misal "900" atau 900), konversi ke integer aman
    z
      .preprocess(
        (val) =>
          typeof val === "string" && val.trim() !== "" ? Number(val) : val,
        z
          .number({ error: "Harus berupa angka" })
          .int("Harus bilangan bulat")
          .safe("Angka melebihi batas aman (overflow)")
          .min(def.min, `Minimal ${def.min}`)
          .max(def.max, `Maksimal ${def.max}`),
      )
      .optional(),
  ]),
);

// .strict() otomatis menolak key asing (termasuk scraper.lang atau typo key)
export const updateAdminSettingsSchema = z
  .object(shape)
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu pengaturan harus dikirim",
  });
