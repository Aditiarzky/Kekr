export function getGeolocationErrorMessage(error: unknown) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    if (typeof record.message === "string" && record.message) return record.message;
    if (typeof record.error === "string" && record.error) return record.error;
    if (typeof record.code === "number") {
      if (record.code === 1) return "Izin lokasi ditolak oleh browser.";
      if (record.code === 2) return "Lokasi tidak tersedia.";
      if (record.code === 3) return "Permintaan lokasi terlalu lama.";
    }
  }
  return "Saran lokasi gagal digunakan.";
}
