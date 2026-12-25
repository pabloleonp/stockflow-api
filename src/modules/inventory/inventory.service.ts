import crypto from 'crypto';
import { prisma } from '../../config/prisma';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors';
import {
  AdjustStockInput,
  ListInventoryQuery,
  ListMovementsQuery,
  TransferStockInput,
} from './inventory.schema';

export const inventoryService = {
  async list(query: ListInventoryQuery) {
    const items = await prisma.inventoryItem.findMany({
      where: {
        branchId: query.branchId,
        productId: query.productId,
      },
      include: {
        branch: { select: { id: true, code: true, name: true, city: true } },
        product: { select: { id: true, sku: true, name: true, category: true, unitPrice: true, minStock: true } },
      },
      orderBy: [{ branch: { name: 'asc' } }, { product: { name: 'asc' } }],
    });

    const enriched = items.map((item) => ({
      ...item,
      isLowStock: item.quantity <= item.product.minStock,
    }));

    return query.lowStock ? enriched.filter((item) => item.isLowStock) : enriched;
  },

  async adjust(input: AdjustStockInput, userId: string) {
    if ((input.type === 'IN' || input.type === 'OUT') && input.quantity <= 0) {
      throw new BadRequestError('Quantity must be greater than 0 for IN or OUT movements');
    }

    return prisma.$transaction(async (tx) => {
      const [branch, product] = await Promise.all([
        tx.branch.findUnique({ where: { id: input.branchId } }),
        tx.product.findUnique({ where: { id: input.productId } }),
      ]);

      if (!branch) throw new NotFoundError('Branch not found');
      if (!product) throw new NotFoundError('Product not found');

      const existing = await tx.inventoryItem.findUnique({
        where: { branchId_productId: { branchId: input.branchId, productId: input.productId } },
      });

      const previousQty = existing?.quantity ?? 0;
      let newQty: number;
      let delta: number;

      if (input.type === 'IN') {
        newQty = previousQty + input.quantity;
        delta = input.quantity;
      } else if (input.type === 'OUT') {
        if (previousQty < input.quantity) {
          throw new ConflictError(
            `Insufficient stock in branch ${branch.code}: available ${previousQty}, requested ${input.quantity}`,
          );
        }
        newQty = previousQty - input.quantity;
        delta = -input.quantity;
      } else {
        newQty = input.quantity;
        delta = newQty - previousQty;
      }

      const inventoryItem = await tx.inventoryItem.upsert({
        where: { branchId_productId: { branchId: input.branchId, productId: input.productId } },
        create: {
          branchId: input.branchId,
          productId: input.productId,
          quantity: newQty,
        },
        update: { quantity: newQty },
      });

      const movement = await tx.stockMovement.create({
        data: {
          branchId: input.branchId,
          productId: input.productId,
          userId,
          type: input.type,
          quantity: delta,
          previousQty,
          newQty,
          reason: input.reason,
        },
      });

      return { inventoryItem, movement };
    });
  },

  async transfer(input: TransferStockInput, userId: string) {
    const transferRef = `TRF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    return prisma.$transaction(async (tx) => {
      const [fromBranch, toBranch, product] = await Promise.all([
        tx.branch.findUnique({ where: { id: input.fromBranchId } }),
        tx.branch.findUnique({ where: { id: input.toBranchId } }),
        tx.product.findUnique({ where: { id: input.productId } }),
      ]);

      if (!fromBranch) throw new NotFoundError('Source branch not found');
      if (!toBranch) throw new NotFoundError('Destination branch not found');
      if (!product) throw new NotFoundError('Product not found');

      // Atomic conditional decrement prevents race-condition overselling
      const decremented = await tx.inventoryItem.updateMany({
        where: {
          branchId: input.fromBranchId,
          productId: input.productId,
          quantity: { gte: input.quantity },
        },
        data: { quantity: { decrement: input.quantity } },
      });

      if (decremented.count === 0) {
        throw new ConflictError(`Insufficient stock in source branch ${fromBranch.code}`);
      }

      const sourceItem = await tx.inventoryItem.findUniqueOrThrow({
        where: { branchId_productId: { branchId: input.fromBranchId, productId: input.productId } },
      });

      const destExisting = await tx.inventoryItem.findUnique({
        where: { branchId_productId: { branchId: input.toBranchId, productId: input.productId } },
      });

      const destPrevQty = destExisting?.quantity ?? 0;
      const destItem = await tx.inventoryItem.upsert({
        where: { branchId_productId: { branchId: input.toBranchId, productId: input.productId } },
        create: {
          branchId: input.toBranchId,
          productId: input.productId,
          quantity: input.quantity,
        },
        update: { quantity: { increment: input.quantity } },
      });

      await tx.stockMovement.createMany({
        data: [
          {
            branchId: input.fromBranchId,
            productId: input.productId,
            userId,
            type: 'TRANSFER_OUT',
            quantity: -input.quantity,
            previousQty: sourceItem.quantity + input.quantity,
            newQty: sourceItem.quantity,
            reason: input.reason ?? `Transfer to ${toBranch.code}`,
            referenceId: transferRef,
          },
          {
            branchId: input.toBranchId,
            productId: input.productId,
            userId,
            type: 'TRANSFER_IN',
            quantity: input.quantity,
            previousQty: destPrevQty,
            newQty: destItem.quantity,
            reason: input.reason ?? `Transfer from ${fromBranch.code}`,
            referenceId: transferRef,
          },
        ],
      });

      return {
        referenceId: transferRef,
        fromBranch: { id: fromBranch.id, code: fromBranch.code, newQuantity: sourceItem.quantity },
        toBranch: { id: toBranch.id, code: toBranch.code, newQuantity: destItem.quantity },
      };
    });
  },

  async listMovements(query: ListMovementsQuery) {
    return prisma.stockMovement.findMany({
      where: {
        branchId: query.branchId,
        productId: query.productId,
      },
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        product: { select: { id: true, sku: true, name: true } },
        user: { select: { id: true, name: true, email: true } },
      },
    });
  },
};
