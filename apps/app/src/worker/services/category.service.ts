import { HTTPException } from "hono/http-exception";
import type { Database } from "../db/index.js";
import { createCategory, findCategoryBySlug } from "../models/catalog.repository.js";

const MODERATION_URL = "https://api.openai.com/v1/moderations";
const MODERATION_MODEL = "omni-moderation-latest";

export async function createUserCategory(
  db: Database,
  apiKey: string | undefined,
  input: { name: string },
) {
  const name = input.name.trim();
  const slug = slugify(name);
  if (!slug) {
    throw new HTTPException(400, { message: "Nama kategori tidak valid." });
  }

  if (isLocallyProhibitedCategoryName(name)) {
    throw new HTTPException(400, {
      message: "Nama kategori mengandung kata yang tidak pantas.",
    });
  }

  if (!apiKey) {
    throw new HTTPException(503, {
      message: "Moderasi kategori belum dikonfigurasi.",
    });
  }

  const moderation = await moderateCategoryName(apiKey, name);
  if (moderation === "unavailable") {
    throw new HTTPException(503, {
      message: "Moderasi kategori sedang tidak tersedia. Coba lagi nanti.",
    });
  }
  if (moderation) {
    throw new HTTPException(400, {
      message: "Nama kategori tidak dapat digunakan.",
    });
  }

  const existing = await findCategoryBySlug(db, slug);
  if (existing) {
    if (existing.isActive) return existing;
    throw new HTTPException(409, { message: "Kategori sudah pernah dibuat." });
  }

  try {
    return await createCategory(db, {
      slug,
      name,
      queryTemplate: name,
    });
  } catch (error) {
    if (isUniqueConstraint(error)) {
      const category = await findCategoryBySlug(db, slug);
      if (category?.isActive) return category;
      throw new HTTPException(409, { message: "Kategori sudah pernah dibuat." });
    }
    throw error;
  }
}

async function moderateCategoryName(
  apiKey: string,
  name: string,
): Promise<boolean | "unavailable"> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(MODERATION_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model: MODERATION_MODEL, input: name }),
      signal: controller.signal,
    });
    if (!response.ok) return "unavailable";
    const body = await response.json() as {
      results?: Array<{ flagged?: boolean }>;
    };
    return body.results?.[0]?.flagged === true;
  } catch {
    return "unavailable";
  } finally {
    clearTimeout(timeout);
  }
}

function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function isLocallyProhibitedCategoryName(value: string) {
  const normalized = normalizeForModeration(value);
  const compact = normalized.replace(/[^a-z0-9]/g, "");
  const prohibited = [
    "anjing",
    "anjng",
    "anjrit",
    "asu",
    "bajingan",
    "bangsat",
    "brengsek",
    "babi",
    "goblok",
    "tolol",
    "kontol",
    "memek",
    "pepek",
    "pantek",
    "jancok",
    "jancuk",
    "kampret",
    "ngewe",
    "ngentot",
  ];

  return prohibited.some((term) =>
    compact.includes(normalizeCompactTerm(term)),
  );
}

function normalizeForModeration(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[*_~-]/g, "")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/[$]/g, "s");
}

function normalizeCompactTerm(value: string) {
  return normalizeForModeration(value).replace(/[^a-z0-9]/g, "");
}

function isUniqueConstraint(error: unknown) {
  return error instanceof Error && /unique|constraint/i.test(error.message);
}
