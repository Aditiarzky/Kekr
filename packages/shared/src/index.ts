export type WebsiteType =
  | 'none'
  | 'website'
  | 'instagram'
  | 'facebook'
  | 'tiktok'
  | 'whatsapp'
  | 'linkinbio'
  | 'marketplace'
  | 'other';

export function normalizeName(name: string | null | undefined): string {
  return String(name ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9.\s'-]/g, ' ')
    .replace(/^(kabupaten administrasi|kota administrasi|kabupaten|kab\.?|kota|kecamatan|kec\.?)\s+/, '')
    .replace(/[.'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isDomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export function classifyWebsite(value: string | null | undefined): WebsiteType {
  if (!value?.trim()) return 'none';

  let hostname: string;
  try {
    hostname = new URL(value.includes('://') ? value : `https://${value}`)
      .hostname.toLowerCase()
      .replace(/^www\./, '');
  } catch {
    return 'other';
  }

  if (isDomain(hostname, 'wa.me') || isDomain(hostname, 'whatsapp.com')) return 'whatsapp';
  if (isDomain(hostname, 'linktr.ee') || isDomain(hostname, 'bio.link')) return 'linkinbio';
  if (isDomain(hostname, 'instagram.com')) return 'instagram';
  if (isDomain(hostname, 'facebook.com') || isDomain(hostname, 'fb.com')) return 'facebook';
  if (isDomain(hostname, 'tiktok.com')) return 'tiktok';
  if (['tokopedia.com', 'shopee.co.id', 'shopee.com', 'bukalapak.com'].some((domain) => isDomain(hostname, domain))) {
    return 'marketplace';
  }
  return hostname ? 'website' : 'other';
}

export * from "./setting-definitions.js";
