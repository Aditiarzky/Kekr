import { z } from "zod";

export const scrapePlaceSchema = z.object({
  place_id: z.string().trim().min(1).max(256),
  cid: z.string().max(128).nullable().optional(),
  title: z.string().trim().min(1).max(300),
  category: z.string().max(300).nullable().optional(),
  address: z.string().max(1000).nullable().optional(),
  borough: z.string().max(200).nullable().optional(),
  latitude: z.number().finite().min(-90).max(90).nullable().optional(),
  longitude: z.number().finite().min(-180).max(180).nullable().optional(),
  phone: z.string().max(80).nullable().optional(),
  website: z.string().max(2048).nullable().optional(),
  thumbnail_url: z.string().url().max(2048).refine((value) => {
    const protocol = new URL(value).protocol;
    return protocol === "http:" || protocol === "https:";
  }).nullable().optional(),
  review_count: z.number().int().safe().nonnegative(),
  review_rating: z.number().finite().min(0).max(5).nullable(),
  last_review_at: z.number().int().safe().nonnegative().nullable(),
  has_thumbnail: z.boolean(),
  has_hours: z.boolean(),
  has_about: z.boolean(),
}).strict();

export const scrapeResultsSchema = z.object({
  places: z.array(scrapePlaceSchema).min(1).max(20),
}).strict();

export type ScrapePlaceInput = z.infer<typeof scrapePlaceSchema>;
