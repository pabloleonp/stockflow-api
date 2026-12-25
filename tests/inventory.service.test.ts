import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://stockflow:stockflow_pass@localhost:5432/stockflow';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-at-least-32-chars';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-at-least-32-chars';

const mockTx = {
  branch: { findUnique: vi.fn() },
  product: { findUnique: vi.fn() },
  inventoryItem: {
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    upsert: vi.fn(),
    updateMany: vi.fn(),
  },
  stockMovement: {
    create: vi.fn(),
    createMany: vi.fn(),
  },
};

vi.mock('../src/config/prisma', () => ({
  prisma: {
    $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  },
}));

import { inventoryService } from '../src/modules/inventory/inventory.service';

describe('Inventory service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('transfers stock atomically between two branches and logs paired movements', async () => {
    mockTx.branch.findUnique
      .mockResolvedValueOnce({ id: 'b-vld', code: 'VLD-01' })
      .mockResolvedValueOnce({ id: 'b-tmu', code: 'TMU-01' });
    mockTx.product.findUnique.mockResolvedValue({ id: 'prod-1', sku: 'KB-75' });
    mockTx.inventoryItem.updateMany.mockResolvedValue({ count: 1 });
    mockTx.inventoryItem.findUniqueOrThrow.mockResolvedValue({ quantity: 15 });
    mockTx.inventoryItem.findUnique.mockResolvedValue({ quantity: 2 });
    mockTx.inventoryItem.upsert.mockResolvedValue({ quantity: 7 });
    mockTx.stockMovement.createMany.mockResolvedValue({ count: 2 });

    const result = await inventoryService.transfer(
      {
        fromBranchId: 'b-vld',
        toBranchId: 'b-tmu',
        productId: 'prod-1',
        quantity: 5,
      },
      'user-1',
    );

    expect(result.referenceId).toMatch(/^TRF-/);
    expect(result.fromBranch.newQuantity).toBe(15);
    expect(result.toBranch.newQuantity).toBe(7);
    expect(mockTx.stockMovement.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          branchId: 'b-vld',
          type: 'TRANSFER_OUT',
          quantity: -5,
          previousQty: 20,
          newQty: 15,
        }),
        expect.objectContaining({
          branchId: 'b-tmu',
          type: 'TRANSFER_IN',
          quantity: 5,
          previousQty: 2,
          newQty: 7,
        }),
      ],
    });
  });

  it('rejects transfer when source branch has insufficient stock', async () => {
    mockTx.branch.findUnique
      .mockResolvedValueOnce({ id: 'b-vld', code: 'VLD-01' })
      .mockResolvedValueOnce({ id: 'b-tmu', code: 'TMU-01' });
    mockTx.product.findUnique.mockResolvedValue({ id: 'prod-1', sku: 'KB-75' });
    mockTx.inventoryItem.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      inventoryService.transfer(
        {
          fromBranchId: 'b-vld',
          toBranchId: 'b-tmu',
          productId: 'prod-1',
          quantity: 50,
        },
        'user-1',
      ),
    ).rejects.toThrowError(/Insufficient stock in source branch VLD-01/);
  });
});
