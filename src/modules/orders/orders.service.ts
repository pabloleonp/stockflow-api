import crypto from 'crypto';
import { OrderStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors';
import { CreateOrderInput, ListOrdersQuery } from './orders.schema';

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export const ordersService = {
  async list(query: ListOrdersQuery) {
    const where = {
      branchId: query.branchId,
      status: query.status,
    };

    const skip = (query.page - 1) * query.limit;

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          branch: { select: { id: true, code: true, name: true } },
          items: { include: { product: { select: { id: true, sku: true, name: true } } } },
        },
      }),
      prisma.order.count({ where }),
    ]);

    return {
      data: orders,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  },

  async getById(id: string) {
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        branch: { select: { id: true, code: true, name: true, city: true } },
        createdBy: { select: { id: true, name: true, email: true } },
        items: { include: { product: { select: { id: true, sku: true, name: true } } } },
      },
    });
    if (!order) {
      throw new NotFoundError('Order not found');
    }
    return order;
  },

  async create(input: CreateOrderInput, userId: string) {
    // Consolidate duplicate product IDs in the request
    const aggregated = new Map<string, number>();
    for (const item of input.items) {
      aggregated.set(item.productId, (aggregated.get(item.productId) ?? 0) + item.quantity);
    }

    const productIds = Array.from(aggregated.keys());
    const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    return prisma.$transaction(async (tx) => {
      const branch = await tx.branch.findUnique({ where: { id: input.branchId } });
      if (!branch || !branch.isActive) {
        throw new NotFoundError('Active branch not found');
      }

      const products = await tx.product.findMany({
        where: { id: { in: productIds }, isActive: true },
      });

      if (products.length !== productIds.length) {
        throw new NotFoundError('One or more products were not found or are inactive');
      }

      const productMap = new Map(products.map((p) => [p.id, p]));
      const orderItemsData: Array<{
        productId: string;
        quantity: number;
        unitPrice: number;
        subtotal: number;
      }> = [];
      let totalAmount = 0;

      // Atomically decrement stock for each requested product
      const stockSnapshots: Array<{ productId: string; quantity: number; newQty: number }> = [];

      for (const [productId, quantity] of aggregated.entries()) {
        const product = productMap.get(productId)!;

        const updated = await tx.inventoryItem.updateMany({
          where: {
            branchId: input.branchId,
            productId,
            quantity: { gte: quantity },
          },
          data: { quantity: { decrement: quantity } },
        });

        if (updated.count === 0) {
          throw new ConflictError(
            `Insufficient stock for product ${product.sku} (${product.name}) in branch ${branch.code}`,
          );
        }

        const currentInv = await tx.inventoryItem.findUniqueOrThrow({
          where: { branchId_productId: { branchId: input.branchId, productId } },
        });

        const subtotal = product.unitPrice * quantity;
        totalAmount += subtotal;

        orderItemsData.push({
          productId,
          quantity,
          unitPrice: product.unitPrice,
          subtotal,
        });

        stockSnapshots.push({
          productId,
          quantity,
          newQty: currentInv.quantity,
        });
      }

      const order = await tx.order.create({
        data: {
          orderNumber,
          branchId: input.branchId,
          createdById: userId,
          customerName: input.customerName,
          customerEmail: input.customerEmail,
          notes: input.notes,
          status: 'PENDING',
          totalAmount,
          items: { create: orderItemsData },
        },
        include: {
          branch: { select: { id: true, code: true, name: true } },
          items: { include: { product: { select: { id: true, sku: true, name: true } } } },
        },
      });

      await tx.stockMovement.createMany({
        data: stockSnapshots.map((snap) => ({
          branchId: input.branchId,
          productId: snap.productId,
          userId,
          type: 'ORDER_RESERVE',
          quantity: -snap.quantity,
          previousQty: snap.newQty + snap.quantity,
          newQty: snap.newQty,
          reason: `Reserved for order ${orderNumber}`,
          referenceId: order.id,
        })),
      });

      return order;
    });
  },

  async updateStatus(id: string, nextStatus: OrderStatus, userId: string) {
    return prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        include: { items: true },
      });

      if (!order) {
        throw new NotFoundError('Order not found');
      }

      if (!canTransitionOrderStatus(order.status, nextStatus)) {
        throw new BadRequestError(
          `Cannot transition order from ${order.status} to ${nextStatus}`,
        );
      }

      const updated = await tx.order.update({
        where: { id },
        data: { status: nextStatus },
        include: {
          branch: { select: { id: true, code: true, name: true } },
          items: { include: { product: { select: { id: true, sku: true, name: true } } } },
        },
      });

      // Restore stock automatically when an order is cancelled
      if (nextStatus === 'CANCELLED') {
        for (const item of order.items) {
          const inv = await tx.inventoryItem.upsert({
            where: {
              branchId_productId: { branchId: order.branchId, productId: item.productId },
            },
            create: {
              branchId: order.branchId,
              productId: item.productId,
              quantity: item.quantity,
            },
            update: { quantity: { increment: item.quantity } },
          });

          await tx.stockMovement.create({
            data: {
              branchId: order.branchId,
              productId: item.productId,
              userId,
              type: 'ORDER_CANCEL',
              quantity: item.quantity,
              previousQty: inv.quantity - item.quantity,
              newQty: inv.quantity,
              reason: `Stock restored from cancelled order ${order.orderNumber}`,
              referenceId: order.id,
            },
          });
        }
      }

      return updated;
    });
  },
};
