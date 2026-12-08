export function encodeCursor<T extends Record<string, unknown>>(
  payload: T,
): string {
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

export function decodeCursor<T extends Record<string, unknown>>(cursor: string): T {
  try {
    const json = Buffer.from(cursor, "base64url").toString("utf-8");
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Invalid cursor payload");
    }
    return parsed as T;
  } catch {
    throw new Error("VALIDATION_ERROR: Format cursor tidak valid");
  }
}
