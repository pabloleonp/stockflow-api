import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://stockflow:stockflow_pass@localhost:5432/stockflow';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-at-least-32-chars';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-at-least-32-chars';

const prismaMock = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  branch: {
    findMany: vi.fn(),
    create: vi.fn(),
  },
  product: {
    findMany: vi.fn(),
    count: vi.fn(),
  },
}));

vi.mock('../src/config/prisma', () => ({
  prisma: prismaMock,
}));

import { createApp } from '../src/app';
import { signAccessToken } from '../src/utils/jwt';

const app = createApp();

describe('HTTP routes, auth guards & validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /api/v1/health returns 200 when database responds', async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  it('GET /docs/openapi.json exposes OpenAPI 3.0 specification', async () => {
    const res = await request(app).get('/docs/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.info.title).toBe('StockFlow API');
  });

  it('rejects protected routes without Bearer token', async () => {
    const res = await request(app).get('/api/v1/branches');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('enforces RBAC: STAFF cannot create a branch (403 Forbidden)', async () => {
    const staffToken = signAccessToken({
      sub: 'user-staff',
      email: 'staff@stockflow.cl',
      role: 'STAFF',
    });

    const res = await request(app)
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        code: 'OSR-01',
        name: 'Sucursal Osorno',
        address: 'Av. Mackenna 500',
        city: 'Osorno',
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('validates request payloads with Zod and returns 400 on invalid input', async () => {
    const adminToken = signAccessToken({
      sub: 'user-admin',
      email: 'admin@stockflow.cl',
      role: 'ADMIN',
    });

    const res = await request(app)
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'bad code!', name: 'A' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('allows ADMIN to create a branch with valid payload', async () => {
    const adminToken = signAccessToken({
      sub: 'user-admin',
      email: 'admin@stockflow.cl',
      role: 'ADMIN',
    });

    prismaMock.branch.create.mockResolvedValue({
      id: 'branch-uuid',
      code: 'OSR-01',
      name: 'Sucursal Osorno',
      address: 'Av. Mackenna 500',
      city: 'Osorno',
      isActive: true,
    });

    const res = await request(app)
      .post('/api/v1/branches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'osr-01',
        name: 'Sucursal Osorno',
        address: 'Av. Mackenna 500',
        city: 'Osorno',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.code).toBe('OSR-01');
  });
});
