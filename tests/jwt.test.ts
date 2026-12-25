import { describe, expect, it } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://stockflow:stockflow_pass@localhost:5432/stockflow';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-at-least-32-chars';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-at-least-32-chars';

import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../src/utils/jwt';

describe('JWT utilities', () => {
  it('signs and verifies access tokens with role and subject', () => {
    const token = signAccessToken({
      sub: 'user-123',
      email: 'admin@stockflow.cl',
      role: 'ADMIN',
    });

    const payload = verifyAccessToken(token);
    expect(payload.sub).toBe('user-123');
    expect(payload.email).toBe('admin@stockflow.cl');
    expect(payload.role).toBe('ADMIN');
  });

  it('rejects tampered access tokens', () => {
    const token = signAccessToken({
      sub: 'user-123',
      email: 'admin@stockflow.cl',
      role: 'STAFF',
    });

    expect(() => verifyAccessToken(`${token}tampered`)).toThrowError(
      'Invalid or expired access token',
    );
  });

  it('signs and verifies refresh tokens with unique jti and deterministic SHA-256 hash', () => {
    const first = signRefreshToken('user-123');
    const second = signRefreshToken('user-123');

    expect(first.jti).not.toBe(second.jti);
    expect(first.expiresAt.getTime()).toBeGreaterThan(Date.now());

    const payload = verifyRefreshToken(first.token);
    expect(payload.sub).toBe('user-123');
    expect(payload.jti).toBe(first.jti);

    expect(hashToken(first.token)).toBe(hashToken(first.token));
    expect(hashToken(first.token)).not.toBe(hashToken(second.token));
  });
});
