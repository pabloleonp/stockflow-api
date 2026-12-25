import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://stockflow:stockflow_pass@localhost:5432/stockflow';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-at-least-32-chars';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-at-least-32-chars';

const mockTx = {
  branch: { findUnique: vi.fn() },
  product: { findMany: vi.fn() },
  inventoryItem: {
    updateMany: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    upsert: vi.fn(),
  },
  order: {
    create: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  stockMovement: {
    createMany: vi.fn(),
    create: vi.fn(),
  },
};

vi.mock('../src/config/prisma', () => ({
  prisma: {
    $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  },
}));

import { canTransitionOrderStatus, ordersService } from '../src/modules/orders/orders.service';

describe('Orders service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enforces valid order status transitions', () => {
    expect(canTransitionOrderStatus('PENDING', 'CONFIRMED')).toBe(true);
    expect(canTransitionOrderStatus('PENDING', 'CANCELLED')).toBe(true);
    expect(canTransitionOrderStatus('PENDING', 'COMPLETED')).toBe(false);
    expect(canTransitionOrderStatus('CONFIRMED', 'COMPLETED')).toBe(true);
    expect(canTransitionOrderStatus('COMPLETED', 'CANCELLED')).toBe(false);
    expect(canTransitionOrderStatus('CANCELLED', 'CONFIRMED')).toBe(false);
  });

  it('creates an order, merges duplicate products, decrements stock atomically, and logs movements', async () => {
    mockTx.branch.findUnique.mockResolvedValue({
      id: 'branch-1',
      code: 'VLD-01',
      isActive: true,
    });
    mockTx.product.findMany.mockResolvedValue([
      { id: 'prod-1', sku: 'KB-75', name: 'Teclado', unitPrice: 50000, isActive: true },
    ]);
    mockTx.inventoryItem.updateMany.mockResolvedValue({ count: 1 });
    mockTx.inventoryItem.findUniqueOrThrow.mockResolvedValue({ quantity: 7 });
    mockTx.order.create.mockResolvedValue({
      id: 'order-1',
      orderNumber: 'ORD-TEST',
      totalAmount: 150000,
      status: 'PENDING',
    });
    mockTx.stockMovement.createMany.mockResolvedValue({ count: 1 });

    const order = await ordersService.create(
      {
        branchId: 'branch-1',
        customerName: 'Camila Rojas',
        items: [
          { productId: 'prod-1', quantity: 1 },
          { productId: 'prod-1', quantity: 2 },
        ],
      },
      'user-1',
    );

    expect(order.totalAmount).toBe(150000);
    expect(mockTx.inventoryItem.updateMany).toHaveBeenCalledWith({
      where: { branchId: 'branch-1', productId: 'prod-1', quantity: { gte: 3 } },
      data: { quantity: { decrement: 3 } },
    });
    expect(mockTx.stockMovement.createMany).toHaveBeenCalledTimes(1);
  });

  it('throws ConflictError when stock is insufficient to prevent overselling', async () => {
    mockTx.branch.findUnique.mockResolvedValue({
      id: 'branch-1',
      code: 'VLD-01',
      isActive: true,
    });
    mockTx.product.findMany.mockResolvedValue([
      { id: 'prod-1', sku: 'KB-75', name: 'Teclado', unitPrice: 50000, isActive: true },
    ]);
    mockTx.inventoryItem.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      ordersService.create(
        {
          branchId: 'branch-1',
          customerName: 'Camila Rojas',
          items: [{ productId: 'prod-1', quantity: 99 }],
        },
        'user-1',
      ),
    ).rejects.toThrowError(/Insufficient stock/);
  });

  it('restores stock automatically when an order is cancelled', async () => {
    mockTx.order.findUnique.mockResolvedValue({
      id: 'order-1',
      orderNumber: 'ORD-TEST',
      branchId: 'branch-1',
      status: 'CONFIRMED',
      items: [{ productId: 'prod-1', quantity: 3 }],
    });
    mockTx.order.update.mockResolvedValue({
      id: 'order-1',
      status: 'CANCELLED',
    });
    mockTx.inventoryItem.upsert.mockResolvedValue({ quantity: 10 });
    mockTx.stockMovement.create.mockResolvedValue({ id: 'mov-1' });

    const result = await ordersService.updateStatus('order-1', 'CANCELLED', 'user-1');

    expect(result.status).toBe('CANCELLED');
    expect(mockTx.inventoryItem.upsert).toHaveBeenCalledWith({
      where: { branchId_productId: { branchId: 'branch-1', productId: 'prod-1' } },
      create: { branchId: 'branch-1', productId: 'prod-1', quantity: 3 },
      update: { quantity: { increment: 3 } },
    });
    expect(mockTx.stockMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'ORDER_CANCEL',
          quantity: 3,
          previousQty: 7,
          newQty: 10,
        }),
      }),
    );
  });
});
