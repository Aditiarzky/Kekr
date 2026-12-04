import type { Context, MiddlewareHandler } from 'hono';
import type { AppEnv } from '../types.js';

const RATE_LIMIT_WINDOW_SECONDS = 60;

type OAuthRateLimitOperation = 'google-start' | 'google-callback';

function rateLimitUnavailable(
  c: Context<AppEnv>,
  operation: OAuthRateLimitOperation,
  reason: string,
) {
  console.error('OAuth rate limiter unavailable', { operation, reason });
  c.header('Cache-Control', 'no-store');
  return c.json({ error: 'Layanan login sementara tidak tersedia.' }, 503);
}

export function createOAuthRateLimitMiddleware(
  operation: OAuthRateLimitOperation,
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const limiter = c.env.OAUTH_RATE_LIMITER;
    if (!limiter) return rateLimitUnavailable(c, operation, 'binding-missing');

    const clientIp = c.req.header('CF-Connecting-IP')?.trim();
    if (!clientIp) {
      return rateLimitUnavailable(c, operation, 'client-ip-missing');
    }

    let success: boolean;
    try {
      ({ success } = await limiter.limit({
        key: `umkm-digital-radar:oauth:${operation}:${clientIp}`,
      }));
    } catch {
      return rateLimitUnavailable(c, operation, 'check-failed');
    }

    if (!success) {
      c.header('Cache-Control', 'no-store');
      c.header('Retry-After', String(RATE_LIMIT_WINDOW_SECONDS));
      return c.json(
        { error: 'Terlalu banyak percobaan login. Coba lagi nanti.' },
        429,
      );
    }

    await next();
  };
}
