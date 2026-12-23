export const DIGITAL_TIERS = ["untouched", "basic", "growing", "mature"] as const;
export type DigitalTier = (typeof DIGITAL_TIERS)[number];

export type DigitalBreakdownItem = {
  key: "website" | "photo" | "hours" | "about" | "phone" | "reviews" | "rating" | "active";
  points: number;
  max: number;
};

export type ScoreInput = {
  websiteType: string;
  hasThumbnail: number;
  hasHours: number;
  hasAbout: number;
  phone: string | null;
  reviewCount: number;
  reviewRating: number | null;
  lastReviewAt: number | null;
};

const YEAR_SECONDS = 365 * 86_400;

export function digitalTier(score: number): DigitalTier {
  if (score >= 75) return "mature";
  if (score >= 50) return "growing";
  if (score >= 25) return "basic";
  return "untouched";
}

export function scorePlace(place: ScoreInput, now = Math.floor(Date.now() / 1000)) {
  // Website resmi 30; WhatsApp/sosmed/marketplace/lainnya 10; tanpa 0.
  const website = place.websiteType === "website" ? 30 : place.websiteType === "none" ? 0 : 10;
  const reviews = place.reviewCount >= 15 ? 15 : place.reviewCount >= 5 ? 10 : place.reviewCount >= 1 ? 5 : 0;
  const active = place.lastReviewAt !== null && now - place.lastReviewAt <= YEAR_SECONDS;
  const breakdown: DigitalBreakdownItem[] = [
    { key: "website", points: website, max: 30 },
    { key: "photo", points: place.hasThumbnail === 1 ? 10 : 0, max: 10 },
    { key: "hours", points: place.hasHours === 1 ? 10 : 0, max: 10 },
    { key: "about", points: place.hasAbout === 1 ? 10 : 0, max: 10 },
    { key: "phone", points: place.phone?.trim() ? 10 : 0, max: 10 },
    { key: "reviews", points: reviews, max: 15 },
    { key: "rating", points: (place.reviewRating ?? 0) >= 4 ? 5 : 0, max: 5 },
    { key: "active", points: active ? 10 : 0, max: 10 },
  ];
  const score = breakdown.reduce((total, item) => total + item.points, 0);
  return { digital_score: score, digital_tier: digitalTier(score), digital_breakdown: breakdown };
}
