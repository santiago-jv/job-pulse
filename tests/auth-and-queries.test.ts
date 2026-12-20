import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UserRole } from '@/domain/enums';
import {
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  signAccessJwt,
  verifyAccessJwt,
  verifyPassword,
  verifySkillApiKey,
} from '@/lib/auth';
import { parsePositiveIntId } from '@/lib/http';
import { encodeCursor, getInactivityCutoffIso, parseCursor } from '@/lib/queries';
import type { User } from '@/db/schema';

describe('auth cryptography and JWT helpers', () => {
  const originalAuthSecret = process.env.AUTH_SECRET;
  const originalApiKey = process.env.JOBPULSE_API_KEY;

  beforeEach(() => {
    process.env.AUTH_SECRET = 'test-auth-secret-minimum-32-characters-long';
    process.env.JOBPULSE_API_KEY = 'jp_test_api_key_secret';
  });

  afterEach(() => {
    process.env.AUTH_SECRET = originalAuthSecret;
    process.env.JOBPULSE_API_KEY = originalApiKey;
  });

  it('hashes and verifies passwords with scrypt timingSafeEqual', () => {
    const hash = hashPassword('super-secret-123');
    expect(hash).toContain(':');
    expect(verifyPassword('super-secret-123', hash)).toBe(true);
    expect(verifyPassword('wrong-password', hash)).toBe(false);
    expect(verifyPassword('anything', null)).toBe(false);
    expect(verifyPassword('anything', 'malformed')).toBe(false);
  });

  it('generates opaque tokens and deterministic SHA-256 digests', () => {
    const t1 = generateOpaqueToken(24);
    const t2 = generateOpaqueToken(24);
    expect(t1).not.toBe(t2);
    expect(sha256Hex('jobpulse')).toHaveLength(64);
    expect(sha256Hex('jobpulse')).toBe(sha256Hex('jobpulse'));
  });

  it('verifies skill API keys strictly', () => {
    expect(verifySkillApiKey('jp_test_api_key_secret')).toBe(true);
    expect(verifySkillApiKey('jp_test_api_key_wrong!')).toBe(false);
    expect(verifySkillApiKey('short')).toBe(false);
    expect(verifySkillApiKey(null)).toBe(false);
  });

  it('signs and verifies access JWTs with typed UserRole', async () => {
    const user: User = {
      id: 9,
      slug: 'ortiz',
      fullName: 'Andrés Felipe Ortiz Murieles',
      shortName: 'Andrés Ortiz',
      email: 'ojitoandres12@gmail.com',
      profileTitle: 'Soporte TI',
      role: UserRole.Candidate,
      passwordHash: null,
      isActive: true,
      activatedAt: null,
      lastSeenAt: null,
      createdAt: new Date(),
    };

    const jwt = await signAccessJwt(user);
    const payload = await verifyAccessJwt(jwt);
    expect(payload).toEqual({
      sub: '9',
      slug: 'ortiz',
      role: UserRole.Candidate,
      email: 'ojitoandres12@gmail.com',
      shortName: 'Andrés Ortiz',
    });
    expect(await verifyAccessJwt('invalid.token.here')).toBeNull();
  });
});

describe('query cursors, cutoff dates, and route ID parsing', () => {
  it('encodes and parses valid cursors and rejects invalid ones', () => {
    const cursor = encodeCursor('2026-12-19', 42);
    expect(cursor).toBe('2026-12-19|42');
    expect(parseCursor(cursor)).toEqual({ batchDate: '2026-12-19', id: 42 });
    expect(parseCursor('invalid')).toBeNull();
    expect(parseCursor('2026-12-19|0')).toBeNull();
    expect(parseCursor('2026-12-19|-5')).toBeNull();
    expect(parseCursor('19-12-2026|10')).toBeNull();
  });

  it('returns ISO YYYY-MM-DD inactivity cutoff', () => {
    expect(getInactivityCutoffIso(14)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('parses positive integer route IDs strictly', () => {
    expect(parsePositiveIntId('42')).toBe(42);
    expect(parsePositiveIntId('0')).toBeNull();
    expect(parsePositiveIntId('-1')).toBeNull();
    expect(parsePositiveIntId('1.5')).toBeNull();
    expect(parsePositiveIntId('abc')).toBeNull();
  });
});
