import { describe, expect, it } from "vitest";
import { isLocallyProhibitedCategoryName } from "./category.service.js";

describe("category name moderation", () => {
  it("blocks Indonesian profanity and common obfuscation", () => {
    for (const name of [
      "anjing",
      "anj*ng",
      "anj1ng",
      "asu",
      "bajingan",
      "bangsat",
      "kontol",
      "jancok",
      "jancuk",
      "kampret",
      "ngewe",
      "ngentot",
    ]) {
      expect(isLocallyProhibitedCategoryName(name)).toBe(true);
    }
  });

  it("allows ordinary business category names", () => {
    for (const name of [
      "Warung Makan",
      "Toko Elektronik",
      "Laundry Kiloan",
      "Penyedia Jasa",
    ]) {
      expect(isLocallyProhibitedCategoryName(name)).toBe(false);
    }
  });
});
