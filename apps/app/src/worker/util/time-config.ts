/**
 * Mengambil waktu saat ini dalam Unix Epoch (detik - 10 digit).
 * Serasi dengan SQLite unixepoch() / strftime('%s', 'now').
 */
export function nowEpoch(): number {
  return Math.floor(Date.now() / 1000);
}

/**
 * Mengonversi berbagai format waktu (Date, string ISO, ms, atau detik)
 * menjadi Unix Epoch (detik - 10 digit).
 */
export function toEpoch(input?: Date | string | number | null): number {
  if (!input) {
    return nowEpoch();
  }

  // Jika input berupa objek Date
  if (input instanceof Date) {
    return Math.floor(input.getTime() / 1000);
  }

  // Jika input berupa angka (bisa detik 10 digit atau milidetik 13 digit)
  if (typeof input === "number") {
    // Jika lebih dari 10 miliar (tahun 2286), berarti ini milidetik -> bagi 1000
    return input > 9_999_999_999 ? Math.floor(input / 1000) : Math.floor(input);
  }

  // Jika input berupa string tanggal (misal ISO string "2026-12-02T...")
  const parsed = Date.parse(input);
  if (Number.isNaN(parsed)) {
    throw new Error(`Format waktu tidak valid: ${input}`);
  }

  return Math.floor(parsed / 1000);
}

/**
 * Mengonversi Unix Epoch (detik) kembali ke objek Date JS
 * (berguna untuk formatting di log atau email).
 */
export function fromEpoch(epochSeconds: number): Date {
  // Tetap aman jika tidak sengaja menerima milidetik
  const ms = epochSeconds > 9_999_999_999 ? epochSeconds : epochSeconds * 1000;
  return new Date(ms);
}
