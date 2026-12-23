export type PlaceWebsiteType =
  | "none"
  | "website"
  | "instagram"
  | "facebook"
  | "tiktok"
  | "whatsapp"
  | "linkinbio"
  | "marketplace"
  | "other";

export type PlaceRegionMatch = "matched" | "unmatched" | "review";

export type DigitalTier = "untouched" | "basic" | "growing" | "mature";

export type PlaceSort = "score_asc" | "score_desc" | "rating_desc" | "reviews_desc" | "name_asc";

export type DigitalBreakdownItem = {
  key: "website" | "photo" | "hours" | "about" | "phone" | "reviews" | "rating" | "active";
  points: number;
  max: number;
};

export type PlaceItem = {
  digital_score: number;
  digital_tier: DigitalTier;
  digital_breakdown: DigitalBreakdownItem[];
  id: number;
  place_id: string;
  cid: string | null;
  title: string;
  category_raw: string | null;
  address: string | null;
  borough_raw: string | null;
  region_code: string | null;
  regency_code: string | null;
  region_match: PlaceRegionMatch;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  website_raw: string | null;
  website_type: PlaceWebsiteType;
  thumbnail_url: string | null;
  review_count: number;
  review_rating: number | null;
  last_review_at: number | null;
  has_thumbnail: boolean;
  has_hours: boolean;
  has_about: boolean;
  first_seen_at: number;
  last_fetched_at: number;
  is_watched: boolean;
};

export type PlaceCoverage = {
  category_id: number;
  category_name: string;
  region_code: string;
  region_name: string;
  region_level: number;
  last_fetched_at: number | null;
  result_count: number | null;
};

export type PlaceDetail = PlaceItem & {
  coverages: PlaceCoverage[];
};

export type PlacesListQuery = {
  region_code: string;
  category_id: number;
  website_type?: PlaceWebsiteType;
  region_match?: PlaceRegionMatch;
  watched?: boolean;
  q?: string;
  has_phone?: boolean;
  min_rating?: number;
  incomplete?: boolean;
  location_uncertain?: boolean;
  tier?: DigitalTier;
  sort?: PlaceSort;
  limit?: number;
  cursor?: string;
};

export type PlacesListResponse = {
  ok: boolean;
  data: {
    items: PlaceItem[];
    next_cursor: string | null;
    has_next_page: boolean;
    region_code: string;
    category_id: number;
    total: number;
    summary: {
      total: number;
      average_score: number;
      tiers: Record<DigitalTier, number>;
    };
  };
};
