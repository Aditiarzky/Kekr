import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  googleCallbackController: vi.fn(),
  googleLoginController: vi.fn(),
}));

vi.mock('../controllers/auth.controller.js', () => ({
  currentAccountController: vi.fn(),
  googleCallbackController: mocks.googleCallbackController,
  googleLoginController: mocks.googleLoginController,
  logoutController: vi.fn(),
  updatePurposeController: vi.fn(),
}));

import { Hono } from 'hono';
import type { AppEnv } from '../types.js';
import { authRoutes } from './auth.routes.js';

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.route('/api/auth', authRoutes);
  return app;
}

function createRateLimiter(
  decide: (key: string) => boolean | Promise<boolean>,
): RateLimit {
  return {
    async limit({ key }) {
      return { success: await decide(key) };
    },
  };
}

function testEnvironment(rateLimiter?: RateLimit) {
  return {
    TURSO_DATABASE_URL: 'libsql://test-db.turso.io',
    TURSO_AUTH_TOKEN: 'test-database-token',
    OAUTH_RATE_LIMITER: rateLimiter,
  };
}

function clientHeaders(ip = '203.0.113.7') {
  return { 'CF-Connecting-IP': ip };
}

describe('OAuth rate limit routes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.googleLoginController.mockResolvedValue(new Response('login-started'));
    mocks.googleCallbackController.mockResolvedValue(
      new Response('login-completed'),
    );
  });

  it('uses a route-specific per-IP key for login start and callback', async () => {
    const keys: string[] = [];
    const rateLimiter = createRateLimiter((key) => {
      keys.push(key);
      return true;
    });
    const app = createTestApp();

    const startResponse = await app.request(
      '/api/auth/google',
      { headers: clientHeaders() },
      testEnvironment(rateLimiter),
    );
    const callbackResponse = await app.request(
      '/api/auth/google/callback',
      { headers: clientHeaders() },
      testEnvironment(rateLimiter),
    );

    expect(startResponse.status).toBe(200);
    expect(callbackResponse.status).toBe(200);
    expect(keys).toEqual([
      'umkm-digital-radar:oauth:google-start:203.0.113.7',
      'umkm-digital-radar:oauth:google-callback:203.0.113.7',
    ]);
    expect(mocks.googleLoginController).toHaveBeenCalledOnce();
    expect(mocks.googleCallbackController).toHaveBeenCalledOnce();
  });

  it('returns 429 with Retry-After when the binding rejects a request', async () => {
    const app = createTestApp();
    const response = await app.request(
      '/api/auth/google',
      { headers: clientHeaders() },
      testEnvironment(createRateLimiter(() => false)),
    );

    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('60');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: 'Terlalu banyak percobaan login. Coba lagi nanti.',
    });
    expect(mocks.googleLoginController).not.toHaveBeenCalled();
  });

  it('allows a request again when the binding reports the window has reset', async () => {
    let allowed = false;
    const app = createTestApp();
    const rateLimiter = createRateLimiter(() => allowed);

    const throttled = await app.request(
      '/api/auth/google',
      { headers: clientHeaders() },
      testEnvironment(rateLimiter),
    );
    allowed = true;
    const afterWindow = await app.request(
      '/api/auth/google',
      { headers: clientHeaders() },
      testEnvironment(rateLimiter),
    );

    expect(throttled.status).toBe(429);
    expect(afterWindow.status).toBe(200);
    expect(mocks.googleLoginController).toHaveBeenCalledOnce();
  });

  it('fails closed without a limiter binding or trusted client IP', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = createTestApp();

    const missingBinding = await app.request(
      '/api/auth/google',
      { headers: clientHeaders() },
      testEnvironment(),
    );
    const missingIp = await app.request(
      '/api/auth/google/callback',
      {},
      testEnvironment(createRateLimiter(() => true)),
    );

    expect(missingBinding.status).toBe(503);
    expect(missingIp.status).toBe(503);
    expect(mocks.googleLoginController).not.toHaveBeenCalled();
    expect(mocks.googleCallbackController).not.toHaveBeenCalled();
    expect(errorLog.mock.calls.flat().join(' ')).not.toContain(
      '203.0.113.7',
    );
  });

  it('fails closed if the rate limit service throws without logging its error', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = createTestApp();
    const rateLimiter = createRateLimiter(() => {
      throw new Error('credential-like-private-value');
    });

    const response = await app.request(
      '/api/auth/google',
      { headers: clientHeaders() },
      testEnvironment(rateLimiter),
    );

    expect(response.status).toBe(503);
    expect(mocks.googleLoginController).not.toHaveBeenCalled();
    expect(errorLog.mock.calls.flat().join(' ')).not.toContain(
      'credential-like-private-value',
    );
  });
});
