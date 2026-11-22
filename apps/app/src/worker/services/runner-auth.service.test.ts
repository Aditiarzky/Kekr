import { beforeEach, describe, expect, it, vi } from 'vitest';

const findRunnerMock = vi.hoisted(() => vi.fn());

vi.mock('../models/runner.repository.js', () => ({
  findRunner: findRunnerMock
}));

import { authenticateRunner } from './runner-auth.service.js';
import type { Database } from '../db/index.js';

const database = {} as Database;

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

describe('authenticateRunner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('authenticates a token by comparing its SHA-256 hash with the stored hash', async () => {
    const token = 'runner-secret';
    findRunnerMock.mockResolvedValue({ id: 'runner-1', tokenHash: await sha256(token) });

    await expect(authenticateRunner(database, 'runner-1', token)).resolves.toBe(true);
    await expect(authenticateRunner(database, 'runner-1', 'wrong-token')).resolves.toBe(false);
  });

  it('rejects an unknown runner without accepting the supplied token', async () => {
    findRunnerMock.mockResolvedValue(undefined);

    await expect(authenticateRunner(database, 'missing', 'any-token')).resolves.toBe(false);
  });
});
